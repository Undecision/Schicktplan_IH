import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type WartungsereignisTyp } from "@prisma/client";
import type {
  WartungsAufgabe,
  WartungsereignisDetail,
  WartungsereignisFilter,
  WartungsereignisListItem,
  WartungsereignisTypCode,
  WochenplanMatrix,
  WplBesetzung,
  WplSchichtCode,
} from "@schichtbuch/shared";
import { istOffenerStatus } from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { werksDatum } from "./wpl-zeit";
import { UEBERGABE_INCLUDE, alsUebergabeView } from "./wartungsuebergabe.mapper";

const TAG_MS = 86_400_000;

/** F/S/N aus dem Namen der Schichtdefinition. */
export function schichtCodeAusName(name: string): WplSchichtCode | null {
  if (/^fr[üu]h/i.test(name)) return "F";
  if (/^sp[äa]t/i.test(name)) return "S";
  if (/^nacht/i.test(name)) return "N";
  return null;
}

/** ISO-Kalenderwoche (Mo–So) zu einem Datum. */
export function kalenderwoche(datum: string) {
  const d = Date.parse(`${datum}T00:00:00Z`);
  const wochentag = (new Date(d).getUTCDay() + 6) % 7; // Mo = 0
  const montag = d - wochentag * TAG_MS;
  const tage = Array.from({ length: 7 }, (_, i) =>
    new Date(montag + i * TAG_MS).toISOString().slice(0, 10),
  );
  const donnerstag = new Date(montag + 3 * TAG_MS);
  const jahr = donnerstag.getUTCFullYear();
  const jan4 = Date.UTC(jahr, 0, 4);
  const ersteWocheMontag = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * TAG_MS;
  const kw = 1 + Math.floor((donnerstag.getTime() - ersteWocheMontag) / (7 * TAG_MS));
  return { von: tage[0]!, bis: tage[6]!, tage, kw, jahr };
}

const SCHICHT_ORDNUNG: Record<WplSchichtCode, number> = { F: 0, S: 1, N: 2 };

const alsBesetzung = (b: {
  datum: Date;
  gruppe: string;
  schicht: { name: string };
}): WplBesetzung => ({
  datum: b.datum.toISOString().slice(0, 10),
  schicht: schichtCodeAusName(b.schicht.name) ?? "F",
  gruppe: b.gruppe,
});

/** Anlagen nach gepflegter Reihenfolge (ohne Angabe ans Ende), dann Kennung. */
export function nachReihenfolge(
  a: { sortierung: number | null; kennung: string },
  b: { sortierung: number | null; kennung: string },
): number {
  const x = a.sortierung ?? Number.MAX_SAFE_INTEGER;
  const y = b.sortierung ?? Number.MAX_SAFE_INTEGER;
  return x - y || a.kennung.localeCompare(b.kennung, "de", { numeric: true });
}

const tagStart = (z: Date) => new Date(`${werksDatum(z)}T00:00:00.000Z`);
const tagEnde = (z: Date) => new Date(`${werksDatum(z)}T23:59:59.999Z`);

type EreignisMitBezug = Prisma.WartungsereignisGetPayload<{
  include: {
    anlage: { select: { kennung: true; bezeichnung: true } };
    wartungsuebergaben: { select: { status: true } };
  };
}>;

const EREIGNIS_INCLUDE = {
  anlage: { select: { kennung: true, bezeichnung: true } },
  wartungsuebergaben: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true } },
} satisfies Prisma.WartungsereignisInclude;

/**
 * Lesesicht auf Wochenplan und Wartungsereignisse (AP-WR-002…004):
 * KW-Matrix aus der aktuellen WPL-Version, nächste Ereignisse mit
 * Aufgabenzählern und Ereignisdetail mit Plätzen, Historie, offenen
 * IH-Aufträgen und Aufgaben im Ereigniszeitraum.
 */
@Injectable()
export class WartungService {
  constructor(private readonly prisma: PrismaService) {}

