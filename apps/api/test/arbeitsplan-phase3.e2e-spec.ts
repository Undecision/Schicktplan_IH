import { ForbiddenException } from "@nestjs/common";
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
 * Phase-3-Flows (Planung): Auftragsübersicht mit Filtern/Konflikt, Duplizieren
 * (D07) und Rückmeldungsübersicht (E21). Benötigt eine laufende PostgreSQL mit
 * angewendeten Migrationen (DATABASE_URL).
 */
describe("Arbeitsplan – Phase 3 (Planung: Übersicht, Duplizieren, Rückmeldungen, e2e)", () => {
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
  const auftragsIds: string[] = [];

  const user = (id: string, perms: string[] = []): AuthenticatedUser => ({
    id,
    username: id,
    email: `${id}@test.local`,
    name: id,
    rollen: [],
    permissions: perms as AuthenticatedUser["permissions"],
    gewerkeSichtbarkeit: [],
  });

  beforeAll(async () => {
    await prisma.$connect();
    const fb = await prisma.fachbereich.create({ data: { name: `P3-FB-${RUN}` } });
    fachbereichId = fb.id;
    const schicht = await prisma.schichtDefinition.create({
      data: { name: `P3-S-${RUN}`, startzeit: "06:00", endzeit: "14:00" },
    });
    schichtId = schicht.id;
    const uP = await prisma.user.create({
      data: { username: `p3p-${RUN}`, email: `p3p-${RUN}@t.local`, name: "Planer" },
    });
    const uA = await prisma.user.create({
      data: { username: `p3a-${RUN}`, email: `p3a-${RUN}@t.local`, name: "MA A" },
    });
    planer = user(uP.id);
    maA = user(uA.id);
  });

  afterAll(async () => {
    await prisma.zeitbuchung.deleteMany({
      where: { aufgabe: { ihAuftragId: { in: auftragsIds } } },
    });
    await prisma.rueckmeldung.deleteMany({
      where: { aufgabe: { ihAuftragId: { in: auftragsIds } } },
    });
    await prisma.aufgabe.deleteMany({ where: { ihAuftragId: { in: auftragsIds } } });
    await prisma.ihAuftrag.deleteMany({ where: { id: { in: auftragsIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [planer.id, maA.id] } } });
    await prisma.schichtDefinition.delete({ where: { id: schichtId } });
    await prisma.fachbereich.delete({ where: { id: fachbereichId } });
    await prisma.$disconnect();
  });

  async function neuerAuftrag() {
    const nr = `${RUN}${auftragsIds.length}`.slice(-9);
    const a = await ih.create({ sapAuftragsnummer: nr, kurztext: `P3-${auftragsIds.length}` });
    auftragsIds.push(a.id);
    return a;
  }

  function neueAufgabe(ihAuftragId: string) {
    return aufgaben.create(planer, {
      ihAuftragId,
      kurztext: "Original-Aufgabe",
      beschreibung: "Beschreibung",
      prioritaet: Prioritaet.HOCH,
      hauptverantwortlicherId: maA.id,
      fachbereichId,
      schichtId,
      faelligkeit: new Date("2026-03-01T00:00:00Z").toISOString(),
      plantermin: new Date("2026-02-20T00:00:00Z").toISOString(),
    });
  }

  it("Auftragsübersicht liefert Aufgabenzahlen und findet per Suche", async () => {
    const auftrag = await neuerAuftrag();
    await neueAufgabe(auftrag.id);
    const seite = await ih.list({ q: auftrag.sapAuftragsnummer });
    const treffer = seite.items.find((i) => i.id === auftrag.id);
    expect(treffer).toBeDefined();
    expect(treffer?.anzahlAufgaben).toBe(1);
    expect(treffer?.anzahlOffeneAufgaben).toBe(1);
    expect(treffer?.hatKonflikt).toBe(false);
  });

  it("nurKonflikt filtert abgeschlossene Aufträge mit offenen Aufgaben (E14)", async () => {
    const auftrag = await neuerAuftrag();
    await neueAufgabe(auftrag.id);
    await ih.markiereSapAbgeschlossen(auftrag.id);
    const seite = await ih.list({ nurKonflikt: true });
    const treffer = seite.items.find((i) => i.id === auftrag.id);
    expect(treffer?.hatKonflikt).toBe(true);
  });

  it("Duplizieren (D07) erzeugt neue Nummer, GEPLANT, ohne Rückmeldungen/Zeiten", async () => {
    const auftrag = await neuerAuftrag();
    const original = await neueAufgabe(auftrag.id);
    // Rückmeldung + Zeit am Original anlegen – dürfen NICHT mitkopiert werden.
    await rueck.create(maA, original.id, {
      text: "Zwischenstand",
      statusEntscheidung: AufgabeStatus.NICHT_ERLEDIGT,
    });
    await zeit.create(maA, {
      aufgabeId: original.id,
      beginn: new Date("2026-02-20T08:00:00Z").toISOString(),
      ende: new Date("2026-02-20T09:00:00Z").toISOString(),
    });

    const duplikat = await aufgaben.duplizieren(planer, original.id);
    expect(duplikat.id).not.toBe(original.id);
    expect(duplikat.aufgabenNummer).not.toBe(original.aufgabenNummer);
    expect(duplikat.status).toBe(AufgabeStatus.GEPLANT);
    expect(duplikat.ihAuftragId).toBe(original.ihAuftragId); // SAP-Bezug vererbt
    expect(duplikat.kurztext).toBe(original.kurztext);
    expect(duplikat.rueckmeldungen).toHaveLength(0);
    expect(duplikat.zeitbuchungen).toHaveLength(0);
    // Hauptverantwortlicher übernommen.
    const hv = duplikat.mitarbeiter.find((m) => m.rolle === "HAUPTVERANTWORTLICH");
    expect(hv?.userId).toBe(maA.id);
  });

  it("Rückmeldungsübersicht (E21) filtert nach Status", async () => {
    const auftrag = await neuerAuftrag();
    const a = await neueAufgabe(auftrag.id);
    await rueck.create(maA, a.id, {
      text: "nicht möglich",
      statusEntscheidung: AufgabeStatus.NICHT_MOEGLICH,
      grund: "Material fehlt",
    });
    const seite = await rueck.uebersicht({
      ihAuftragId: auftrag.id,
      statusEntscheidung: AufgabeStatus.NICHT_MOEGLICH,
    });
    expect(seite.items.length).toBeGreaterThanOrEqual(1);
    expect(seite.items.every((i) => i.statusEntscheidung === "NICHT_MOEGLICH")).toBe(true);
    expect(seite.items[0].sapAuftragsnummer).toBe(auftrag.sapAuftragsnummer);
  });

  it("Rückmeldung ändern: Autor darf Text/Grund korrigieren, Fremde ohne manage nicht", async () => {
    const auftrag = await neuerAuftrag();
    const a = await neueAufgabe(auftrag.id);
    const r = await rueck.create(maA, a.id, {
      text: "Tippfheler",
      statusEntscheidung: AufgabeStatus.NICHT_ERLEDIGT,
    });

    // Fremder ohne manage darf nicht.
    await expect(rueck.aktualisiere(planer, r.id, { text: "x" })).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    // Autor darf; Status bleibt unverändert.
    const geaendert = await rueck.aktualisiere(maA, r.id, { text: "Tippfehler korrigiert" });
    expect(geaendert.text).toBe("Tippfehler korrigiert");
    expect(geaendert.statusEntscheidung).toBe("NICHT_ERLEDIGT");

    // Planung (manage) darf fremde Rückmeldung ändern.
    const planerManage = user(planer.id, ["arbeitsplan:aufgaben:manage"]);
    const durchPlanung = await rueck.aktualisiere(planerManage, r.id, { grund: "Korrektur" });
    expect(durchPlanung.grund).toBe("Korrektur");
  });
});
