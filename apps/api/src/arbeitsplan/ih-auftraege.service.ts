import { Injectable, NotFoundException } from "@nestjs/common";
import { AufgabeStatus as PrismaAufgabeStatus, LangtextQuelle, Prisma } from "@prisma/client";
import type {
  AuthenticatedUser,
  CreateIhAuftragRequest,
  IhAuftragFilter,
  IhAuftragListItem,
  Paginated,
} from "@schichtbuch/shared";
import { istOffenerStatus } from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { EasyFlowAnreicherungService } from "./easyflow-anreicherung.service";

/** Offene (noch zu bearbeitende) Aufgabenstatus als Prisma-Enum für DB-Filter (E14). */
const OFFENE_STATUS: PrismaAufgabeStatus[] = [
  PrismaAufgabeStatus.GEPLANT,
  PrismaAufgabeStatus.GESCHOBEN,
  PrismaAufgabeStatus.AN_FOLGESCHICHT,
  PrismaAufgabeStatus.NICHT_ERLEDIGT,
  PrismaAufgabeStatus.NICHT_MOEGLICH,
];

/**
 * SAP-IH-Aufträge (Modul „Arbeitsplan", Kernobjekt 1). In Phase 1 wird das
 * Anlegen/Upsert und die SAP-Abschluss-Markierung bereitgestellt; der
 * dateibasierte Import (E7) folgt in Phase 3.
 */
