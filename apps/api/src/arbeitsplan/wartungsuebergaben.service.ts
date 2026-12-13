import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { Prisma, WartungsuebergabeStatus } from "@prisma/client";
import type {
  AuthenticatedUser,
  WartungsrueckgabeDaten,
  WartungsuebergabeDaten,
  WartungsuebergabeView,
} from "@schichtbuch/shared";
import { WARTUNGSEREIGNIS_TYP_LABELS } from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { PdfService } from "../pdf/pdf.service";
import { VirusScanService } from "../anhaenge/virus-scan.service";
import type { UploadedFileLike } from "../anhaenge/anhaenge.service";
import { WartungService } from "./wartung.service";
import { VorlagenService } from "./vorlagen.service";
import { baueEml, sichererDateiname } from "./eml";
import { baueWerte, formatWerkszeit, fuelleVorlage } from "./wartungsuebergabe.vorlage";
import { UEBERGABE_INCLUDE, alsUebergabeView } from "./wartungsuebergabe.mapper";
import { werksDatum } from "./wpl-zeit";

const APP_NAME = "Schichtbuch";

/** Rückläufer: Scan als PDF oder Foto vom Handy (E11, E19). */
const SIGNIERT_TYPEN: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};
const SIGNIERT_MAX_BYTES = 50 * 1024 * 1024;
const MIME_NACH_ENDUNG = Object.fromEntries(Object.entries(SIGNIERT_TYPEN).map(([m, e]) => [e, m]));

/**
 * Wartungsübergabe (AP-WR-005…007, E11/E12): Protokoll-PDF aus versionierter
 * Vorlage, E-Mail-Entwurf (.eml) mit PDF-Anhang an den Anlagen-Verteiler – kein
 * Autoversand –, Rückgabe und Archivierung des unterschriebenen Rückläufers.
 * Erzeugte PDFs werden archiviert; eine spätere Vorlagenänderung berührt sie nicht.
 */
