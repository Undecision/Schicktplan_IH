import { Readable } from "node:stream";
import { ConflictException, UnsupportedMediaTypeException } from "@nestjs/common";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import type { StorageService } from "../src/storage/storage.service";
import type { PdfService } from "../src/pdf/pdf.service";
import type { VirusScanService } from "../src/anhaenge/virus-scan.service";
import { WartungService } from "../src/arbeitsplan/wartung.service";
import { VorlagenService } from "../src/arbeitsplan/vorlagen.service";
import { WartungsuebergabenService } from "../src/arbeitsplan/wartungsuebergaben.service";

/**
 * Wartungsübergabe (AP-WR-005…007, E11/E12) gegen echte PostgreSQL mit
 * Speicher- und PDF-Stub: Protokoll, Entwurf ändern, E-Mail-Entwurf, Rückgabe,
 * Rückläufer, stabile Vorlagenversion für Altprotokolle. Benötigt DATABASE_URL.
 */
describe("Arbeitsplan – Wartungsübergabe (e2e)", () => {
  const prisma = new PrismaService();
  const objekte = new Map<string, Buffer>();
  const storage = {
    putObject: async (key: string, buffer: Buffer) => void objekte.set(key, buffer),
    getObjectStream: async (key: string) => Readable.from([objekte.get(key) ?? Buffer.alloc(0)]),
    removeObject: async (key: string) => void objekte.delete(key),
  } as unknown as StorageService;
  // PDF-Stub: liefert das gefüllte HTML zurück, damit der Inhalt prüfbar ist.
  const pdfAufrufe: { isoliert?: boolean }[] = [];
  const pdf = {
    renderPdf: async (html: string, optionen: { isoliert?: boolean } = {}) => {
      pdfAufrufe.push(optionen);
      return Buffer.from(html, "utf8");
    },
  } as unknown as PdfService;
  const virus = { scan: async () => undefined } as unknown as VirusScanService;
  const wartung = new WartungService(prisma);
  const vorlagen = new VorlagenService(prisma, storage);
  const service = new WartungsuebergabenService(prisma, storage, pdf, vorlagen, wartung, virus);

  const RUN = `${Date.now()}`.slice(-7);
  const user = { id: "u", name: "Meister Müller", permissions: [] } as unknown as AuthenticatedUser;
  let anlageId = "";
  let ereignisA = "";
  let ereignisB = "";
  let uebergabeId = "";
  const vorlagenIds: string[] = [];

  const daten = (von = "Max Produktion") => ({
    zeitpunkt: "2031-05-06T05:00:00.000Z",
    uebergebenVon: von,
    uebernommenVon: "Erika IH",
    sicherheit: "Hauptschalter aus <abgeschlossen>",
    bemerkung: null,
  });

  beforeAll(async () => {
    await prisma.$connect();
    const anlage = await prisma.anlage.create({
      data: {
        kennung: `WUE-${RUN}`,
        bezeichnung: "Testanlage",
        empfaengerAn: ["meister@werk.de"],
        empfaengerCc: ["leitung@werk.de"],
      },
    });
    anlageId = anlage.id;
    for (const tag of ["06", "13"]) {
      const e = await prisma.wartungsereignis.create({
        data: {
          anlageId,
          typ: "WARTUNG",
          beginn: new Date(`2031-05-${tag}T04:00:00Z`),
          ende: new Date(`2031-05-${tag}T12:00:00Z`),
          text: "IH-Wartung\nFa. Schmidt",
        },
      });
      if (tag === "06") ereignisA = e.id;
      else ereignisB = e.id;
    }
  });

  afterAll(async () => {
    await prisma.wartungsuebergabe.deleteMany({ where: { anlageId } });
    await prisma.wartungsereignis.deleteMany({ where: { anlageId } });
    await prisma.anlage.deleteMany({ where: { id: anlageId } });
    await prisma.vorlage.deleteMany({ where: { id: { in: vorlagenIds } } });
    await prisma.$disconnect();
  });

  it("erstellt das Protokoll aus der Systemvorlage (isoliert gerendert, escaped)", async () => {
    const u = await service.erstelle(user, ereignisA, daten());
    uebergabeId = u.id;
    expect(u.status).toBe("ENTWURF");
    expect(u.vorlageName).toBe("Systemvorlage");
    expect(u.empfaenger).toEqual({ an: ["meister@werk.de"], cc: ["leitung@werk.de"] });
    expect(u.hatPdf).toBe(true);
    expect(pdfAufrufe.at(-1)).toEqual({ isoliert: true });

    const row = await prisma.wartungsuebergabe.findUniqueOrThrow({ where: { id: u.id } });
    const html = objekte.get(row.pdfObjectKey!)!.toString("utf8");
    expect(html).toContain(`WUE-${RUN}`);
    expect(html).toContain("IH-Wartung<br/>Fa. Schmidt");
    expect(html).toContain("Hauptschalter aus &lt;abgeschlossen&gt;"); // escaped
    expect(html).toContain("Meister Müller");
  });

  it("lässt keine zweite offene Übergabe zu und ändert den Entwurf", async () => {
    await expect(service.erstelle(user, ereignisA, daten())).rejects.toBeInstanceOf(
      ConflictException,
    );
    const vorher = await prisma.wartungsuebergabe.findUniqueOrThrow({ where: { id: uebergabeId } });
    const geaendert = await service.aktualisiere(
      { ...user, name: "Jemand anderes" } as AuthenticatedUser,
      uebergabeId,
      daten("Erika Produktion"),
    );
    expect(geaendert.uebergabe?.uebergebenVon).toBe("Erika Produktion");
    const nachher = await prisma.wartungsuebergabe.findUniqueOrThrow({
      where: { id: uebergabeId },
    });
    expect(nachher.pdfObjectKey).not.toBe(vorher.pdfObjectKey);
    expect(objekte.has(vorher.pdfObjectKey!)).toBe(false); // alter Entwurf entfernt
    // Ersteller bleibt erhalten
    expect(objekte.get(nachher.pdfObjectKey!)!.toString("utf8")).toContain("Meister Müller");
  });

  it("erzeugt den E-Mail-Entwurf mit PDF und setzt „versendet“", async () => {
    const { dateiname, inhalt } = await service.mailEntwurf(user, uebergabeId);
    const eml = inhalt.toString("utf8");
    expect(dateiname).toMatch(/^Wartungsuebergabe_WUE-\d+_2031-05-06\.eml$/);
    expect(eml).toMatch(/^X-Unsent: 1/);
    expect(eml).toContain("To: meister@werk.de");
    expect(eml).toContain("Cc: leitung@werk.de");
    expect(eml).toContain("Content-Type: application/pdf");
    const u = (await service.fuerEreignis(ereignisA))[0]!;
    expect(u.status).toBe("VERSENDET");
    await expect(service.aktualisiere(user, uebergabeId, daten())).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("archiviert den Rückläufer und schließt mit der Rückgabe ab", async () => {
    await expect(
      service.signiertHochladen(uebergabeId, {
        originalname: "x.exe",
        mimetype: "application/x-msdownload",
        size: 10,
        buffer: Buffer.from("MZ"),
      } as never),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);

    const mitScan = await service.signiertHochladen(uebergabeId, {
      originalname: "scan.jpg",
      mimetype: "image/jpeg",
      size: 4,
      buffer: Buffer.from("JPEG"),
    } as never);
    expect(mitScan.hatSigniertesDokument).toBe(true);
    const datei = await service.signiertDatei(uebergabeId);
    expect(datei.mime).toBe("image/jpeg");
    expect(datei.dateiname).toMatch(/_unterschrieben\.jpg$/);

    const fertig = await service.rueckgabe(uebergabeId, {
      zeitpunkt: "2031-05-06T12:30:00.000Z",
      zurueckgegebenVon: "Erika IH",
      uebernommenVon: "Max Produktion",
      durchgefuehrteArbeiten: "Lager getauscht",
      anlageFreigegeben: true,
      bemerkung: null,
    });
    expect(fertig.status).toBe("ABGESCHLOSSEN");
    expect(fertig.rueckgabe?.anlageFreigegeben).toBe(true);

    const detail = await wartung.ereignis(ereignisA);
    expect(detail.uebergaben.map((x) => x.status)).toEqual(["ABGESCHLOSSEN"]);
  });

  it("verwendet eine neue Standardvorlage, ohne Altprotokolle zu verändern", async () => {
    const v1 = await vorlagen.erstelle({
      name: `Test-${RUN}`,
      html: "<h1>V1 {{anlage.kennung}}</h1><script>x()</script>",
      istStandard: true,
    });
    vorlagenIds.push(v1.id);
    expect(v1.version).toBe(1);
    expect(await vorlagen.html(v1.id)).not.toContain("<script"); // bereinigt

    const neu = await service.erstelle(user, ereignisB, daten());
    expect(neu.vorlageName).toBe(`Test-${RUN}`);
    expect(neu.vorlageVersion).toBe(1);

    const v2 = await vorlagen.erstelle({
      name: `Test-${RUN}`,
      html: "<h1>V2 {{anlage.kennung}}</h1>",
    });
    vorlagenIds.push(v2.id);
    expect(v2.version).toBe(2);

    // Entwurf neu erzeugen → weiterhin Version 1 (gespeicherte Vorlagenversion)
    await service.aktualisiere(user, neu.id, daten("Neu"));
    const row = await prisma.wartungsuebergabe.findUniqueOrThrow({ where: { id: neu.id } });
    expect(objekte.get(row.pdfObjectKey!)!.toString("utf8")).toContain("V1 WUE-");

    // Altprotokoll (Systemvorlage) unverändert
    const alt = (await service.fuerEreignis(ereignisA))[0]!;
    expect(alt.vorlageName).toBe("Systemvorlage");
  });
});