  async matrix(datum?: string): Promise<WochenplanMatrix> {
    const woche = kalenderwoche(datum ?? werksDatum(new Date()));
    const version = await this.prisma.wplImport.findFirst({
      where: { istAktuell: true },
      select: { id: true, createdAt: true },
    });
    if (!version) {
      return { ...woche, wplImportId: null, importiertAm: null, anlagen: [], besetzung: [] };
    }

    const wochenDatum = {
      gte: new Date(`${woche.von}T00:00:00Z`),
      lte: new Date(`${woche.bis}T00:00:00Z`),
    };
    const [anlagenIds, zellen, besetzung] = await Promise.all([
      this.prisma.wplZelle.groupBy({ by: ["anlageId"], where: { wplImportId: version.id } }),
      this.prisma.wplZelle.findMany({
        where: {
          wplImportId: version.id,
          datum: {
            gte: new Date(`${woche.von}T00:00:00Z`),
            lte: new Date(`${woche.bis}T00:00:00Z`),
          },
        },
        select: {
          anlageId: true,
          datum: true,
          status: true,
          zelltext: true,
          wartungsereignisId: true,
          schicht: { select: { name: true } },
        },
      }),
      this.prisma.wplSchichtbesetzung.findMany({
        where: { wplImportId: version.id, datum: wochenDatum },
        select: { datum: true, gruppe: true, schicht: { select: { name: true } } },
      }),
    ]);
    const anlagen = await this.prisma.anlage.findMany({
      where: { id: { in: anlagenIds.map((a) => a.anlageId) }, aktiv: true, deletedAt: null },
      select: { id: true, kennung: true, bezeichnung: true, sortierung: true },
    });
    anlagen.sort(nachReihenfolge);

    return {
      ...woche,
      wplImportId: version.id,
      importiertAm: version.createdAt.toISOString(),
      besetzung: besetzung.map(alsBesetzung),
      anlagen: anlagen.map(({ sortierung: _s, ...a }) => ({
        ...a,
        zellen: zellen
          .filter((z) => z.anlageId === a.id)
          .map((z) => ({
            datum: z.datum.toISOString().slice(0, 10),
            schicht: schichtCodeAusName(z.schicht.name) ?? "F",
            status: z.status,
            text: z.zelltext,
            ereignisId: z.wartungsereignisId,
          })),
      })),
    };
  }

  async ereignisse(filter: WartungsereignisFilter = {}): Promise<WartungsereignisListItem[]> {
    const ab = filter.ab ? new Date(filter.ab) : new Date();
    const typen = (
      filter.typen?.length ? filter.typen : ["WARTUNG", "REPARATUR"]
    ) as WartungsereignisTyp[];
    const rows = await this.prisma.wartungsereignis.findMany({
      where: {
        ende: { gte: ab },
        ...(filter.bis && { beginn: { lte: new Date(filter.bis) } }),
        ...(filter.anlageId && { anlageId: filter.anlageId }),
        typ: { in: typen },
        ...(filter.mitEntfallenen ? {} : { aktivImPlan: true }),
        anlage: { aktiv: true, deletedAt: null },
      },
      orderBy: { beginn: "asc" },
      take: Math.min(100, Math.max(1, filter.limit ?? 10)),
      include: EREIGNIS_INCLUDE,
    });
    return Promise.all(rows.map((r) => this.listItem(r)));
  }

  async ereignis(id: string): Promise<WartungsereignisDetail> {
    const e = await this.prisma.wartungsereignis.findUnique({
      where: { id },
      include: {
        ...EREIGNIS_INCLUDE,
        anlage: {
          select: {
            kennung: true,
            bezeichnung: true,
            produktionsbereich: true,
            empfaengerAn: true,
            empfaengerCc: true,
          },
        },
      },
    });
    if (!e) throw new NotFoundException("Wartungsereignis nicht gefunden.");

    const platzIds = await this.platzIds(e.anlageId, e.beginn, e.ende);
    const bezug = this.auftragsBezug(e.anlageId, platzIds);
    const [basis, plaetze, vorherige, offene, aufgaben, uebergaben] = await Promise.all([
      this.listItem(e),
      this.prisma.technischerPlatz.findMany({
        where: { id: { in: platzIds } },
        select: { id: true, code: true, bezeichnung: true },
        orderBy: { code: "asc" },
      }),
      this.prisma.wartungsereignis.findMany({
        where: {
          anlageId: e.anlageId,
          beginn: { lt: e.beginn },
          typ: { in: ["WARTUNG", "REPARATUR"] },
          aktivImPlan: true,
        },
        orderBy: { beginn: "desc" },
        take: 5,
        include: EREIGNIS_INCLUDE,
      }),
      this.prisma.ihAuftrag.findMany({
        where: { ...bezug, offen: true },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          technischerPlatz: { select: { code: true } },
          aufgaben: { where: { deletedAt: null }, select: { status: true } },
        },
      }),
      this.aufgabenImZeitraum(bezug, e.beginn, e.ende),
      this.prisma.wartungsuebergabe.findMany({
        where: { wartungsereignisId: e.id },
        orderBy: { createdAt: "desc" },
        include: UEBERGABE_INCLUDE,
      }),
    ]);

