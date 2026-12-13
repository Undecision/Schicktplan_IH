import { type AuthenticatedUser } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { SapImportService } from "../src/arbeitsplan/sap-import.service";
import { ArbeitsplatzZuordnungService } from "../src/arbeitsplan/arbeitsplatz-zuordnung.service";
import { easyFlowAnreicherungStub } from "./support/easyflow-stub";

/**
 * SAP-Import (E7, U01) gegen echte PostgreSQL: Upsert über die SAP-Nummer,
 * TAG-Extraktion, TABG-Abschluss (E14), Schutz des lokalen Langtexts und
 * Import-Protokoll.
 */
describe("Arbeitsplan – SAP-Import (e2e)", () => {
  const prisma = new PrismaService();
  const service = new SapImportService(
    prisma,
    new ArbeitsplatzZuordnungService(prisma),
    easyFlowAnreicherungStub(prisma),
  );

  const RUN = `${Date.now()}`.slice(-6); // für eindeutige 9-stellige Auftragsnummern
  const AUFTRAG_OFFEN = `100${RUN}`; // 9-stellig
  const AUFTRAG_ZU = `200${RUN}`;
  let user: AuthenticatedUser;
  let platzId: string;
  let platzCode: string;
  const protokollIds: string[] = [];

  const zeile = (
    auftrag: string,
    kurztext: string,
    status: string,
    platz: string,
    kosten: string,
    p: string,
  ) =>
    `|   13.08.2026|7115     |${platz.padEnd(10)}|${auftrag}|Breitstanze 7115    |${kurztext}|WAS     |${status}|Bez |TS-EL    | ${kosten} |EUR  |        |         |       |PM01|13.08.2026|04:18:03|E |${p}|`;

  const KOPF = [
    "|   Erf.datum |Kostenst.|TechnPlatz|Auftrag  |…|Kurztext|…|Systemstatus|…|  GesSumIst|…|P|",
    "----------------------------------------",
  ];

  beforeAll(async () => {
    await prisma.$connect();
    platzCode = `SAP${RUN}`.slice(0, 10);
    const platz = await prisma.technischerPlatz.create({
      data: { bezeichnung: `SAP-Platz ${RUN}`, code: platzCode },
    });
    platzId = platz.id;
    const u = await prisma.user.create({
      data: { username: `sapimp-${RUN}`, email: `sapimp-${RUN}@t.local`, name: "Importeur" },
    });
    user = {
      id: u.id,
      username: u.username,
      email: u.email,
      name: u.name,
      rollen: [],
      permissions: [] as AuthenticatedUser["permissions"],
      gewerkeSichtbarkeit: [],
    };
  });

  afterAll(async () => {
    await prisma.importProtokoll.deleteMany({ where: { id: { in: protokollIds } } });
    await prisma.ihAuftrag.deleteMany({
      where: { sapAuftragsnummer: { in: [AUFTRAG_OFFEN, AUFTRAG_ZU] } },
    });
    await prisma.importProtokoll.deleteMany({ where: { benutzerId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.technischerPlatz.delete({ where: { id: platzId } });
    await prisma.$disconnect();
  });

  it("legt Aufträge neu an, parst TAG, setzt TABG-Abschluss und matcht den Platz", async () => {
    const inhalt = [
      ...KOPF,
      zeile(
        AUFTRAG_OFFEN,
        "TAG 191934: Motorschutz",
        "FREI ABRV KKMP VOKL",
        platzCode,
        "72,39",
        "3",
      ),
      zeile(
        AUFTRAG_ZU,
        "Wartung laut QM-Dok.",
        "TABG TRÜC ABRV KKMP VOKL",
        platzCode,
        "1.375,41",
        "2",
      ),
      "|  *          |…|…|…|997,00 |…| |",
    ].join("\n");

    const ergebnis = await service.importiere(user, inhalt, "sap.txt");
    protokollIds.push(ergebnis.protokollId);

    expect(ergebnis.anzahlNeu).toBe(2);
    expect(ergebnis.anzahlAktualisiert).toBe(0);
    expect(ergebnis.anzahlFehler).toBe(0);
    expect(ergebnis.ergebnis).toBe("ERFOLG");
    expect(ergebnis.anzahlUebersprungen).toBeGreaterThanOrEqual(3); // Kopf/Trenn/Summe

    const offen = await prisma.ihAuftrag.findUnique({
      where: { sapAuftragsnummer: AUFTRAG_OFFEN },
    });
    expect(offen?.easyFlowTag).toBe("191934");
    expect(offen?.sapAbgeschlossen).toBe(false);
    expect(offen?.offen).toBe(true);
    expect(offen?.technischerPlatzId).toBe(platzId); // Match über Code
    expect(Number(offen?.kostenGesamt)).toBeCloseTo(72.39);
    expect(offen?.langtextQuelle).toBe("SAP_KURZTEXT");

    const zu = await prisma.ihAuftrag.findUnique({ where: { sapAuftragsnummer: AUFTRAG_ZU } });
    expect(zu?.sapAbgeschlossen).toBe(true); // TABG
    expect(Number(zu?.kostenGesamt)).toBeCloseTo(1375.41);
  });

  it("aktualisiert beim erneuten Import und überschreibt den lokalen Langtext NICHT", async () => {
    // Lokalen Langtext manuell setzen (wie eine Pflege im Tool).
    await prisma.ihAuftrag.update({
      where: { sapAuftragsnummer: AUFTRAG_OFFEN },
      data: { langtextLokal: "Vom Planer gepflegt", langtextQuelle: "MANUELL" },
    });

    const inhalt = [
      ...KOPF,
      zeile(
        AUFTRAG_OFFEN,
        "TAG 191934: Motorschutz (Update)",
        "TABG ABRV KKMP VOKL",
        platzCode,
        "100,00",
        "3",
      ),
    ].join("\n");

    const ergebnis = await service.importiere(user, inhalt, "sap2.txt");
    protokollIds.push(ergebnis.protokollId);
    expect(ergebnis.anzahlNeu).toBe(0);
    expect(ergebnis.anzahlAktualisiert).toBe(1);

    const offen = await prisma.ihAuftrag.findUnique({
      where: { sapAuftragsnummer: AUFTRAG_OFFEN },
    });
    expect(offen?.langtextLokal).toBe("Vom Planer gepflegt"); // NICHT überschrieben
    expect(offen?.langtextQuelle).toBe("MANUELL");
    expect(offen?.sapAbgeschlossen).toBe(true); // jetzt TABG
    expect(Number(offen?.kostenGesamt)).toBeCloseTo(100);
  });

  it("übernimmt Prio/VerArbPl, Fachbereich aus techn. Platz und Gewerk aus Zuordnung", async () => {
    const fb = await prisma.fachbereich.create({ data: { name: `SAP-FB-${RUN}` } });
    const gw = await prisma.gewerk.create({ data: { name: `SAP-GW-${RUN}` } });
    // Fachbereich am technischen Platz pflegen (wie in der Verwaltung).
    await prisma.technischerPlatz.update({
      where: { id: platzId },
      data: { fachbereichId: fb.id },
    });
    // Arbeitsplatz-Zuordnung „TS-EL" → nur Gewerk.
    await prisma.sapArbeitsplatzZuordnung.upsert({
      where: { arbeitsplatz: "TS-EL" },
      create: { arbeitsplatz: "TS-EL", gewerkId: gw.id },
      update: { gewerkId: gw.id, fachbereichId: null },
    });

    const auftrag = `300${RUN}`;
    // VerArbPl „TS-EL" (Zeile-Template); Prio „1".
    const inhalt = [...KOPF, zeile(auftrag, "DSP: Test", "FREI ABRV", platzCode, "5,00", "1")].join(
      "\n",
    );
    const ergebnis = await service.importiere(user, inhalt, "sap3.txt");
    protokollIds.push(ergebnis.protokollId);

    const row = await prisma.ihAuftrag.findUnique({ where: { sapAuftragsnummer: auftrag } });
    expect(row?.sapPrioritaet).toBe("KRITISCH"); // P=1
    expect(row?.verantwArbeitsplatz).toBe("TS-EL");
    expect(row?.fachbereichId).toBe(fb.id); // aus technischem Platz
    expect(row?.gewerkId).toBe(gw.id); // aus Arbeitsplatz-Zuordnung

    await prisma.ihAuftrag.delete({ where: { sapAuftragsnummer: auftrag } });
    await prisma.sapArbeitsplatzZuordnung.deleteMany({ where: { arbeitsplatz: "TS-EL" } });
    await prisma.technischerPlatz.update({ where: { id: platzId }, data: { fachbereichId: null } });
    await prisma.gewerk.delete({ where: { id: gw.id } });
    await prisma.fachbereich.delete({ where: { id: fb.id } });
  });

  it("schreibt ein Import-Protokoll und listet es", async () => {
    const liste = await service.protokolle(10);
    const eigene = liste.filter((p) => protokollIds.includes(p.id));
    expect(eigene.length).toBeGreaterThanOrEqual(2);
    expect(eigene[0].art).toBe("SAP");
    expect(eigene[0].benutzerName).toBe("Importeur");
  });
});
