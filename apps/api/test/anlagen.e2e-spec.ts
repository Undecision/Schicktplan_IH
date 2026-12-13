import { ConflictException } from "@nestjs/common";
import { PrismaService } from "../src/prisma/prisma.service";
import { AnlagenService } from "../src/arbeitsplan/anlagen.service";
import { WartungService } from "../src/arbeitsplan/wartung.service";

/**
 * Anlagen (E3, AP-AD-003): Anlage/Verteiler pflegen und historisierte
 * Platzzuordnung – Änderungen ordnen vergangene Wartungen nicht neu zu (AT-39).
 * Benötigt DATABASE_URL.
 */
describe("Arbeitsplan – Anlagen (e2e)", () => {
  const prisma = new PrismaService();
  const service = new AnlagenService(prisma);
  const wartung = new WartungService(prisma);
  const RUN = `${Date.now()}`.slice(-7);
  const KENNUNG = `ANL-${RUN}`;
  let anlageId = "";
  const plaetze: string[] = [];
  const ereignisse: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
    for (const n of [1, 2]) {
      const p = await prisma.technischerPlatz.create({
        data: { code: `TP${RUN}${n}`, bezeichnung: `Platz ${n}` },
      });
      plaetze.push(p.id);
    }
  });

  afterAll(async () => {
    await prisma.wartungsereignis.deleteMany({ where: { id: { in: ereignisse } } });
    await prisma.anlageTechnischerPlatz.deleteMany({ where: { anlageId } });
    await prisma.anlage.deleteMany({ where: { kennung: KENNUNG } });
    await prisma.technischerPlatz.deleteMany({ where: { id: { in: plaetze } } });
    await prisma.$disconnect();
  });

  it("legt eine Anlage an und normalisiert den Verteiler", async () => {
    const a = await service.erstelle({
      kennung: KENNUNG,
      bezeichnung: "Beschichtungsanlage Test",
      empfaengerAn: [" Meister@Werk.de ", "meister@werk.de", "prod@werk.de"],
    });
    anlageId = a.id;
    expect(a.empfaengerAn).toEqual(["meister@werk.de", "prod@werk.de"]);
    expect(a.aktiv).toBe(true);
    await expect(service.erstelle({ kennung: KENNUNG, bezeichnung: "x" })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("aktualisiert Felder einzeln", async () => {
    const a = await service.aktualisiere(anlageId, {
      produktionsbereich: "Beschichtung",
      empfaengerCc: ["leitung@werk.de"],
    });
    expect(a.produktionsbereich).toBe("Beschichtung");
    expect(a.empfaengerCc).toEqual(["leitung@werk.de"]);
    expect(a.bezeichnung).toBe("Beschichtungsanlage Test");
  });

  it("historisiert die Platzzuordnung", async () => {
    // Erste Zuordnung gilt rückwirkend
    let a = await service.setzePlaetze(anlageId, [plaetze[0]!]);
    expect(a.technischePlaetze.map((p) => p.id)).toEqual([plaetze[0]]);
    const erste = await prisma.anlageTechnischerPlatz.findFirstOrThrow({ where: { anlageId } });
    expect(erste.gueltigVon).toBeNull();

    // Vergangenes Ereignis anlegen
    const alt = await prisma.wartungsereignis.create({
      data: {
        anlageId,
        typ: "WARTUNG",
        beginn: new Date("2025-01-08T05:00:00Z"),
        ende: new Date("2025-01-08T13:00:00Z"),
      },
    });
    ereignisse.push(alt.id);

    // Wechsel: Platz 1 raus, Platz 2 rein
    a = await service.setzePlaetze(anlageId, [plaetze[1]!]);
    expect(a.technischePlaetze.map((p) => p.id)).toEqual([plaetze[1]]);

    // Das alte Ereignis behält seinen damaligen Platz (nicht neu zugeordnet)
    const detail = await wartung.ereignis(alt.id);
    expect(detail.technischePlaetze.map((p) => p.id)).toEqual([plaetze[0]]);

    // Ein künftiges Ereignis sieht nur den neuen Platz
    const neu = await prisma.wartungsereignis.create({
      data: {
        anlageId,
        typ: "WARTUNG",
        beginn: new Date(Date.now() + 7 * 86_400_000),
        ende: new Date(Date.now() + 7 * 86_400_000 + 8 * 3_600_000),
      },
    });
    ereignisse.push(neu.id);
    const zukunft = await wartung.ereignis(neu.id);
    expect(zukunft.technischePlaetze.map((p) => p.id)).toEqual([plaetze[1]]);

    const liste = await service.liste();
    expect(liste.find((x) => x.id === anlageId)?.naechstesEreignis?.id).toBe(neu.id);
  });
});