    return {
      ...basis,
      anlageProduktionsbereich: e.anlage.produktionsbereich,
      technischePlaetze: plaetze,
      letzteEreignisse: await Promise.all(vorherige.map((v) => this.listItem(v))),
      offeneIhAuftraege: offene.map((a) => ({
        id: a.id,
        sapAuftragsnummer: a.sapAuftragsnummer,
        kurztext: a.kurztext,
        technischerPlatzCode: a.technischerPlatz?.code ?? a.technischerPlatzCodeRoh,
        anzahlOffeneAufgaben: a.aufgaben.filter((x) => istOffenerStatus(x.status)).length,
      })),
      aufgabenImZeitraum: aufgaben,
      uebergaben: uebergaben.map(alsUebergabeView),
      verteiler: { an: e.anlage.empfaengerAn, cc: e.anlage.empfaengerCc },
    };
  }

  private async listItem(e: EreignisMitBezug): Promise<WartungsereignisListItem> {
    const platzIds = await this.platzIds(e.anlageId, e.beginn, e.ende);
    const aufgaben = await this.aufgabenImZeitraum(
      this.auftragsBezug(e.anlageId, platzIds),
      e.beginn,
      e.ende,
    );
    return {
      id: e.id,
      anlageId: e.anlageId,
      anlageKennung: e.anlage.kennung,
      anlageBezeichnung: e.anlage.bezeichnung,
      typ: e.typ as WartungsereignisTypCode,
      beginn: e.beginn.toISOString(),
      ende: e.ende.toISOString(),
      text: e.text,
      aktivImPlan: e.aktivImPlan,
      anzahlAufgaben: aufgaben.length,
      anzahlOffeneAufgaben: aufgaben.filter((a) => istOffenerStatus(a.status)).length,
      uebergabeStatus: e.wartungsuebergaben[0]?.status ?? null,
      besetzung: await this.besetzungFuer(e.id),
    };
  }

  /** Anwesende Schichtgruppen während eines Ereignisses (aktuelle WPL-Version). */
  private async besetzungFuer(ereignisId: string): Promise<WplBesetzung[]> {
    const zellen = await this.prisma.wplZelle.findMany({
      where: { wartungsereignisId: ereignisId, wplImport: { istAktuell: true } },
      select: { wplImportId: true, datum: true, schichtId: true },
    });
    if (zellen.length === 0) return [];
    const rows = await this.prisma.wplSchichtbesetzung.findMany({
      where: {
        wplImportId: zellen[0]!.wplImportId,
        OR: zellen.map((z) => ({ datum: z.datum, schichtId: z.schichtId })),
      },
      select: { datum: true, gruppe: true, schicht: { select: { name: true } } },
    });
    return rows
      .map(alsBesetzung)
      .sort(
        (a, b) =>
          a.datum.localeCompare(b.datum) || SCHICHT_ORDNUNG[a.schicht] - SCHICHT_ORDNUNG[b.schicht],
      );
  }

  /** Der Anlage im Zeitraum zugeordnete technische Plätze (historisch, E3). */
  private async platzIds(anlageId: string, beginn: Date, ende: Date): Promise<string[]> {
    const z = await this.prisma.anlageTechnischerPlatz.findMany({
      where: {
        anlageId,
        AND: [
          { OR: [{ gueltigVon: null }, { gueltigVon: { lte: ende } }] },
          { OR: [{ gueltigBis: null }, { gueltigBis: { gte: beginn } }] },
        ],
      },
      select: { technischerPlatzId: true },
    });
    return z.map((x) => x.technischerPlatzId);
  }

  private auftragsBezug(anlageId: string, platzIds: string[]): Prisma.IhAuftragWhereInput {
    return {
      deletedAt: null,
      OR: [{ anlageId }, ...(platzIds.length ? [{ technischerPlatzId: { in: platzIds } }] : [])],
    };
  }

  private async aufgabenImZeitraum(
    bezug: Prisma.IhAuftragWhereInput,
    beginn: Date,
    ende: Date,
  ): Promise<WartungsAufgabe[]> {
    const rows = await this.prisma.aufgabe.findMany({
      where: {
        deletedAt: null,
        ihAuftrag: bezug,
        aktPlantermin: { gte: tagStart(beginn), lte: tagEnde(ende) },
      },
      orderBy: [{ aktPlantermin: "asc" }, { aufgabenNummer: "asc" }],
      include: {
        ihAuftrag: { select: { sapAuftragsnummer: true } },
        mitarbeiter: {
          where: { gueltigBis: null, rolle: "HAUPTVERANTWORTLICH" },
          select: { user: { select: { name: true } } },
        },
      },
    });
    return rows.map((a) => ({
      id: a.id,
      aufgabenNummer: a.aufgabenNummer,
      kurztext: a.kurztext,
      status: a.status,
      prioritaet: a.prioritaet,
      aktPlantermin: a.aktPlantermin?.toISOString() ?? null,
      ihAuftragId: a.ihAuftragId,
      sapAuftragsnummer: a.ihAuftrag.sapAuftragsnummer,
      hauptverantwortlicher: a.mitarbeiter[0]?.user.name ?? null,
    }));
  }
}
