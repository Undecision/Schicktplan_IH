import {
  AufgabeMitarbeiterRolle,
  AufgabeStatus,
  type AuthenticatedUser,
} from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { IhAuftraegeService } from "../src/arbeitsplan/ih-auftraege.service";
import { easyFlowAnreicherungStub } from "./support/easyflow-stub";
import { AufgabenService } from "../src/arbeitsplan/aufgaben.service";
import { RueckmeldungenService } from "../src/arbeitsplan/rueckmeldungen.service";
import { ZeitbuchungenService } from "../src/arbeitsplan/zeitbuchungen.service";
import { BenachrichtigungenService } from "../src/arbeitsplan/benachrichtigungen.service";
import type { NotificationsService } from "../src/notifications/notifications.service";

/**
 * Integritätstests der vier getrennten Kernobjekte (AT-31–36, Lastenheft Kap. 12
 * / Pflichtenheft Kap. 8). Benötigt eine laufende PostgreSQL mit angewendeten
 * Migrationen (DATABASE_URL). Exerziert die Service-Schicht gegen eine echte DB.
 */
describe("Arbeitsplan – Integrität der Kernobjekte (AT-31–36, e2e)", () => {
  const prisma = new PrismaService();
  // E-Mail-Versand im Test entkoppeln (No-Op), DB-Benachrichtigungen bleiben real.
  const notificationsStub = { dispatch: async () => undefined } as unknown as NotificationsService;
  const benachrichtigungen = new BenachrichtigungenService(prisma, notificationsStub);
  const ih = new IhAuftraegeService(prisma, easyFlowAnreicherungStub(prisma));
  const aufgaben = new AufgabenService(prisma, benachrichtigungen);
  const rueck = new RueckmeldungenService(prisma, benachrichtigungen);
  const zeit = new ZeitbuchungenService(prisma);

  const RUN = Date.now();
  let fachbereichId: string;
  let maA: AuthenticatedUser; // ursprünglicher Mitarbeiter
  let maB: AuthenticatedUser; // Übernehmer / Zweitmitarbeiter
  let zielschichtId: string;
  const auftragsIds: string[] = [];

  const user = (id: string, permissions: string[] = []): AuthenticatedUser => ({
    id,
    username: id,
    email: `${id}@test.local`,
    name: id,
    rollen: [],
    permissions: permissions as AuthenticatedUser["permissions"],
    gewerkeSichtbarkeit: [],
  });

  async function neuerAuftrag(nr: string) {
    const auftrag = await ih.create({
      sapAuftragsnummer: nr,
      kurztext: "Testauftrag",
    });
    auftragsIds.push(auftrag.id);
    return auftrag;
  }

  async function neueAufgabe(ihAuftragId: string, hauptId: string) {
    return aufgaben.create(user(hauptId, ["arbeitsplan:aufgaben:manage"]), {
      ihAuftragId,
      kurztext: "Aufgabe",
      beschreibung: "Beschreibung",
      prioritaet: "NORMAL" as never,
      hauptverantwortlicherId: hauptId,
      fachbereichId,
      faelligkeit: new Date("2026-02-01T00:00:00Z").toISOString(),
    });
  }

  beforeAll(async () => {
    await prisma.$connect();
    const fb = await prisma.fachbereich.create({ data: { name: `AT-Fachbereich-${RUN}` } });
    fachbereichId = fb.id;
    const schicht = await prisma.schichtDefinition.create({
      data: { name: `AT-Schicht-${RUN}`, startzeit: "06:00", endzeit: "14:00" },
    });
    zielschichtId = schicht.id;
    const a = await prisma.user.create({
      data: { username: `at-a-${RUN}`, email: `at-a-${RUN}@test.local`, name: "MA A" },
    });
    const b = await prisma.user.create({
      data: { username: `at-b-${RUN}`, email: `at-b-${RUN}@test.local`, name: "MA B" },
    });
    maA = user(a.id);
    maB = user(b.id);
  });

  afterAll(async () => {
    await prisma.aufgabe.deleteMany({ where: { ihAuftragId: { in: auftragsIds } } });
    await prisma.ihAuftrag.deleteMany({ where: { id: { in: auftragsIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [maA.id, maB.id] } } });
    await prisma.schichtDefinition.delete({ where: { id: zielschichtId } }).catch(() => undefined);
    await prisma.fachbereich.delete({ where: { id: fachbereichId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("AT-31: Abschluss einer Aufgabe lässt zweite Aufgabe und SAP-Status unverändert", async () => {
    const auftrag = await neuerAuftrag(`31${RUN}`.slice(0, 9));
    const a = await neueAufgabe(auftrag.id, maA.id);
    const b = await neueAufgabe(auftrag.id, maA.id);

    await rueck.create(maA, a.id, { text: "fertig", statusEntscheidung: AufgabeStatus.ERLEDIGT });

    const aNach = await aufgaben.findOne(a.id);
    const bNach = await aufgaben.findOne(b.id);
    const auftragNach = await ih.findOne(auftrag.id);

    expect(aNach.status).toBe(AufgabeStatus.ERLEDIGT);
    expect(aNach.tatsAbschluss).not.toBeNull();
    expect(bNach.status).toBe(AufgabeStatus.GEPLANT); // unverändert
    expect(auftragNach.sapAbgeschlossen).toBe(false); // SAP-Status unverändert
  });

  it("AT-32: Mehrere Rückmeldungen je Aufgabe – eigene IDs, keine neue Aufgabe", async () => {
    const auftrag = await neuerAuftrag(`32${RUN}`.slice(0, 9));
    const a = await neueAufgabe(auftrag.id, maA.id);

    const r1 = await rueck.create(maA, a.id, {
      text: "Zwischenstand 1",
      statusEntscheidung: AufgabeStatus.NICHT_ERLEDIGT,
    });
    const r2 = await rueck.create(maA, a.id, {
      text: "Zwischenstand 2",
      statusEntscheidung: AufgabeStatus.NICHT_ERLEDIGT,
    });

    expect(r1.id).not.toBe(r2.id);
    const alle = await prisma.rueckmeldung.findMany({ where: { aufgabeId: a.id } });
    expect(alle).toHaveLength(2);
    const anzahlAufgaben = await prisma.aufgabe.count({ where: { ihAuftragId: auftrag.id } });
    expect(anzahlAufgaben).toBe(1); // keine neue Aufgabe entstanden
  });

  it("AT-33: Zeitsumme zählt je Buchung nur einmal (keine Doppelzählung über Rückmeldungen)", async () => {
    const auftrag = await neuerAuftrag(`33${RUN}`.slice(0, 9));
    const a = await neueAufgabe(auftrag.id, maA.id);

    // Eine Rückmeldung + zwei Zeitbuchungen (60 + 30 Min).
    const r = await rueck.create(maA, a.id, {
      text: "gearbeitet",
      statusEntscheidung: AufgabeStatus.NICHT_ERLEDIGT,
    });
    await zeit.create(maA, {
      aufgabeId: a.id,
      beginn: "2026-01-01T08:00:00Z",
      ende: "2026-01-01T09:00:00Z",
      rueckmeldungId: r.id,
    });
    await zeit.create(maA, {
      aufgabeId: a.id,
      beginn: "2026-01-01T10:00:00Z",
      ende: "2026-01-01T10:30:00Z",
      rueckmeldungId: r.id,
    });
    // Zweite Rückmeldung ohne eigene Zeitbuchung.
    await rueck.create(maA, a.id, {
      text: "noch offen",
      statusEntscheidung: AufgabeStatus.NICHT_ERLEDIGT,
    });

    const summe = await zeit.summeFuerAufgabe(a.id);
    expect(summe).toBe(90); // 60 + 30, nicht doppelt
  });

  it("AT-34: Übergabe – Zeiten bleiben beim bisherigen Mitarbeiter, ID/Nummer unverändert", async () => {
    const auftrag = await neuerAuftrag(`34${RUN}`.slice(0, 9));
    const a = await neueAufgabe(auftrag.id, maA.id);
    const nummerVorher = a.aufgabenNummer;

    await zeit.create(maA, {
      aufgabeId: a.id,
      beginn: "2026-01-01T08:00:00Z",
      ende: "2026-01-01T09:00:00Z",
    });

    // Übergabe an Folgeschicht (neuer Hauptverantwortlicher = maB).
    await rueck.create(maA, a.id, {
      text: "Teilbearbeitung, Rest an Folgeschicht",
      statusEntscheidung: AufgabeStatus.AN_FOLGESCHICHT,
      zielschichtId,
      zielMitarbeiterId: maB.id,
    });

    const aNach = await aufgaben.findOne(a.id);
    expect(aNach.id).toBe(a.id); // ID unverändert
    expect(aNach.aufgabenNummer).toBe(nummerVorher); // Nummer unverändert
    expect(aNach.status).toBe(AufgabeStatus.AN_FOLGESCHICHT);

    // Zeitbuchung bleibt beim tatsächlich ausführenden maA.
    const zeiten = await prisma.zeitbuchung.findMany({ where: { aufgabeId: a.id } });
    expect(zeiten).toHaveLength(1);
    expect(zeiten[0].ausfuehrenderId).toBe(maA.id);

    // Neuer aktiver Hauptverantwortlicher ist maB; maA-Hauptrolle wurde beendet.
    const hvAktiv = await prisma.aufgabeMitarbeiter.findMany({
      where: {
        aufgabeId: a.id,
        rolle: AufgabeMitarbeiterRolle.HAUPTVERANTWORTLICH,
        gueltigBis: null,
      },
    });
    expect(hvAktiv).toHaveLength(1);
    expect(hvAktiv[0].userId).toBe(maB.id);
  });

  it("AT-35: Rückmeldung ohne Arbeit erzeugt keine Zeitbuchung", async () => {
    const auftrag = await neuerAuftrag(`35${RUN}`.slice(0, 9));
    const a = await neueAufgabe(auftrag.id, maA.id);

    await rueck.create(maA, a.id, {
      text: "Nichts zu tun gewesen",
      statusEntscheidung: AufgabeStatus.NICHT_MOEGLICH,
      grund: "Anlage lief, kein Eingriff nötig",
    });

    const zeiten = await prisma.zeitbuchung.count({ where: { aufgabeId: a.id } });
    expect(zeiten).toBe(0);
    const rueckmeldungen = await prisma.rueckmeldung.count({ where: { aufgabeId: a.id } });
    expect(rueckmeldungen).toBe(1);
  });

  it("AT-36: SAP-Abschluss lässt lokale Objekte bestehen und macht Konflikt sichtbar", async () => {
    const auftrag = await neuerAuftrag(`36${RUN}`.slice(0, 9));
    const a = await neueAufgabe(auftrag.id, maA.id); // bleibt offen

    await ih.markiereSapAbgeschlossen(auftrag.id);

    const auftragNach = await ih.findOne(auftrag.id);
    const aNach = await aufgaben.findOne(a.id);

    expect(auftragNach.sapAbgeschlossen).toBe(true);
    expect(aNach.status).toBe(AufgabeStatus.GEPLANT); // Aufgabe bleibt erhalten + offen
    expect(auftragNach.hatKonflikt).toBe(true); // Konflikt sichtbar

    // E14: Neuanlage einer Aufgabe ohne Ausnahme-Berechtigung ist gesperrt.
    await expect(neueAufgabe(auftrag.id, maA.id)).rejects.toThrow(/abgeschlossen/i);
  });
});
