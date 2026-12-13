import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { VorlageTyp } from "@prisma/client";
import type { CreateVorlageRequest, VorlageListItem } from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import {
  SYSTEM_VORLAGE_HTML,
  bereinigeVorlage,
  findePlatzhalter,
} from "./wartungsuebergabe.vorlage";

const MAX_VORLAGE_BYTES = 512 * 1024;

export interface AufgeloesteVorlage {
  id: string | null;
  name: string;
  version: number | null;
  html: string;
}

/**
 * Übergabe-Vorlagen (AP-AD-004): HTML mit {{Platzhaltern}}, versioniert und nie
 * überschrieben – jede Änderung ist eine neue Version. Auflösung je Anlage:
 * Anlagenvorlage → Standardvorlage → eingebaute Systemvorlage.
 */
@Injectable()
export class VorlagenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async liste(): Promise<VorlageListItem[]> {
    const rows = await this.prisma.vorlage.findMany({
      where: { typ: VorlageTyp.WARTUNGSUEBERGABE },
      orderBy: [{ name: "asc" }, { version: "desc" }],
      include: { anlage: { select: { kennung: true } } },
    });
    return rows.map((v) => ({
      id: v.id,
      name: v.name,
      version: v.version,
      istStandard: v.istStandard,
      anlageId: v.anlageId,
      anlageKennung: v.anlage?.kennung ?? null,
      erstelltAm: v.createdAt.toISOString(),
      platzhalter: (v.platzhalter as string[] | null) ?? [],
    }));
  }

  systemHtml(): string {
    return SYSTEM_VORLAGE_HTML;
  }

  async html(id: string): Promise<string> {
    const v = await this.prisma.vorlage.findUnique({ where: { id }, select: { objectKey: true } });
    if (!v) throw new NotFoundException("Vorlage nicht gefunden.");
    return this.lese(v.objectKey);
  }

  /** Neue Version anlegen (gleicher Name → Version + 1). */
  async erstelle(dto: CreateVorlageRequest): Promise<VorlageListItem> {
    const name = dto.name.trim();
    const html = bereinigeVorlage(dto.html);
    if (Buffer.byteLength(html, "utf8") > MAX_VORLAGE_BYTES) {
      throw new BadRequestException("Vorlage zu groß (max. 512 KB).");
    }
    if (!/\{\{\s*anlage\.kennung\s*\}\}/i.test(html)) {
      throw new BadRequestException("Die Vorlage muss mindestens {{anlage.kennung}} enthalten.");
    }
    const letzte = await this.prisma.vorlage.aggregate({
      where: { typ: VorlageTyp.WARTUNGSUEBERGABE, name },
      _max: { version: true },
    });
    const id = randomUUID();
    const objectKey = `vorlagen/${id}.html`;
    const inhalt = Buffer.from(html, "utf8");
    await this.storage.putObject(objectKey, inhalt, inhalt.length, "text/html; charset=utf-8");
    await this.prisma.vorlage.create({
      data: {
        id,
        name,
        typ: VorlageTyp.WARTUNGSUEBERGABE,
        version: (letzte._max.version ?? 0) + 1,
        objectKey,
        platzhalter: findePlatzhalter(html),
      },
    });
    if (dto.istStandard) await this.setzeStandard(id);
    return (await this.liste()).find((v) => v.id === id)!;
  }

  async setzeStandard(id: string): Promise<VorlageListItem[]> {
    const v = await this.prisma.vorlage.findUnique({ where: { id }, select: { id: true } });
    if (!v) throw new NotFoundException("Vorlage nicht gefunden.");
    await this.prisma.$transaction([
      this.prisma.vorlage.updateMany({
        where: { typ: VorlageTyp.WARTUNGSUEBERGABE, istStandard: true },
        data: { istStandard: false },
      }),
      this.prisma.vorlage.update({ where: { id }, data: { istStandard: true } }),
    ]);
    return this.liste();
  }

  /** Vorlage für eine Anlage: Anlagenvorlage → Standard → System. */
  async fuerAnlage(anlageId: string): Promise<AufgeloesteVorlage> {
    const anlage = await this.prisma.anlage.findUnique({
      where: { id: anlageId },
      select: { protokollVorlage: true },
    });
    const v =
      anlage?.protokollVorlage ??
      (await this.prisma.vorlage.findFirst({
        where: { typ: VorlageTyp.WARTUNGSUEBERGABE, istStandard: true },
      }));
    if (!v) return this.system();
    return { id: v.id, name: v.name, version: v.version, html: await this.lese(v.objectKey) };
  }

  /** Exakt die Vorlage einer bestehenden Übergabe (Altprotokolle bleiben stabil). */
  async fuerId(vorlageId: string | null): Promise<AufgeloesteVorlage> {
    if (!vorlageId) return this.system();
    const v = await this.prisma.vorlage.findUnique({ where: { id: vorlageId } });
    if (!v) return this.system();
    return { id: v.id, name: v.name, version: v.version, html: await this.lese(v.objectKey) };
  }

  private system(): AufgeloesteVorlage {
    return { id: null, name: "Systemvorlage", version: null, html: SYSTEM_VORLAGE_HTML };
  }

  private async lese(objectKey: string): Promise<string> {
    const stream = await this.storage.getObjectStream(objectKey);
    const teile: Buffer[] = [];
    for await (const teil of stream as AsyncIterable<Buffer | string>) {
      teile.push(typeof teil === "string" ? Buffer.from(teil) : teil);
    }
    return Buffer.concat(teile).toString("utf8");
  }
}
