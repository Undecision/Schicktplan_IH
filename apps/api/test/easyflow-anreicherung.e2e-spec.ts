import { BadRequestException } from "@nestjs/common";
import type { EasyFlowTagVorschlag } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { EasyFlowAnreicherungService } from "../src/arbeitsplan/easyflow-anreicherung.service";
import type { EasyFlowService } from "../src/integration/easyflow.service";

/**
 * EasyFlow-Anreicherung (U-EF) gegen echte PostgreSQL mit gefaktem EasyFlow:
 * Speichern der ef*-Felder, Skip bei bereits abgefragten Aufträgen, Erzwingen
 * und Markierung bei fachlich nicht ladbaren TAGs. Benötigt DATABASE_URL.
 */
describe("Arbeitsplan – EasyFlow-Anreicherung (e2e)", () => {
  const prisma = new PrismaService();
  const RUN = `${Date.now()}`.slice(-6);
  const SAP = `900${RUN}`;

  let holeTagImpl: (tag: string) => Promise<EasyFlowTagVorschlag>;
  const easyflow = {
    istKonfiguriert: () => true,
    holeTag: (tag: string) => holeTagImpl(tag),
  } as unknown as EasyFlowService;
  const service = new EasyFlowAnreicherungService(prisma, easyflow);

  let auftragId: string;

  beforeAll(async () => {
    await prisma.$connect();
    const auftrag = await prisma.ihAuftrag.create({
      data: { sapAuftragsnummer: SAP, kurztext: "Test", easyFlowTag: "212165" },
    });
    auftragId = auftrag.id;
  });

  afterAll(async () => {
    await prisma.ihAuftrag.deleteMany({ where: { sapAuftragsnummer: SAP } });
    await prisma.$disconnect();
  });

  it("speichert Störung/Ursache/Korrektur und setzt efSynchronisiertAm", async () => {
    holeTagImpl = async (tag) => ({
      tag,
      stoerung: "Lager defekt",
      ursache: "Verschleiß",
      korrekturmassnahme: "Lager getauscht",
      sapIhAuftrag: null,
      datum: null,
      technischerPlatzCode: null,
      objektName: null,
    });
    const r = await service.reichereAuftragAn(auftragId);
    expect(r?.efStoerung).toBe("Lager defekt");
    expect(r?.efUrsache).toBe("Verschleiß");
    expect(r?.efKorrektur).toBe("Lager getauscht");

    const db = await prisma.ihAuftrag.findUnique({ where: { id: auftragId } });
    expect(db?.efStoerung).toBe("Lager defekt");
    expect(db?.efSynchronisiertAm).not.toBeNull();
  });

  it("überspringt bereits abgefragte Aufträge (ohne erzwingen)", async () => {
    let aufgerufen = false;
    holeTagImpl = async (tag) => {
      aufgerufen = true;
      return {
        tag,
        stoerung: "NEU",
        ursache: null,
        korrekturmassnahme: null,
        sapIhAuftrag: null,
        datum: null,
        technischerPlatzCode: null,
        objektName: null,
      };
    };
    const r = await service.reichereAuftragAn(auftragId);
    expect(r).toBeNull();
    expect(aufgerufen).toBe(false);
  });

  it("holt bei erzwingen erneut", async () => {
    holeTagImpl = async (tag) => ({
      tag,
      stoerung: "Aktualisiert",
      ursache: null,
      korrekturmassnahme: null,
      sapIhAuftrag: null,
      datum: null,
      technischerPlatzCode: null,
      objektName: null,
    });
    const r = await service.reichereAuftragAn(auftragId, { erzwingen: true });
    expect(r?.efStoerung).toBe("Aktualisiert");
    expect(r?.efUrsache).toBeNull();
  });

  it("markiert fachlich nicht ladbare TAGs als abgefragt (leer)", async () => {
    const auftrag = await prisma.ihAuftrag.create({
      data: { sapAuftragsnummer: `${SAP}1`, kurztext: "Test2", easyFlowTag: "999999" },
    });
    holeTagImpl = async () => {
      throw new BadRequestException("nicht ladbar");
    };
    const r = await service.reichereAuftragAn(auftrag.id);
    expect(r?.efStoerung).toBeNull();
    expect(r?.efSynchronisiertAm).not.toBeNull();

    const db = await prisma.ihAuftrag.findUnique({ where: { id: auftrag.id } });
    expect(db?.efSynchronisiertAm).not.toBeNull();
    await prisma.ihAuftrag.deleteMany({ where: { sapAuftragsnummer: `${SAP}1` } });
  });
});
