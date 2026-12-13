import { Prioritaet } from "@schichtbuch/shared";
import { AufgabeStatus, type AuthenticatedUser } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { IhAuftraegeService } from "../src/arbeitsplan/ih-auftraege.service";
import { easyFlowAnreicherungStub } from "./support/easyflow-stub";
import { AufgabenService } from "../src/arbeitsplan/aufgaben.service";
import { RueckmeldungenService } from "../src/arbeitsplan/rueckmeldungen.service";
import { ZeitbuchungenService } from "../src/arbeitsplan/zeitbuchungen.service";
import { BenachrichtigungenService } from "../src/arbeitsplan/benachrichtigungen.service";
import type { NotificationsService } from "../src/notifications/notifications.service";

/**
 * Phase-2-Flows (Meine Aufgaben): In-App-Benachrichtigungen (D01) bei Zuweisung
 * und Übergabe sowie die Zeitbuchungs-Tagesübersicht. Benötigt eine laufende
 * PostgreSQL mit angewendeten Migrationen (DATABASE_URL).
 */
describe("Arbeitsplan – Phase 2 (Benachrichtigungen D01 + Tagesübersicht, e2e)", () => {
  const prisma = new PrismaService();
  const notificationsStub = { dispatch: async () => undefined } as unknown as NotificationsService;
  const benachrichtigungen = new BenachrichtigungenService(prisma, notificationsStub);
  const ih = new IhAuftraegeService(prisma, easyFlowAnreicherungStub(prisma));
  const aufgaben = new AufgabenService(prisma, benachrichtigungen);
  const rueck = new RueckmeldungenService(prisma, benachrichtigungen);
  const zeit = new ZeitbuchungenService(prisma);

  const RUN = Date.now();
  let fachbereichId: string;
  let schichtId: string;
  let planer: AuthenticatedUser;
  let maA: AuthenticatedUser;
  let maB: AuthenticatedUser;
  const auftragsIds: string[] = [];

  const user = (id: string): AuthenticatedUser => ({
    id,
    username: id,
    email: `${id}@test.local`,
    name: id,
    rollen: [],
    permissions: [] as AuthenticatedUser["permissions"],
    gewerkeSichtbarkeit: [],
  });

  beforeAll(async () => {
    await prisma.$connect();
    const fb = await prisma.fachbereich.create({
      data: { name: `P2-FB-${RUN}` },
    });
    fachbereichId = fb.id;
    const schicht = await prisma.schichtDefinition.create({
      data: { name: `P2-S-${RUN}`, startzeit: "06:00", endzeit: "14:00" },
    });
    schichtId = schicht.id;
    const uP = await prisma.user.create({
      data: { username: `p2p-${RUN}`, email: `p2p-${RUN}@t.local`, name: "Planer" },
    });
    const uA = await prisma.user.create({
      data: { username: `p2a-${RUN}`, email: `p2a-${RUN}@t.local`, name: "MA A" },
    });
    const uB = await prisma.user.create({
      data: { username: `p2b-${RUN}`, email: `p2b-${RUN}@t.local`, name: "MA B" },
    });
    planer = user(uP.id);
    maA = user(uA.id);
    maB = user(uB.id);
  });

  afterAll(async () => {
    const ids = auftragsIds;
    await prisma.zeitbuchung.deleteMany({ where: { aufgabe: { ihAuftragId: { in: ids } } } });
    await prisma.aufgabe.deleteMany({ where: { ihAuftragId: { in: ids } } });
    await prisma.ihAuftrag.deleteMany({ where: { id: { in: ids } } });
    await prisma.user.deleteMany({
      where: { id: { in: [planer.id, maA.id, maB.id] } },
    });
    await prisma.schichtDefinition.delete({ where: { id: schichtId } });
    await prisma.fachbereich.delete({ where: { id: fachbereichId } });
    await prisma.$disconnect();
  });

  async function neuerAuftrag() {
    // Eindeutige 9-stellige SAP-Nummer je Aufruf (Lauf-Zeitstempel + laufender Index).
    const nr = `${RUN}${auftragsIds.length}`.slice(-9);
    const a = await ih.create({ sapAuftragsnummer: nr, kurztext: "P2" });
    auftragsIds.push(a.id);
    return a;
  }

  it("Zuweisung erzeugt In-App-Benachrichtigung für Mitarbeiter, nicht für Ersteller (D01)", async () => {
    const auftrag = await neuerAuftrag();
    await aufgaben.create(planer, {
      ihAuftragId: auftrag.id,
      kurztext: "Pumpe prüfen",
      beschreibung: "...",
      prioritaet: Prioritaet.NORMAL,
      hauptverantwortlicherId: maA.id,
      beteiligteIds: [maB.id],
      fachbereichId,
      faelligkeit: new Date().toISOString(),
    });

    const fuerA = await benachrichtigungen.listeFuer(maA);
    const fuerB = await benachrichtigungen.listeFuer(maB);
    const fuerPlaner = await benachrichtigungen.listeFuer(planer);

    expect(fuerA.ungelesen).toBe(1);
    expect(fuerA.eintraege[0].typ).toBe("AUFGABE_ZUGEWIESEN");
    expect(fuerB.ungelesen).toBe(1);
    expect(fuerPlaner.ungelesen).toBe(0); // Ersteller wird nicht benachrichtigt
  });

  it("Übergabe (AN_FOLGESCHICHT) benachrichtigt den neuen Hauptverantwortlichen", async () => {
    const auftrag = await neuerAuftrag();
    const aufgabe = await aufgaben.create(planer, {
      ihAuftragId: auftrag.id,
      kurztext: "Ventil tauschen",
      beschreibung: "...",
      prioritaet: Prioritaet.NORMAL,
      hauptverantwortlicherId: maA.id,
      fachbereichId,
      faelligkeit: new Date().toISOString(),
    });

    const vorher = (await benachrichtigungen.listeFuer(maB)).ungelesen;
    await rueck.create(maA, aufgabe.id, {
      text: "Übergebe an Nachtschicht",
      statusEntscheidung: AufgabeStatus.AN_FOLGESCHICHT,
      zielschichtId: schichtId,
      zielMitarbeiterId: maB.id,
    });
    const nachher = await benachrichtigungen.listeFuer(maB);
    expect(nachher.ungelesen).toBe(vorher + 1);
    expect(nachher.eintraege.some((e) => e.typ === "AUFGABE_UEBERGABE")).toBe(true);
  });

  it("markiereGelesen und markiereAlleGelesen reduzieren den Zähler", async () => {
    const liste = await benachrichtigungen.listeFuer(maA);
    expect(liste.ungelesen).toBeGreaterThan(0);
    const nach1 = await benachrichtigungen.markiereGelesen(maA, liste.eintraege[0].id);
    expect(nach1.ungelesen).toBe(liste.ungelesen - 1);
    const alle = await benachrichtigungen.markiereAlleGelesen(maA);
    expect(alle.ungelesen).toBe(0);
  });

  it("Tagesübersicht summiert gültige Zeitbuchungen des Tages (D09)", async () => {
    const auftrag = await neuerAuftrag();
    const aufgabe = await aufgaben.create(planer, {
      ihAuftragId: auftrag.id,
      kurztext: "Wartung",
      beschreibung: "...",
      prioritaet: Prioritaet.NORMAL,
      hauptverantwortlicherId: maA.id,
      fachbereichId,
      faelligkeit: new Date().toISOString(),
    });
    const heute = new Date();
    const datum = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, "0")}-${String(heute.getDate()).padStart(2, "0")}`;
    const beginn = new Date(`${datum}T08:00:00`);
    const ende = new Date(`${datum}T09:32:00`); // 92 min roh → 90 (kaufm. 5er)
    await zeit.create(maA, {
      aufgabeId: aufgabe.id,
      beginn: beginn.toISOString(),
      ende: ende.toISOString(),
    });

    const uebersicht = await zeit.tagesuebersicht(maA, datum);
    const position = uebersicht.positionen.find((p) => p.aufgabeId === aufgabe.id);
    expect(position?.dauerMinuten5).toBe(90);
    expect(uebersicht.summeMinuten).toBeGreaterThanOrEqual(90);
  });
});
