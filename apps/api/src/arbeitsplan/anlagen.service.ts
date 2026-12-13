import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type {
  AnlageListItem,
  CreateAnlageRequest,
  UpdateAnlageRequest,
  WartungsereignisTypCode,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { nachReihenfolge } from "./wartung.service";

const ANLAGE_INCLUDE = {
  protokollVorlage: { select: { name: true } },
  technischePlaetze: {
    where: { gueltigBis: null },
    include: { technischerPlatz: { select: { id: true, code: true, bezeichnung: true } } },
  },
  wartungsereignisse: {
    where: { aktivImPlan: true, typ: { in: ["WARTUNG", "REPARATUR"] } },
    orderBy: { beginn: "asc" },
    take: 1,
    select: { id: true, typ: true, beginn: true },
  },
} satisfies Prisma.AnlageInclude;

type AnlageMitBezug = Prisma.AnlageGetPayload<{ include: typeof ANLAGE_INCLUDE }>;

/** E-Mail-Listen normalisieren: trimmen, klein, doppelte entfernen. */
const emails = (liste?: string[]) =>
  liste === undefined
    ? undefined
    : [...new Set(liste.map((e) => e.trim().toLowerCase()).filter(Boolean))];

/**
 * Anlagen mit Verteiler und Platzzuordnung (E3, AP-AD-003). Die Zuordnung zu
 * technischen Plätzen ist historisiert: Änderungen setzen gueltigBis/-Von,
 * damit vergangene Wartungen ihre damaligen Plätze behalten (AT-39).
 */
@Injectable()
export class AnlagenService {
  constructor(private readonly prisma: PrismaService) {}

  async liste(): Promise<AnlageListItem[]> {
    const rows = await this.prisma.anlage.findMany({
      where: { deletedAt: null },
      include: this.mitNaechstem(),
    });
    rows.sort(nachReihenfolge);
    return rows.map((r) => this.alsListItem(r));
  }

  async erstelle(dto: CreateAnlageRequest): Promise<AnlageListItem> {
    try {
      const a = await this.prisma.anlage.create({
        data: {
          kennung: dto.kennung.trim(),
          bezeichnung: dto.bezeichnung.trim(),
          produktionsbereich: dto.produktionsbereich?.trim() || null,
          wplBezeichnung: dto.wplBezeichnung?.trim() || null,
          empfaengerAn: emails(dto.empfaengerAn) ?? [],
          empfaengerCc: emails(dto.empfaengerCc) ?? [],
        },
        include: this.mitNaechstem(),
      });
      return this.alsListItem(a);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException(
          `Eine Anlage mit der Kennung „${dto.kennung}" existiert bereits.`,
        );
      }
      throw e;
    }
  }

  async aktualisiere(id: string, dto: UpdateAnlageRequest): Promise<AnlageListItem> {
    await this.pruefeVorhanden(id);
    const a = await this.prisma.anlage.update({
      where: { id },
      data: {
        ...(dto.bezeichnung !== undefined && { bezeichnung: dto.bezeichnung.trim() }),
        ...(dto.sortierung !== undefined && { sortierung: dto.sortierung }),
        ...(dto.produktionsbereich !== undefined && {
          produktionsbereich: dto.produktionsbereich?.trim() || null,
        }),
        ...(dto.wplBezeichnung !== undefined && {
          wplBezeichnung: dto.wplBezeichnung?.trim() || null,
        }),
        ...(dto.empfaengerAn !== undefined && { empfaengerAn: emails(dto.empfaengerAn) }),
        ...(dto.empfaengerCc !== undefined && { empfaengerCc: emails(dto.empfaengerCc) }),
        ...(dto.aktiv !== undefined && { aktiv: dto.aktiv }),
        ...(dto.protokollVorlageId !== undefined && { protokollVorlageId: dto.protokollVorlageId }),
      },
      include: this.mitNaechstem(),
    });
    return this.alsListItem(a);
  }

  /**
   * Setzt die aktuell gültigen Plätze. Entfernte werden mit gueltigBis=jetzt
   * beendet, neue ab jetzt gültig. Die allererste Zuordnung einer Anlage gilt
   * rückwirkend (gueltigVon leer), damit die Historie nach der Ersteinrichtung
   * vollständig ist.
   */
  async setzePlaetze(id: string, technischerPlatzIds: string[]): Promise<AnlageListItem> {
    await this.pruefeVorhanden(id);
    const ziel = [...new Set(technischerPlatzIds)];
    const gefunden = await this.prisma.technischerPlatz.count({ where: { id: { in: ziel } } });
    if (gefunden !== ziel.length) throw new NotFoundException("Unbekannter technischer Platz.");

    const jetzt = new Date();
    await this.prisma.$transaction(async (tx) => {
      const bisher = await tx.anlageTechnischerPlatz.findMany({ where: { anlageId: id } });
      const aktuell = bisher.filter((z) => z.gueltigBis === null);
      const ersteZuordnung = bisher.length === 0;

      const entfernt = aktuell.filter((z) => !ziel.includes(z.technischerPlatzId));
      if (entfernt.length) {
        await tx.anlageTechnischerPlatz.updateMany({
          where: { id: { in: entfernt.map((z) => z.id) } },
          data: { gueltigBis: jetzt },
        });
      }
      const neu = ziel.filter((p) => !aktuell.some((z) => z.technischerPlatzId === p));
      if (neu.length) {
        await tx.anlageTechnischerPlatz.createMany({
          data: neu.map((technischerPlatzId) => ({
            anlageId: id,
            technischerPlatzId,
            gueltigVon: ersteZuordnung ? null : jetzt,
          })),
        });
      }
    });
    const a = await this.prisma.anlage.findUniqueOrThrow({
      where: { id },
      include: this.mitNaechstem(),
    });
    return this.alsListItem(a);
  }

  private async pruefeVorhanden(id: string) {
    const a = await this.prisma.anlage.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!a) throw new NotFoundException("Anlage nicht gefunden.");
  }

  /** Include mit „nächstes Ereignis ab jetzt". */
  private mitNaechstem(): typeof ANLAGE_INCLUDE {
    return {
      ...ANLAGE_INCLUDE,
      wartungsereignisse: {
        ...ANLAGE_INCLUDE.wartungsereignisse,
        where: { ...ANLAGE_INCLUDE.wartungsereignisse.where, ende: { gte: new Date() } },
      },
    } as typeof ANLAGE_INCLUDE;
  }

  private alsListItem(a: AnlageMitBezug): AnlageListItem {
    const naechstes = a.wartungsereignisse[0];
    return {
      id: a.id,
      kennung: a.kennung,
      bezeichnung: a.bezeichnung,
      produktionsbereich: a.produktionsbereich,
      wplBezeichnung: a.wplBezeichnung,
      sortierung: a.sortierung,
      empfaengerAn: a.empfaengerAn,
      empfaengerCc: a.empfaengerCc,
      aktiv: a.aktiv,
      protokollVorlageId: a.protokollVorlageId,
      protokollVorlageName: a.protokollVorlage?.name ?? null,
      technischePlaetze: a.technischePlaetze
        .map((z) => z.technischerPlatz)
        .sort((x, y) => x.code.localeCompare(y.code, "de", { numeric: true })),
      naechstesEreignis: naechstes
        ? {
            id: naechstes.id,
            typ: naechstes.typ as WartungsereignisTypCode,
            beginn: naechstes.beginn.toISOString(),
          }
        : null,
    };
  }
}