@Injectable()
export class IhAuftraegeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly anreicherung: EasyFlowAnreicherungService,
  ) {}

  /**
   * Gefilterte, paginierte Auftragsübersicht (Planung). Pro Auftrag werden die
   * Aufgabenzahlen (gesamt/offen) sowie der E14-Konflikt mitgeliefert.
   */
  /** Übersetzt den Spalten-Sortierwunsch in ein Prisma-orderBy. */
  private baueOrderBy(filter: IhAuftragFilter): Prisma.IhAuftragOrderByWithRelationInput {
    const dir: Prisma.SortOrder = filter.sortDir === "asc" ? "asc" : "desc";
    switch (filter.sortBy) {
      case "sapAuftragsnummer":
        return { sapAuftragsnummer: dir };
      case "technischerPlatz":
        return { technischerPlatzCodeRoh: dir };
      case "fachbereich":
        return { fachbereich: { name: dir } };
      case "gewerk":
        return { gewerk: { name: dir } };
      case "anzahlAufgaben":
        return { aufgaben: { _count: dir } };
      case "angelegt":
        return { sapErstellungsdatum: dir };
      default:
        return { createdAt: "desc" };
    }
  }

  async list(
    filter: IhAuftragFilter = {},
    user?: AuthenticatedUser,
  ): Promise<Paginated<IhAuftragListItem>> {
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 25));

    const where: Prisma.IhAuftragWhereInput = { deletedAt: null };
    const und: Prisma.IhAuftragWhereInput[] = [];

    // Gewerke-Sichtbarkeit (wie Reporting/Übergaben): eingeschränkte Nutzer sehen
    // ihre Gewerke PLUS noch nicht zugeordnete Aufträge (gewerkId leer).
    // Nutzer mit Permission „arbeitsplan:planung:alle-gewerke" können die
    // Einschränkung per Umschalter (alleGewerke) aufheben – server-seitig geprüft.
    const darfAlleGewerke = user?.permissions.includes("arbeitsplan:planung:alle-gewerke") ?? false;
    const alleGewerkeAnzeigen = !!filter.alleGewerke && darfAlleGewerke;
    if (user && user.gewerkeSichtbarkeit.length > 0 && !alleGewerkeAnzeigen) {
      und.push({
        OR: [{ gewerk: { name: { in: user.gewerkeSichtbarkeit } } }, { gewerkId: null }],
      });
    }

    if (filter.q?.trim()) {
      const q = filter.q.trim();
      und.push({
        OR: [
          { sapAuftragsnummer: { contains: q, mode: "insensitive" } },
          { kurztext: { contains: q, mode: "insensitive" } },
          { easyFlowTag: { contains: q, mode: "insensitive" } },
          { technischerPlatzCodeRoh: { contains: q, mode: "insensitive" } },
          { produktionsbereich: { contains: q, mode: "insensitive" } },
          { technischerPlatz: { code: { contains: q, mode: "insensitive" } } },
          { technischerPlatz: { bezeichnung: { contains: q, mode: "insensitive" } } },
        ],
      });
    }

    // Excel-Spaltenfilter (Teilstrings).
    if (filter.sapAuftragsnummer?.trim())
      where.sapAuftragsnummer = { contains: filter.sapAuftragsnummer.trim(), mode: "insensitive" };
    if (filter.kurztext?.trim()) {
      const k = filter.kurztext.trim();
      und.push({
        OR: [
          { kurztext: { contains: k, mode: "insensitive" } },
          { easyFlowTag: { contains: k, mode: "insensitive" } },
        ],
      });
    }
    if (filter.technischerPlatz?.trim()) {
      const t = filter.technischerPlatz.trim();
      und.push({
        OR: [
          { technischerPlatzCodeRoh: { contains: t, mode: "insensitive" } },
          { technischerPlatz: { code: { contains: t, mode: "insensitive" } } },
          { technischerPlatz: { bezeichnung: { contains: t, mode: "insensitive" } } },
          { produktionsbereich: { contains: t, mode: "insensitive" } },
        ],
      });
    }

    // Mehrfachauswahl Fachbereich / Gewerk (jeweils optional inkl. „ohne").
    const fbOder: Prisma.IhAuftragWhereInput[] = [];
    if (filter.fachbereichIds?.length)
      fbOder.push({ fachbereichId: { in: filter.fachbereichIds } });
    if (filter.ohneFachbereich) fbOder.push({ fachbereichId: null });
    if (fbOder.length) und.push({ OR: fbOder });

    const gwOder: Prisma.IhAuftragWhereInput[] = [];
    if (filter.gewerkIds?.length) gwOder.push({ gewerkId: { in: filter.gewerkIds } });
    if (filter.ohneGewerk) gwOder.push({ gewerkId: null });
    if (gwOder.length) und.push({ OR: gwOder });

    if (filter.fachbereichId) where.fachbereichId = filter.fachbereichId;

    // SAP-Status: Spaltenfilter + Toggle (offen) + explizit.
    if (filter.sapStatus) where.sapAbgeschlossen = filter.sapStatus === "abgeschlossen";
    if (typeof filter.offen === "boolean") where.offen = filter.offen;
    if (typeof filter.sapAbgeschlossen === "boolean")
      where.sapAbgeschlossen = filter.sapAbgeschlossen;

    // Konfliktvorfilter (E14): abgeschlossen + mind. eine offene Aufgabe.
    if (filter.nurKonflikt) {
      where.sapAbgeschlossen = true;
      where.aufgaben = { some: { deletedAt: null, status: { in: OFFENE_STATUS } } };
    }

    if (und.length) where.AND = und;

    const [rows, total] = await Promise.all([
      this.prisma.ihAuftrag.findMany({
        where,
        orderBy: this.baueOrderBy(filter),
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          fachbereich: { select: { name: true } },
          gewerk: { select: { name: true } },
          technischerPlatz: { select: { code: true, bezeichnung: true } },
          aufgaben: { where: { deletedAt: null }, select: { status: true } },
        },
      }),
      this.prisma.ihAuftrag.count({ where }),
    ]);

    const items: IhAuftragListItem[] = rows.map((r) => {
      const offene = r.aufgaben.filter((a) => istOffenerStatus(a.status)).length;
      return {
        id: r.id,
        sapAuftragsnummer: r.sapAuftragsnummer,
        easyFlowTag: r.easyFlowTag,
        kurztext: r.kurztext,
        sapStatus: r.sapStatus,
        sapAbgeschlossen: r.sapAbgeschlossen,
        offen: r.offen,
        produktionsbereich: r.produktionsbereich,
        technischerPlatzCode: r.technischerPlatz?.code ?? r.technischerPlatzCodeRoh,
        technischerPlatzBezeichnung: r.technischerPlatz?.bezeichnung ?? r.produktionsbereich,
        fachbereichName: r.fachbereich?.name ?? null,
        gewerkName: r.gewerk?.name ?? null,
        anzahlAufgaben: r.aufgaben.length,
        anzahlOffeneAufgaben: offene,
        hatKonflikt: r.sapAbgeschlossen && offene > 0,
        sapErstellungsdatum: r.sapErstellungsdatum?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      };
    });
    return { items, total, page, pageSize };
  }

  async findOne(id: string) {
    const auftrag = await this.prisma.ihAuftrag.findFirst({
      where: { id, deletedAt: null },
      include: {
        aufgaben: {
          where: { deletedAt: null },
          orderBy: { createdAt: "desc" },
          include: {
            mitarbeiter: { include: { user: { select: { id: true, name: true } } } },
            zeitbuchungen: { where: { gueltig: true }, select: { dauerMinuten5: true } },
          },
        },
        technischerPlatz: true,
        fachbereich: true,
        gewerk: true,
      },
    });
    if (!auftrag) throw new NotFoundException("IH-Auftrag nicht gefunden.");

    // EasyFlow-Lazy-Abruf: beim ersten Öffnen eines TAG-Auftrags, der noch nie
    // abgefragt wurde, Diagnosedaten best-effort nachladen (U-EF). SAP-Felder
    // bleiben unberührt; ein Fehler/Timeout stört die Detailanzeige nicht.
    let efFelder = {
      efStoerung: auftrag.efStoerung,
      efUrsache: auftrag.efUrsache,
      efKorrektur: auftrag.efKorrektur,
      efSynchronisiertAm: auftrag.efSynchronisiertAm,
    };
    if (auftrag.easyFlowTag && !auftrag.efSynchronisiertAm) {
      const neu = await this.anreicherung.reichereAuftragAn(id);
      if (neu) efFelder = neu;
    }

    // Konflikt (E14): SAP-Auftrag ist abgeschlossen, hat aber noch offene Aufgaben.
    const hatOffeneAufgaben = auftrag.aufgaben.some((a) => istOffenerStatus(a.status));
    const gebuchteMinuten = auftrag.aufgaben.reduce(
      (summe, a) => summe + a.zeitbuchungen.reduce((s, z) => s + z.dauerMinuten5, 0),
      0,
    );
    return {
      ...auftrag,
      ...efFelder,
      hatKonflikt: auftrag.sapAbgeschlossen && hatOffeneAufgaben,
      gebuchteMinuten,
    };
  }

  /** Manueller EasyFlow-Abgleich (U-EF): erzwingt einen erneuten Abruf. */
  async aktualisiereEasyFlow(id: string) {
    await this.anreicherung.reichereAuftragAn(id, { erzwingen: true });
    return this.findOne(id);
  }

  create(dto: CreateIhAuftragRequest) {
    return this.prisma.ihAuftrag.create({
      data: {
        sapAuftragsnummer: dto.sapAuftragsnummer,
        easyFlowTag: dto.easyFlowTag ?? null,
        kurztext: dto.kurztext,
        langtextLokal: dto.kurztext,
        langtextQuelle: LangtextQuelle.SAP_KURZTEXT,
        sapStatus: dto.sapStatus ?? null,
        technischerPlatzId: dto.technischerPlatzId ?? null,
        fachbereichId: dto.fachbereichId ?? null,
        produktionsbereich: dto.produktionsbereich ?? null,
      },
    });
  }

  /**
   * Upsert über die SAP-Auftragsnummer (Import-Grundregel E7): vorhandene
   * SAP-Felder aktualisieren, lokalen Langtext NIE überschreiben.
   */
  upsert(dto: CreateIhAuftragRequest) {
    return this.prisma.ihAuftrag.upsert({
      where: { sapAuftragsnummer: dto.sapAuftragsnummer },
      create: {
        sapAuftragsnummer: dto.sapAuftragsnummer,
        easyFlowTag: dto.easyFlowTag ?? null,
        kurztext: dto.kurztext,
        langtextLokal: dto.kurztext,
        langtextQuelle: LangtextQuelle.SAP_KURZTEXT,
        sapStatus: dto.sapStatus ?? null,
        technischerPlatzId: dto.technischerPlatzId ?? null,
        fachbereichId: dto.fachbereichId ?? null,
        produktionsbereich: dto.produktionsbereich ?? null,
      },
      // langtextLokal/langtextQuelle bewusst NICHT im Update (AP-IH-002).
      update: {
        easyFlowTag: dto.easyFlowTag ?? null,
        kurztext: dto.kurztext,
        sapStatus: dto.sapStatus ?? null,
        technischerPlatzId: dto.technischerPlatzId ?? null,
        fachbereichId: dto.fachbereichId ?? null,
        produktionsbereich: dto.produktionsbereich ?? null,
      },
    });
  }

  /**
   * Markiert einen SAP-Auftrag als abgeschlossen (E14). Ändert KEINE Aufgaben,
   * Rückmeldungen oder Zeiten; offene Aufgaben werden lediglich als Konflikt
   * erkennbar (siehe findOne) und bleiben bearbeitbar.
   */
  async markiereSapAbgeschlossen(id: string) {
    await this.findOne(id);
    return this.prisma.ihAuftrag.update({
      where: { id },
      data: { sapAbgeschlossen: true, offen: false },
    });
  }
}
