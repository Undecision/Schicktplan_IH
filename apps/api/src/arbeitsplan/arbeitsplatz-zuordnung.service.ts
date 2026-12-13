import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  type ArbeitsplatzZuordnung,
  type UpdateArbeitsplatzZuordnungRequest,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";

/** Ergebnis einer Arbeitsplatz-Auflösung (längstes passendes Präfix). */
export interface ZuordnungTreffer {
  fachbereichId: string | null;
  gewerkId: string | null;
}

/**
 * Zuordnung SAP-„verantwortlicher Arbeitsplatz" → Fachbereich/Gewerk (E20/U09).
 * Pflegt die Zuordnungstabelle und löst beim Import den passenden Fachbereich
 * bzw. das Gewerk über das längste passende Präfix auf.
 */
@Injectable()
export class ArbeitsplatzZuordnungService {
  constructor(private readonly prisma: PrismaService) {}

  async liste(): Promise<ArbeitsplatzZuordnung[]> {
    const rows = await this.prisma.sapArbeitsplatzZuordnung.findMany({
      orderBy: { arbeitsplatz: "asc" },
      include: {
        fachbereich: { select: { name: true } },
        gewerk: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      arbeitsplatz: r.arbeitsplatz,
      fachbereichId: r.fachbereichId,
      fachbereichName: r.fachbereich?.name ?? null,
      gewerkId: r.gewerkId,
      gewerkName: r.gewerk?.name ?? null,
      aktiv: r.aktiv,
    }));
  }

  /** Legt eine neue Zuordnungszeile an (z. B. manuell gepflegte Codes). */
  async erstelle(arbeitsplatz: string): Promise<ArbeitsplatzZuordnung> {
    const row = await this.prisma.sapArbeitsplatzZuordnung.create({
      data: { arbeitsplatz: arbeitsplatz.trim() },
    });
    return (await this.liste()).find((z) => z.id === row.id)!;
  }

  async aktualisiere(
    id: string,
    dto: UpdateArbeitsplatzZuordnungRequest,
  ): Promise<ArbeitsplatzZuordnung> {
    const data: Prisma.SapArbeitsplatzZuordnungUpdateInput = {};
    if (dto.fachbereichId !== undefined) {
      data.fachbereich = dto.fachbereichId
        ? { connect: { id: dto.fachbereichId } }
        : { disconnect: true };
    }
    if (dto.gewerkId !== undefined) {
      data.gewerk = dto.gewerkId ? { connect: { id: dto.gewerkId } } : { disconnect: true };
    }
    if (dto.aktiv !== undefined) data.aktiv = dto.aktiv;

    await this.prisma.sapArbeitsplatzZuordnung.update({ where: { id }, data });
    return (await this.liste()).find((z) => z.id === id)!;
  }

  /**
   * Stellt sicher, dass für jeden vorkommenden Arbeitsplatz-Code ein (ggf. noch
   * leerer) Zuordnungs-Datensatz existiert – als Präfix der ersten beiden
   * Segmente (z. B. „TS-EL-BG" → „TS-EL"). So füllt sich die Pflegetabelle beim
   * Import automatisch mit den real genutzten Arbeitsplätzen.
   */
  async sichereCodesAb(codes: string[]): Promise<void> {
    const praefixe = [...new Set(codes.map(praefix).filter((p): p is string => !!p))];
    if (praefixe.length === 0) return;
    await this.prisma.sapArbeitsplatzZuordnung.createMany({
      data: praefixe.map((arbeitsplatz) => ({ arbeitsplatz })),
      skipDuplicates: true,
    });
  }

  /** Lädt alle aktiven Zuordnungen als Auflöser (längstes Präfix gewinnt). */
  async ladeAufloeser(): Promise<(code: string | null) => ZuordnungTreffer> {
    const rows = await this.prisma.sapArbeitsplatzZuordnung.findMany({
      where: { aktiv: true },
      select: { arbeitsplatz: true, fachbereichId: true, gewerkId: true },
    });
    // Längste Arbeitsplatz-Codes zuerst → spezifischste Zuordnung gewinnt.
    const sortiert = [...rows].sort((a, b) => b.arbeitsplatz.length - a.arbeitsplatz.length);
    return (code: string | null) => {
      if (!code) return { fachbereichId: null, gewerkId: null };
      const treffer = sortiert.find(
        (r) => code === r.arbeitsplatz || code.startsWith(`${r.arbeitsplatz}-`),
      );
      return {
        fachbereichId: treffer?.fachbereichId ?? null,
        gewerkId: treffer?.gewerkId ?? null,
      };
    };
  }
}

/** Erste zwei Segmente eines Arbeitsplatz-Codes (z. B. „TS-EL-BG" → „TS-EL"). */
function praefix(code: string): string | null {
  const teile = code.split("-");
  if (teile.length < 2) return code || null;
  return `${teile[0]}-${teile[1]}`;
}
