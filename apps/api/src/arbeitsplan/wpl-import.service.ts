import { ConflictException, Injectable, Logger } from "@nestjs/common";
import {
  ImportArt,
  ImportAusloeser,
  ImportErgebnis,
  Prisma,
  type WartungsereignisTyp,
  type WplStatus,
} from "@prisma/client";
import type {
  AuthenticatedUser,
  WplImportErgebnis,
  WplImportMeldung,
  WplSchichtCode,
  WplVersion,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { leseWplArbeitsblatt } from "./wpl-import.reader";
import { bildeEreignisse, parseWpl, type WplZelleRoh } from "./wpl-import.parser";
import { werkszeitZuUtc } from "./wpl-zeit";

type Schicht = { id: string; startzeit: string; endzeit: string };

const SCHICHT_NAMEN: Record<WplSchichtCode, RegExp> = {
  F: /^fr[üu]h/i,
  S: /^sp[äa]t/i,
  N: /^nacht/i,
};

/**
 * Wochenplan-Import (E8/E18, U02, AP-WR-001): liest den Fertigungsplan ohne
 * Vorbearbeitung, legt je Lauf eine neue Version (wpl_importe + wpl_zellen) an,
 * ergänzt fehlende Anlagen und gleicht die daraus abgeleiteten Ereignisse
 * (W/R/S, E16) mit dem Bestand ab. Ereignisse werden nie gelöscht – was im
 * neuen Plan fehlt, wird als „entfallen" markiert (Übergaben bleiben erhalten).
 * Aufgaben werden nicht verschoben (AT-45).
 */
@Injectable()
export class WplImportService {
  private readonly logger = new Logger(WplImportService.name);
  private laeuft = false;

  constructor(private readonly prisma: PrismaService) {}

  async importiere(
    user: AuthenticatedUser,
    buffer: Buffer,
    dateiname: string | null,
  ): Promise<WplImportErgebnis> {
    if (this.laeuft) {
      throw new ConflictException("Es läuft bereits ein Wochenplan-Import. Bitte kurz warten.");
    }
    this.laeuft = true;
    try {
      return await this.ausfuehren(user, buffer, dateiname);
    } finally {
      this.laeuft = false;
    }
  }

  private async ausfuehren(
    user: AuthenticatedUser,
    buffer: Buffer,
    dateiname: string | null,
  ): Promise<WplImportErgebnis> {
    const gestartetAm = new Date();
    const basis = {
      dateiname,
      gestartetAm: gestartetAm.toISOString(),
      zeitraumVon: null,
      zeitraumBis: null,
      anzahlSchichten: 0,
      anzahlZellen: 0,
      anlagen: [] as string[],
      anlagenNeu: [] as string[],
      ereignisseNeu: 0,
      ereignisseAktualisiert: 0,
      ereignisseEntfallen: 0,
      entfalleneMitUebergabe: 0,
    };

    // 1) Datei lesen + parsen
    let zeilen;
    try {
      ({ zeilen } = await leseWplArbeitsblatt(buffer));
    } catch (e) {
      this.logger.warn(`WPL-Datei nicht lesbar: ${(e as Error).message}`);
      return this.fehlschlag(user, basis, [
        { meldung: "Die Datei konnte nicht gelesen werden (erwartet .xlsx oder .xlsm)." },
      ]);
    }
    const plan = parseWpl(zeilen);
    if (plan.fehler.length || plan.zellen.length === 0) {
      return this.fehlschlag(
        user,
        basis,
        plan.fehler.length ? plan.fehler : [{ meldung: "Keine Planzellen gefunden." }],
      );
    }

    // 2) Schichten F/S/N zuordnen
    const schichtDefs = await this.prisma.schichtDefinition.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, startzeit: true, endzeit: true },
    });
    const schichten = {} as Record<WplSchichtCode, Schicht>;
    for (const code of ["F", "S", "N"] as WplSchichtCode[]) {
      const def = schichtDefs.find((s) => SCHICHT_NAMEN[code].test(s.name));
      if (!def) {
        return this.fehlschlag(user, basis, [
          {
            meldung: `Keine Schichtdefinition für „${code}" gefunden (erwartet Früh-, Spät-, Nachtschicht).`,
          },
        ]);
      }
      schichten[code] = def;
    }

    const warnungen: WplImportMeldung[] = [...plan.warnungen];
    const zeitraum = {
      von: werkszeitZuUtc(plan.zeitraumVon!, schichten.F.startzeit),
      bis: werkszeitZuUtc(plan.zeitraumBis!, "23:59", 1),
    };

    const ergebnis = await this.prisma.$transaction(
      async (tx) => {
        // 3) Anlagen (Matching über WPL-Bezeichnung bzw. Kennung, E3)
        const anlagenIds = new Map<string, string>();
        const anlagenNeu: string[] = [];
        for (const [index, { name }] of plan.anlagen.entries()) {
          // Reihenfolge wie im WPL (Spaltenfolge), solange keine eigene gepflegt ist.
          const sortierung = (index + 1) * 10;
          let anlage = await tx.anlage.findFirst({
            where: { OR: [{ wplBezeichnung: name }, { kennung: name }] },
            select: { id: true, aktiv: true, wplBezeichnung: true, sortierung: true },
          });
          if (!anlage) {
            const platz = await tx.technischerPlatz.findFirst({
              where: { code: name, deletedAt: null },
              select: { id: true, bezeichnung: true },
            });
            anlage = await tx.anlage.create({
              data: {
                kennung: name,
                bezeichnung: platz?.bezeichnung ?? name,
                wplBezeichnung: name,
                sortierung,
                ...(platz && { technischePlaetze: { create: { technischerPlatzId: platz.id } } }),
              },
              select: { id: true, aktiv: true, wplBezeichnung: true, sortierung: true },
            });
            anlagenNeu.push(name);
          } else if (!anlage.wplBezeichnung || anlage.sortierung === null) {
            await tx.anlage.update({
              where: { id: anlage.id },
              data: {
                ...(!anlage.wplBezeichnung && { wplBezeichnung: name }),
                ...(anlage.sortierung === null && { sortierung }),
              },
            });
          }
          if (!anlage.aktiv) {
            warnungen.push({ meldung: `Anlage „${name}" ist deaktiviert – Spalte ignoriert.` });
            continue;
          }
          anlagenIds.set(name, anlage.id);
        }
        const zellen: (WplZelleRoh & { anlageId: string })[] = plan.zellen
          .filter((z) => anlagenIds.has(z.anlage))
          .map((z) => ({ ...z, anlageId: anlagenIds.get(z.anlage)! }));

        // 4) Ereignisse bilden und abgleichen
        const entwuerfe = bildeEreignisse(zellen).map((e) => {
          const ende = schichten[e.endSchicht];
          return {
            ...e,
            anlageId: anlagenIds.get(e.anlage)!,
            beginn: werkszeitZuUtc(e.startDatum, schichten[e.startSchicht].startzeit),
            ende: werkszeitZuUtc(e.endDatum, ende.endzeit, ende.endzeit <= ende.startzeit ? 1 : 0),
          };
        });
        const schluessel = (anlageId: string, typ: string, beginn: Date) =>
          `${anlageId}|${typ}|${beginn.toISOString()}`;

        const bestand = await tx.wartungsereignis.findMany({
          where: { anlageId: { in: [...anlagenIds.values()] } },
          select: {
            id: true,
            anlageId: true,
            typ: true,
            beginn: true,
            ende: true,
            text: true,
            aktivImPlan: true,
            _count: { select: { wartungsuebergaben: true } },
          },
        });
        const bestandNachSchluessel = new Map(
          bestand.map((b) => [schluessel(b.anlageId, b.typ, b.beginn), b]),
        );
        const imPlan = new Set<string>();
        let neu = 0;
        let aktualisiert = 0;
        const anzulegen: Prisma.WartungsereignisCreateManyInput[] = [];

        for (const e of entwuerfe) {
          const k = schluessel(e.anlageId, e.typ, e.beginn);
          imPlan.add(k);
          const alt = bestandNachSchluessel.get(k);
          if (!alt) {
            anzulegen.push({
              anlageId: e.anlageId,
              typ: e.typ as WartungsereignisTyp,
              beginn: e.beginn,
              ende: e.ende,
              text: e.text,
            });
            neu++;
          } else if (
            alt.ende.getTime() !== e.ende.getTime() ||
            (alt.text ?? null) !== (e.text ?? null) ||
            !alt.aktivImPlan
          ) {
            await tx.wartungsereignis.update({
              where: { id: alt.id },
              data: { ende: e.ende, text: e.text, aktivImPlan: true },
            });
            aktualisiert++;
          }
        }
        if (anzulegen.length) {
          await tx.wartungsereignis.createMany({ data: anzulegen, skipDuplicates: true });
        }

        // Nicht mehr enthaltene Ereignisse im abgedeckten Zeitraum → „entfallen".
        let entfallen = 0;
        let entfalleneMitUebergabe = 0;
        for (const b of bestand) {
          const k = schluessel(b.anlageId, b.typ, b.beginn);
          if (imPlan.has(k) || !b.aktivImPlan) continue;
          if (b.beginn < zeitraum.von || b.beginn > zeitraum.bis) continue;
          await tx.wartungsereignis.update({ where: { id: b.id }, data: { aktivImPlan: false } });
          entfallen++;
          if (b._count.wartungsuebergaben > 0) {
            entfalleneMitUebergabe++;
            warnungen.push({
              meldung: `Ereignis ${b.typ} ab ${b.beginn.toISOString().slice(0, 10)} ist im neuen Plan entfallen, hat aber bereits eine Übergabe – bitte prüfen.`,
            });
          }
        }

        // Ereignis-IDs je Zelle ermitteln
        const aktuelleEreignisse = await tx.wartungsereignis.findMany({
          where: { anlageId: { in: [...anlagenIds.values()] }, aktivImPlan: true },
          select: { id: true, anlageId: true, typ: true, beginn: true },
        });
        const idNachSchluessel = new Map(
          aktuelleEreignisse.map((a) => [schluessel(a.anlageId, a.typ, a.beginn), a.id]),
        );
        const ereignisJeZelle = new Map<string, string>();
        for (const e of entwuerfe) {
          const id = idNachSchluessel.get(schluessel(e.anlageId, e.typ, e.beginn));
          if (id) for (const z of e.zellen) ereignisJeZelle.set(`${e.anlageId}|${z}`, id);
        }

        // 5) Neue Version mit allen Zellen
        const version = await tx.wplImport.create({ data: { istAktuell: false } });
        const daten: Prisma.WplZelleCreateManyInput[] = zellen.map((z) => ({
          wplImportId: version.id,
          anlageId: z.anlageId,
          datum: new Date(`${z.datum}T00:00:00Z`),
          schichtId: schichten[z.schicht].id,
          status: z.status as WplStatus,
          zelltext: z.text,
          wartungsereignisId: ereignisJeZelle.get(`${z.anlageId}|${z.datum}|${z.schicht}`) ?? null,
        }));
        for (let i = 0; i < daten.length; i += 5000) {
          await tx.wplZelle.createMany({ data: daten.slice(i, i + 5000) });
        }
        if (plan.schichtgruppen.length) {
          await tx.wplSchichtbesetzung.createMany({
            data: plan.schichtgruppen.map((g) => ({
              wplImportId: version.id,
              datum: new Date(`${g.datum}T00:00:00Z`),
              schichtId: schichten[g.schicht].id,
              gruppe: g.gruppe,
            })),
          });
        }
        await tx.wplImport.updateMany({ where: { istAktuell: true }, data: { istAktuell: false } });

        const beendetAm = new Date();
        const status = warnungen.length ? ImportErgebnis.TEILWEISE : ImportErgebnis.ERFOLG;
        const protokoll = await tx.importProtokoll.create({
          data: {
            art: ImportArt.WPL,
            ausloeser: ImportAusloeser.MANUELL,
            benutzerId: user.id,
            dateiname,
            gestartetAm,
            beendetAm,
            anzahlNeu: neu,
            anzahlAktualisiert: aktualisiert,
            anzahlFehler: 0,
            fehlerDetails: warnungen.length ? ({ warnungen } as unknown as object) : undefined,
            ergebnis: status,
          },
        });
        await tx.wplImport.update({
          where: { id: version.id },
          data: { istAktuell: true, importProtokollId: protokoll.id },
        });

        return {
          protokollId: protokoll.id,
          wplImportId: version.id,
          beendetAm: beendetAm.toISOString(),
          anlagen: plan.anlagen.map((a) => a.name),
          anlagenNeu,
          anzahlZellen: daten.length,
          ereignisseNeu: neu,
          ereignisseAktualisiert: aktualisiert,
          ereignisseEntfallen: entfallen,
          entfalleneMitUebergabe,
          ergebnis: status,
        };
      },
      { timeout: 300_000, maxWait: 10_000 },
    );

    this.logger.log(
      `WPL-Import: ${ergebnis.anzahlZellen} Zellen, Ereignisse ${ergebnis.ereignisseNeu} neu / ${ergebnis.ereignisseAktualisiert} aktualisiert / ${ergebnis.ereignisseEntfallen} entfallen.`,
    );

    return {
      ...basis,
      ...ergebnis,
      zeitraumVon: plan.zeitraumVon,
      zeitraumBis: plan.zeitraumBis,
      anzahlSchichten: plan.anzahlSchichten,
      ergebnis: ergebnis.ergebnis as WplImportErgebnis["ergebnis"],
      fehler: [],
      warnungen: warnungen.slice(0, 100),
    };
  }

  /** Protokolliert einen fehlgeschlagenen Lauf (ohne neue Version). */
  private async fehlschlag(
    user: AuthenticatedUser,
    basis: Omit<
      WplImportErgebnis,
      "protokollId" | "wplImportId" | "beendetAm" | "ergebnis" | "fehler" | "warnungen"
    >,
    fehler: WplImportMeldung[],
  ): Promise<WplImportErgebnis> {
    const beendetAm = new Date();
    const protokoll = await this.prisma.importProtokoll.create({
      data: {
        art: ImportArt.WPL,
        ausloeser: ImportAusloeser.MANUELL,
        benutzerId: user.id,
        dateiname: basis.dateiname,
        gestartetAm: new Date(basis.gestartetAm),
        beendetAm,
        anzahlFehler: fehler.length,
        fehlerDetails: { fehler } as unknown as object,
        ergebnis: ImportErgebnis.FEHLER,
      },
    });
    return {
      ...basis,
      protokollId: protokoll.id,
      wplImportId: null,
      beendetAm: beendetAm.toISOString(),
      ergebnis: "FEHLER",
      fehler,
      warnungen: [],
    };
  }

  /** Alle Wochenplan-Versionen (E18), neueste zuerst. */
  async versionen(limit = 20): Promise<WplVersion[]> {
    const rows = await this.prisma.wplImport.findMany({
      orderBy: { createdAt: "desc" },
      take: Math.min(100, Math.max(1, limit)),
      include: {
        importProtokoll: { select: { dateiname: true, benutzer: { select: { name: true } } } },
        _count: { select: { zellen: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      istAktuell: r.istAktuell,
      createdAt: r.createdAt.toISOString(),
      dateiname: r.importProtokoll?.dateiname ?? null,
      benutzerName: r.importProtokoll?.benutzer?.name ?? null,
      anzahlZellen: r._count.zellen,
    }));
  }
}