@Injectable()
export class WartungsuebergabenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly pdf: PdfService,
    private readonly vorlagen: VorlagenService,
    private readonly wartung: WartungService,
    private readonly virusScan: VirusScanService,
  ) {}

  async fuerEreignis(ereignisId: string): Promise<WartungsuebergabeView[]> {
    const rows = await this.prisma.wartungsuebergabe.findMany({
      where: { wartungsereignisId: ereignisId },
      orderBy: { createdAt: "desc" },
      include: UEBERGABE_INCLUDE,
    });
    return rows.map(alsUebergabeView);
  }

  async erstelle(
    user: AuthenticatedUser,
    ereignisId: string,
    uebergabe: WartungsuebergabeDaten,
  ): Promise<WartungsuebergabeView> {
    const ereignis = await this.wartung.ereignis(ereignisId);
    const offen = await this.prisma.wartungsuebergabe.count({
      where: {
        wartungsereignisId: ereignisId,
        status: { not: WartungsuebergabeStatus.ABGESCHLOSSEN },
      },
    });
    if (offen > 0) {
      throw new ConflictException("Für dieses Ereignis gibt es bereits eine offene Übergabe.");
    }
    const vorlage = await this.vorlagen.fuerAnlage(ereignis.anlageId);
    const verteiler = ereignis.verteiler;
    const id = randomUUID();
    const pdf = await this.rendere(vorlage.html, {
      id,
      erstelltVon: user.name,
      ereignisId,
      uebergabe,
      verteiler,
      erstelltAm: new Date(),
    });
    const pdfObjectKey = await this.speicherePdf(id, pdf);
    const row = await this.prisma.wartungsuebergabe.create({
      data: {
        id,
        wartungsereignisId: ereignisId,
        anlageId: ereignis.anlageId,
        vorlageId: vorlage.id,
        vorlageVersion: vorlage.version,
        pdfObjectKey,
        status: WartungsuebergabeStatus.ENTWURF,
        uebergabe: uebergabe as unknown as Prisma.InputJsonValue,
        empfaengerSnapshot: { ...verteiler, erstelltVon: user.name },
      },
      include: UEBERGABE_INCLUDE,
    });
    return alsUebergabeView(row);
  }

  /** Übergabedaten ändern – nur im Entwurf; PDF wird mit derselben Vorlagenversion neu erzeugt. */
  async aktualisiere(
    user: AuthenticatedUser,
    id: string,
    uebergabe: WartungsuebergabeDaten,
  ): Promise<WartungsuebergabeView> {
    const alt = await this.finde(id);
    if (alt.status !== WartungsuebergabeStatus.ENTWURF) {
      throw new ConflictException("Nur Entwürfe können geändert werden.");
    }
    const vorlage = await this.vorlagen.fuerId(alt.vorlageId);
    const snapshot = (alt.empfaengerSnapshot ?? {}) as {
      an?: string[];
      cc?: string[];
      erstelltVon?: string;
    };
    const verteiler = { an: snapshot.an ?? [], cc: snapshot.cc ?? [] };
    const pdf = await this.rendere(vorlage.html, {
      id,
      erstelltVon: snapshot.erstelltVon ?? user.name,
      ereignisId: alt.wartungsereignisId,
      uebergabe,
      verteiler,
      erstelltAm: alt.createdAt,
    });
    const pdfObjectKey = await this.speicherePdf(id, pdf);
    const row = await this.prisma.wartungsuebergabe.update({
      where: { id },
      data: { uebergabe: uebergabe as unknown as Prisma.InputJsonValue, pdfObjectKey },
      include: UEBERGABE_INCLUDE,
    });
    if (alt.pdfObjectKey) await this.storage.removeObject(alt.pdfObjectKey).catch(() => undefined);
    return alsUebergabeView(row);
  }

  async pdfDatei(id: string): Promise<{ stream: NodeJS.ReadableStream; dateiname: string }> {
    const u = await this.finde(id);
    if (!u.pdfObjectKey) throw new NotFoundException("Für diese Übergabe liegt kein PDF vor.");
    return {
      stream: await this.storage.getObjectStream(u.pdfObjectKey),
      dateiname: await this.dateiname(u),
    };
  }

  /**
   * E-Mail-Entwurf (.eml) mit PDF-Anhang und Verteiler (E12). Markiert einen
   * Entwurf als „versendet" (an den Verteiler übergeben) – gesendet wird nichts.
   */
  async mailEntwurf(
    user: AuthenticatedUser,
    id: string,
  ): Promise<{ dateiname: string; inhalt: Buffer }> {
    const u = await this.finde(id);
    if (!u.pdfObjectKey) throw new NotFoundException("Für diese Übergabe liegt kein PDF vor.");
    const ereignis = await this.wartung.ereignis(u.wartungsereignisId);
    const pdf = await this.leseBuffer(u.pdfObjectKey);
    const verteiler = (u.empfaengerSnapshot ?? {}) as { an?: string[]; cc?: string[] };
    const uebergabe = u.uebergabe as unknown as WartungsuebergabeDaten | null;
    const typ = WARTUNGSEREIGNIS_TYP_LABELS[ereignis.typ];
    const betreff = `Übergabe ${typ} ${ereignis.anlageKennung} – ${formatWerkszeit(ereignis.beginn)}`;
    const text = [
      "Hallo zusammen,",
      "",
      `anbei das Übergabeprotokoll für die ${typ} an ${ereignis.anlageKennung} (${ereignis.anlageBezeichnung}).`,
      `Zeitraum laut Wochenplan: ${formatWerkszeit(ereignis.beginn)} bis ${formatWerkszeit(ereignis.ende)}`,
      ...(ereignis.text ? ["", `Geplant: ${ereignis.text}`] : []),
      ...(uebergabe
        ? [
            "",
            `Übergabe: ${formatWerkszeit(uebergabe.zeitpunkt)} – ${uebergabe.uebergebenVon} an ${uebergabe.uebernommenVon}`,
          ]
        : []),
      "",
      "Bitte das Protokoll bei Übergabe und Rückgabe unterschreiben.",
      "",
      "Viele Grüße",
      user.name,
    ].join("\n");
    const dateiname = await this.dateiname(u);
    const inhalt = baueEml({
      an: verteiler.an ?? [],
      cc: verteiler.cc ?? [],
      betreff,
      text,
      anhang: { dateiname, mime: "application/pdf", inhalt: pdf },
    });
    if (u.status === WartungsuebergabeStatus.ENTWURF) {
      await this.prisma.wartungsuebergabe.update({
        where: { id },
        data: { status: WartungsuebergabeStatus.VERSENDET },
      });
    }
    return { dateiname: dateiname.replace(/\.pdf$/, ".eml"), inhalt };
  }

  /** Rückgabe an die Produktion erfassen → abgeschlossen. */
  async rueckgabe(id: string, rueckgabe: WartungsrueckgabeDaten): Promise<WartungsuebergabeView> {
    await this.finde(id);
    const row = await this.prisma.wartungsuebergabe.update({
      where: { id },
      data: {
        rueckgabe: rueckgabe as unknown as Prisma.InputJsonValue,
        status: WartungsuebergabeStatus.ABGESCHLOSSEN,
      },
      include: UEBERGABE_INCLUDE,
    });
    return alsUebergabeView(row);
  }

  /** Unterschriebenen Rückläufer (Scan/Foto) archivieren (E11). Frühere Stände bleiben im Speicher. */
  async signiertHochladen(id: string, file: UploadedFileLike): Promise<WartungsuebergabeView> {
    await this.finde(id);
    const endung = SIGNIERT_TYPEN[file.mimetype];
    if (!endung) {
      throw new UnsupportedMediaTypeException(
        "Bitte PDF oder Foto (JPG, PNG, HEIC, WEBP) hochladen.",
      );
    }
    if (file.size > SIGNIERT_MAX_BYTES)
      throw new BadRequestException("Datei zu groß (max. 50 MB).");
    await this.virusScan.scan(file.originalname, file.buffer);
    const key = `wartungsuebergaben/${id}/signiert-${Date.now()}.${endung}`;
    await this.storage.putObject(key, file.buffer, file.size, file.mimetype);
    const row = await this.prisma.wartungsuebergabe.update({
      where: { id },
      data: { signiertesPdfObjectKey: key },
      include: UEBERGABE_INCLUDE,
    });
    return alsUebergabeView(row);
  }

  async signiertDatei(
    id: string,
  ): Promise<{ stream: NodeJS.ReadableStream; dateiname: string; mime: string }> {
    const u = await this.finde(id);
    if (!u.signiertesPdfObjectKey)
      throw new NotFoundException("Kein unterschriebenes Protokoll vorhanden.");
    const endung = u.signiertesPdfObjectKey.split(".").pop() ?? "pdf";
    return {
      stream: await this.storage.getObjectStream(u.signiertesPdfObjectKey),
      dateiname: (await this.dateiname(u)).replace(/\.pdf$/, `_unterschrieben.${endung}`),
      mime: MIME_NACH_ENDUNG[endung] ?? "application/octet-stream",
    };
  }

  // --- intern -------------------------------------------------------------------

  private async finde(id: string) {
    const u = await this.prisma.wartungsuebergabe.findUnique({ where: { id } });
    if (!u) throw new NotFoundException("Wartungsübergabe nicht gefunden.");
    return u;
  }

  private async rendere(
    html: string,
    k: {
      id: string;
      erstelltVon: string;
      ereignisId: string;
      uebergabe: WartungsuebergabeDaten;
      verteiler: { an: string[]; cc: string[] };
      erstelltAm: Date;
    },
  ): Promise<Buffer> {
    const ereignis = await this.wartung.ereignis(k.ereignisId);
    const werte = baueWerte({
      appName: APP_NAME,
      protokollId: k.id,
      erstelltAm: k.erstelltAm,
      erstelltVon: k.erstelltVon,
      ereignis,
      uebergabe: k.uebergabe,
      verteiler: k.verteiler,
    });
    return this.pdf.renderPdf(fuelleVorlage(html, werte), { isoliert: true });
  }

  /** Vorschau einer Vorlage mit Beispieldaten des nächsten Ereignisses. */
  async vorschau(html: string, user: AuthenticatedUser): Promise<Buffer> {
    const naechste = await this.wartung.ereignisse({ limit: 1 });
    const ereignisId =
      naechste[0]?.id ??
      (
        await this.prisma.wartungsereignis.findFirst({
          orderBy: { beginn: "desc" },
          select: { id: true },
        })
      )?.id;
    if (!ereignisId)
      throw new BadRequestException(
        "Für die Vorschau wird mindestens ein Wartungsereignis benötigt.",
      );
    const ereignis = await this.wartung.ereignis(ereignisId);
    return this.rendere(html, {
      id: randomUUID(),
      erstelltVon: user.name,
      ereignisId,
      uebergabe: {
        zeitpunkt: ereignis.beginn,
        uebergebenVon: "Max Produktion (Beispiel)",
        uebernommenVon: "Erika Instandhaltung (Beispiel)",
        sicherheit: "Hauptschalter aus, abgeschlossen (Beispiel)",
        bemerkung: null,
      },
      verteiler: ereignis.verteiler,
      erstelltAm: new Date(),
    });
  }

  private async speicherePdf(id: string, pdf: Buffer): Promise<string> {
    const key = `wartungsuebergaben/${id}/protokoll-${Date.now()}.pdf`;
    await this.storage.putObject(key, pdf, pdf.length, "application/pdf");
    return key;
  }

  private async leseBuffer(key: string): Promise<Buffer> {
    const stream = await this.storage.getObjectStream(key);
    const teile: Buffer[] = [];
    for await (const teil of stream as AsyncIterable<Buffer | string>) {
      teile.push(typeof teil === "string" ? Buffer.from(teil) : teil);
    }
    return Buffer.concat(teile);
  }

  private async dateiname(u: { wartungsereignisId: string }): Promise<string> {
    const e = await this.prisma.wartungsereignis.findUnique({
      where: { id: u.wartungsereignisId },
      select: { beginn: true, anlage: { select: { kennung: true } } },
    });
    return sichererDateiname(
      `Wartungsuebergabe_${e?.anlage.kennung ?? "Anlage"}_${e ? werksDatum(e.beginn) : "ohne-Datum"}.pdf`,
    );
  }
}
