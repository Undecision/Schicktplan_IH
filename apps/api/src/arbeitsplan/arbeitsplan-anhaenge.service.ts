import { extname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ANHANG_ERLAUBTE_MIME_TYPES,
  ANHANG_MAX_GROESSE_BYTES,
  type ArbeitsplanAnhang,
  type AuthenticatedUser,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { VirusScanService } from "../anhaenge/virus-scan.service";
import type { UploadedFileLike } from "../anhaenge/anhaenge.service";

const ANHANG_INCLUDE = {
  hochgeladenVon: { select: { id: true, name: true } },
} satisfies Prisma.ArbeitsplanAnhangInclude;

type AnhangPayload = Prisma.ArbeitsplanAnhangGetPayload<{ include: typeof ANHANG_INCLUDE }>;

/** Ziel eines Anhangs: genau eine der beiden Kennungen ist gesetzt. */
export type AnhangZiel = { aufgabeId: string } | { rueckmeldungId: string };

/**
 * Dateianhänge im Modul „Arbeitsplan" (U14) für Aufgaben und Rückmeldungen.
 * Nutzt denselben MinIO-Speicher und Virenscan-Hook wie die
 * Schichtbuch-Anhänge, hält die Metadaten aber in einer eigenen Tabelle mit
 * zwei optionalen Ziel-Fremdschlüsseln (DB-CHECK erzwingt genau eines).
 */
@Injectable()
export class ArbeitsplanAnhaengeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly virusScan: VirusScanService,
  ) {}

  async list(ziel: AnhangZiel): Promise<ArbeitsplanAnhang[]> {
    await this.assertZielExistiert(ziel);
    const anhaenge = await this.prisma.arbeitsplanAnhang.findMany({
      where: this.zielWhere(ziel),
      include: ANHANG_INCLUDE,
      orderBy: { createdAt: "asc" },
    });
    return anhaenge.map(toAnhang);
  }

  async upload(
    user: AuthenticatedUser,
    ziel: AnhangZiel,
    file: UploadedFileLike | undefined,
  ): Promise<ArbeitsplanAnhang> {
    await this.assertZielExistiert(ziel);

    if (!file) throw new BadRequestException("Keine Datei übermittelt (Feld 'file').");
    if (!ANHANG_ERLAUBTE_MIME_TYPES.includes(file.mimetype as never)) {
      throw new UnsupportedMediaTypeException(`Dateityp nicht erlaubt: ${file.mimetype}`);
    }
    if (file.size > ANHANG_MAX_GROESSE_BYTES) {
      throw new PayloadTooLargeException(
        `Datei zu groß (max. ${Math.floor(ANHANG_MAX_GROESSE_BYTES / (1024 * 1024))} MB).`,
      );
    }

    await this.virusScan.scan(file.originalname, file.buffer);

    const prefix =
      "aufgabeId" in ziel ? `aufgaben/${ziel.aufgabeId}` : `rueckmeldungen/${ziel.rueckmeldungId}`;
    const objectKey = `arbeitsplan/${prefix}/${randomUUID()}${extname(file.originalname)}`;
    await this.storage.putObject(objectKey, file.buffer, file.size, file.mimetype);

    try {
      const anhang = await this.prisma.arbeitsplanAnhang.create({
        data: {
          dateiname: file.originalname,
          mime: file.mimetype,
          groesse: file.size,
          objectKey,
          aufgabeId: "aufgabeId" in ziel ? ziel.aufgabeId : null,
          rueckmeldungId: "rueckmeldungId" in ziel ? ziel.rueckmeldungId : null,
          hochgeladenVonId: user.id,
        },
        include: ANHANG_INCLUDE,
      });
      return toAnhang(anhang);
    } catch (error) {
      // DB-Persistenz fehlgeschlagen → verwaistes Objekt in MinIO aufräumen.
      await this.storage.removeObject(objectKey).catch(() => undefined);
      throw error;
    }
  }

  async getDownload(
    ziel: AnhangZiel,
    anhangId: string,
  ): Promise<{ anhang: AnhangPayload; stream: NodeJS.ReadableStream }> {
    const anhang = await this.findAnhang(ziel, anhangId);
    const stream = await this.storage.getObjectStream(anhang.objectKey);
    return { anhang, stream };
  }

  async remove(user: AuthenticatedUser, ziel: AnhangZiel, anhangId: string): Promise<void> {
    const anhang = await this.findAnhang(ziel, anhangId);
    // Löschen darf der Hochladende selbst oder wer Aufgaben verwalten darf.
    const darfVerwalten = user.permissions.includes("arbeitsplan:aufgaben:manage" as never);
    if (anhang.hochgeladenVonId !== user.id && !darfVerwalten) {
      throw new ForbiddenException("Nur der Hochladende oder die Planung darf den Anhang löschen.");
    }
    await this.prisma.arbeitsplanAnhang.delete({ where: { id: anhang.id } });
    await this.storage.removeObject(anhang.objectKey).catch(() => undefined);
  }

  private zielWhere(ziel: AnhangZiel): Prisma.ArbeitsplanAnhangWhereInput {
    return "aufgabeId" in ziel
      ? { aufgabeId: ziel.aufgabeId }
      : { rueckmeldungId: ziel.rueckmeldungId };
  }

  private async assertZielExistiert(ziel: AnhangZiel): Promise<void> {
    if ("aufgabeId" in ziel) {
      const aufgabe = await this.prisma.aufgabe.findFirst({
        where: { id: ziel.aufgabeId, deletedAt: null },
        select: { id: true },
      });
      if (!aufgabe) throw new NotFoundException("Aufgabe nicht gefunden.");
    } else {
      const rueckmeldung = await this.prisma.rueckmeldung.findFirst({
        where: { id: ziel.rueckmeldungId },
        select: { id: true },
      });
      if (!rueckmeldung) throw new NotFoundException("Rückmeldung nicht gefunden.");
    }
  }

  private async findAnhang(ziel: AnhangZiel, anhangId: string): Promise<AnhangPayload> {
    const anhang = await this.prisma.arbeitsplanAnhang.findFirst({
      where: { id: anhangId, ...this.zielWhere(ziel) },
      include: ANHANG_INCLUDE,
    });
    if (!anhang) throw new NotFoundException("Anhang nicht gefunden.");
    return anhang;
  }
}

function toAnhang(anhang: AnhangPayload): ArbeitsplanAnhang {
  return {
    id: anhang.id,
    aufgabeId: anhang.aufgabeId,
    rueckmeldungId: anhang.rueckmeldungId,
    dateiname: anhang.dateiname,
    mime: anhang.mime,
    groesse: anhang.groesse,
    hochgeladenVon: { id: anhang.hochgeladenVon.id, name: anhang.hochgeladenVon.name },
    createdAt: anhang.createdAt.toISOString(),
  };
}
