import ExcelJS from "exceljs";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { WplImportService } from "../src/arbeitsplan/wpl-import.service";
import { WartungService } from "../src/arbeitsplan/wartung.service";

/**
 * WPL-Import (U02, E16/E18) gegen echte PostgreSQL: Datei im Layout des
 * Original-Fertigungsplans erzeugen, importieren, Plan ändern, erneut
 * importieren – Ereignisse neu/aktualisiert/entfallen, Konfliktwarnung bei
 * vorhandener Übergabe, Versionierung. Benötigt DATABASE_URL.
 */
describe("Arbeitsplan – WPL-Import (e2e)", () => {
  const prisma = new PrismaService();
  const service = new WplImportService(prisma);
  const RUN = `${Date.now()}`.slice(-6);
  const A = `E2E-${RUN}-A`;
  const B = `E2E-${RUN}-B`;
  // Weit in der Zukunft, damit keine echten Plandaten berührt werden.
  const TAGE = ["2031-03-10", "2031-03-11", "2031-03-12"];
  let user: AuthenticatedUser;
  const protokolle: string[] = [];
  const wartung = new WartungService(prisma);
  const SAP = `9${RUN}01`;

  const serial = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25569;

  /** Plan: Status je Anlage für [Tag][F,S,N]. */
  async function datei(plan: Record<string, (string | [string, string])[][]>): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Fertigungsplan");
    ws.getCell(3, 3).value = "Produktion";
    ws.getCell(3, 9).value = "P";
    ws.getCell(3, 10).value = "Produktion";
    const kopf: Record<number, string> = { 1: "year1", 5: "Datum", 6: "shift", 7: "Anlagen" };
    const namen = Object.keys(plan);
    namen.forEach((n, i) => {
      kopf[8 + i * 3] = `p${i + 1}`;
      kopf[10 + i * 3] = n;
    });
    kopf[8 + namen.length * 3] = "Anmerkungen";
    Object.entries(kopf).forEach(([c, v]) => (ws.getCell(5, Number(c)).value = v));
    let zeile = 8;
    TAGE.forEach((tag, t) =>
      ["F", "S", "N"].forEach((schicht, s) => {
        ws.getCell(zeile, 4).value = schicht;
        ws.getCell(zeile, 5).value = serial(tag);
        ws.getCell(zeile, 6).value = ["A", "B", "C"][(t + s) % 3]; // Schichtgruppe
        namen.forEach((n, i) => {
          const zelle = plan[n]![t]![s];
          if (!zelle) return;
          const [status, text] = Array.isArray(zelle) ? zelle : [zelle, undefined];
          ws.getCell(zeile, 8 + i * 3).value = status;
          if (text) ws.getCell(zeile, 10 + i * 3).value = text;
        });
        zeile++;
      }),
    );
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async function ereignisse(name: string) {
    return prisma.wartungsereignis.findMany({
      where: { anlage: { kennung: name } },
      orderBy: { beginn: "asc" },
    });
  }

  beforeAll(async () => {
    await prisma.$connect();
    // Ältester Benutzer (Bootstrap-Admin) – nicht von parallelen Suiten gelöscht.
    const u = await prisma.user.findFirstOrThrow({
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    user = {
      id: u.id,
      username: "e2e",
      email: "e2e@example.com",
      name: "E2E",
      rollen: [],
      permissions: [],
      gewerkeSichtbarkeit: [],
    };
  });

  afterAll(async () => {
    const anlagen = await prisma.anlage.findMany({
      where: { kennung: { in: [A, B] } },
      select: { id: true },
    });
    const ids = anlagen.map((a) => a.id);
    const importe = await prisma.wplImport.findMany({
      where: { importProtokollId: { in: protokolle } },
      select: { id: true },
    });
    await prisma.aufgabe.deleteMany({ where: { ihAuftrag: { sapAuftragsnummer: SAP } } });
    await prisma.ihAuftrag.deleteMany({ where: { sapAuftragsnummer: SAP } });
    await prisma.wplZelle.deleteMany({ where: { anlageId: { in: ids } } });
    await prisma.wartungsuebergabe.deleteMany({ where: { anlageId: { in: ids } } });
    await prisma.wartungsereignis.deleteMany({ where: { anlageId: { in: ids } } });
    await prisma.anlage.deleteMany({ where: { id: { in: ids } } });
    await prisma.wplImport.deleteMany({ where: { id: { in: importe.map((i) => i.id) } } });
    await prisma.importProtokoll.deleteMany({ where: { id: { in: protokolle } } });
    // Testversionen waren „aktuell" – vorherigen Stand wiederherstellen.
    if ((await prisma.wplImport.count({ where: { istAktuell: true } })) === 0) {
      const letzte = await prisma.wplImport.findFirst({ orderBy: { createdAt: "desc" } });
      if (letzte)
        await prisma.wplImport.update({ where: { id: letzte.id }, data: { istAktuell: true } });
    }
    await prisma.$disconnect();
  });

  it("legt Anlagen und zusammengefasste Ereignisse an", async () => {
    const r = await service.importiere(
      user,
      await datei({
        [A]: [
          [["W", "IH-Wartung"], "P", "P"],
          ["P", ["R", "Reparatur AGV"], "R"],
          ["R", "P", "P"],
        ],
        [B]: [
          ["S", "S", "S"],
          ["P", "P", "P"],
          ["P", "P", "P"],
        ],
      }),
      "wpl-e2e.xlsx",
    );
    protokolle.push(r.protokollId);

    expect(r.fehler).toEqual([]);
    expect(r.ergebnis).toBe("ERFOLG");
    expect(r.anlagenNeu.sort()).toEqual([A, B].sort());
    expect(r.anzahlSchichten).toBe(9);
    expect(r.anzahlZellen).toBe(18);
    expect(r.ereignisseNeu).toBe(3);
    // Reihenfolge aus der WPL-Spaltenfolge
    const sort = await prisma.anlage.findMany({
      where: { kennung: { in: [A, B] } },
      select: { kennung: true, sortierung: true },
    });
    expect(Object.fromEntries(sort.map((x) => [x.kennung, x.sortierung]))).toEqual({
      [A]: 10,
      [B]: 20,
    });

    const a = await ereignisse(A);
    expect(a.map((e) => e.typ)).toEqual(["WARTUNG", "REPARATUR"]);
    // Reparatur: 11.03. Spätschicht bis 12.03. Frühschicht (über Mitternacht)
    const rep = a[1]!;
    expect(rep.text).toBe("Reparatur AGV");
    expect(rep.beginn.getTime()).toBeLessThan(rep.ende.getTime());
    expect(rep.ende.getTime() - rep.beginn.getTime()).toBe(24 * 3_600_000);

    const zellen = await prisma.wplZelle.count({ where: { wartungsereignisId: rep.id } });
    expect(zellen).toBe(3);
  });

  it("liefert Matrix, nächste Ereignisse mit Aufgabenzähler und Detail", async () => {
    const anlageA = await prisma.anlage.findUniqueOrThrow({ where: { kennung: A } });
    const fachbereich = await prisma.fachbereich.findFirstOrThrow({ select: { id: true } });
    const auftrag = await prisma.ihAuftrag.create({
      data: { sapAuftragsnummer: SAP, kurztext: "Lager tauschen", anlageId: anlageA.id },
    });
    await prisma.aufgabe.create({
      data: {
        ihAuftragId: auftrag.id,
        kurztext: "Lager AGV tauschen",
        beschreibung: "während Reparatur",
        faelligkeit: new Date("2031-03-12T00:00:00Z"),
        aktPlantermin: new Date("2031-03-12T00:00:00Z"),
        fachbereichId: fachbereich.id,
        erstellerId: user.id,
      },
    });

    const matrix = await wartung.matrix("2031-03-12");
    expect(matrix.von).toBe("2031-03-10"); // Montag
    expect(matrix.kw).toBe(11);
    // Anwesende Schichtgruppe je Datum/Schicht (10.03.: F=A, S=B, N=C)
    const gruppe = (d: string, sch: string) =>
      matrix.besetzung.find((x) => x.datum === d && x.schicht === sch)?.gruppe;
    expect([
      gruppe("2031-03-10", "F"),
      gruppe("2031-03-10", "S"),
      gruppe("2031-03-10", "N"),
    ]).toEqual(["A", "B", "C"]);
    const zeileA = matrix.anlagen.find((a) => a.kennung === A)!;
    expect(zeileA.zellen).toHaveLength(9);
    expect(zeileA.zellen.find((z) => z.datum === "2031-03-10" && z.schicht === "F")).toMatchObject({
      status: "W",
      text: "IH-Wartung",
    });

    const liste = await wartung.ereignisse({ ab: "2031-03-01T00:00:00Z", anlageId: anlageA.id });
    expect(liste.map((e) => `${e.typ}:${e.anzahlAufgaben}`)).toEqual(["WARTUNG:0", "REPARATUR:1"]);
    // Besetzung während der Ereignisse (Reparatur über Mitternacht: 11.03. S/N, 12.03. F)
    const bes = (i: number) =>
      liste[i]!.besetzung.map((x) => `${x.datum} ${x.schicht} ${x.gruppe}`);
    expect(bes(0)).toEqual(["2031-03-10 F A"]);
    expect(bes(1)).toEqual(["2031-03-11 S C", "2031-03-11 N A", "2031-03-12 F C"]);
    // Stillstand nur auf Wunsch
    const mitStillstand = await wartung.ereignisse({
      ab: "2031-03-01T00:00:00Z",
      typen: ["STILLSTAND"],
    });
    expect(mitStillstand.some((e) => e.anlageKennung === B)).toBe(true);

    const detail = await wartung.ereignis(liste[1]!.id);
    expect(detail.aufgabenImZeitraum.map((a) => a.kurztext)).toEqual(["Lager AGV tauschen"]);
    expect(detail.offeneIhAuftraege.map((a) => a.sapAuftragsnummer)).toEqual([SAP]);
  });

  it("erkennt Änderungen: aktualisiert, entfallen (mit Konfliktwarnung), versioniert", async () => {
    const wartung = (await ereignisse(A)).find((e) => e.typ === "WARTUNG")!;
    await prisma.wartungsuebergabe.create({
      data: { wartungsereignisId: wartung.id, anlageId: wartung.anlageId },
    });

    const r = await service.importiere(
      user,
      await datei({
        [A]: [
          ["P", "P", "P"], // Wartung entfällt
          ["P", ["R", "Reparatur AGV"], "R"],
          ["R", "R", "P"], // Reparatur eine Schicht länger
        ],
        [B]: [
          ["S", "S", "S"],
          ["P", "P", "P"],
          ["P", "P", "P"],
        ],
      }),
      "wpl-e2e-v2.xlsx",
    );
    protokolle.push(r.protokollId);

    expect(r.ereignisseNeu).toBe(0);
    expect(r.ereignisseAktualisiert).toBe(1);
    expect(r.ereignisseEntfallen).toBe(1);
    expect(r.entfalleneMitUebergabe).toBe(1);
    expect(r.ergebnis).toBe("TEILWEISE");
    expect(r.warnungen[0]?.meldung).toMatch(/entfallen.*Übergabe/);

    const a = await ereignisse(A);
    expect(a.find((e) => e.id === wartung.id)?.aktivImPlan).toBe(false); // bleibt erhalten
    const rep = a.find((e) => e.typ === "REPARATUR")!;
    expect(rep.ende.getTime() - rep.beginn.getTime()).toBe(32 * 3_600_000);

    const versionen = await prisma.wplImport.findMany({
      where: { importProtokollId: { in: protokolle } },
      select: { istAktuell: true, importProtokollId: true },
    });
    expect(versionen).toHaveLength(2);
    expect(versionen.find((v) => v.istAktuell)?.importProtokollId).toBe(r.protokollId);
  });

  it("protokolliert unlesbare Dateien als Fehler ohne neue Version", async () => {
    const r = await service.importiere(user, Buffer.from("kein excel"), "kaputt.xlsx");
    protokolle.push(r.protokollId);
    expect(r.ergebnis).toBe("FEHLER");
    expect(r.wplImportId).toBeNull();
    expect(r.fehler[0]?.meldung).toMatch(/nicht gelesen/);
  });
});
