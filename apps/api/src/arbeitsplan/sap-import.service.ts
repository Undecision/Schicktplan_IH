import { Injectable, Logger } from "@nestjs/common";
import { ImportArt, ImportAusloeser, ImportErgebnis, LangtextQuelle } from "@prisma/client";
import {
  type AuthenticatedUser,
  type ImportProtokollListItem,
  type SapImportErgebnis,
  type SapImportFehler,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { parseSapExport, type SapAuftragZeile } from "./sap-import.parser";
import { ArbeitsplatzZuordnungService } from "./arbeitsplatz-zuordnung.service";
import { EasyFlowAnreicherungService } from "./easyflow-anreicherung.service";

/**
 * SAP-Import (E7, U01): liest die „Dynamische Listenausgabe" ein und führt pro
 * Auftrag einen Upsert über die SAP-Auftragsnummer aus. Der lokale Langtext
 * (langtextLokal/langtextQuelle) wird dabei NIE überschrieben (AP-IH-002); der
 * SAP-Abschluss (TABG) setzt `sapAbgeschlossen` (E14-Sperre). Jeder Lauf wird
 * als Import-Protokoll festgehalten.
 */
@Injectable()
export class SapImportService {
  private readonly logger = new Logger(SapImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly zuordnung: ArbeitsplatzZuordnungService,
    private readonly anreicherung: EasyFlowAnreicherungService,
  ) {}

  async importiere(
    user: AuthenticatedUser,
    inhalt: string,
    dateiname: string | null,
  ): Promise<SapImportErgebnis> {
    const gestartetAm = new Date();
    const { zeilen, uebersprungen, fehler: parseFehler } = parseSapExport(inhalt);

    // Code→ID-Zuordnung der technischen Plätze einmalig laden (Matching E3).
    const platzCodes = [
      ...new Set(zeilen.map((z) => z.technischerPlatzCodeRoh).filter((c): c is string => !!c)),
    ];
    // Pro technischem Platz auch den (in der Verwaltung gepflegten) Fachbereich
    // laden – der Fachbereich eines IH-Auftrags ergibt sich aus dem Platz (E3).
    const plaetze = platzCodes.length
      ? await this.prisma.technischerPlatz.findMany({
          where: { code: { in: platzCodes }, deletedAt: null },
          select: { id: true, code: true, fachbereichId: true },
        })
      : [];
    const platzNachCode = new Map(
      plaetze.map((p) => [p.code, { id: p.id, fachbereichId: p.fachbereichId }]),
    );

    // Arbeitsplatz-Zuordnung (E20/U09): Tabelle mit vorkommenden Codes auffüllen
    // und Auflöser (nur Gewerk, längstes Präfix) laden. Der Fachbereich kommt
    // ausschließlich aus dem technischen Platz.
    const arbeitsplatzCodes = [
      ...new Set(zeilen.map((z) => z.verantwortlicherArbeitsplatz).filter((c): c is string => !!c)),
    ];
    await this.zuordnung.sichereCodesAb(arbeitsplatzCodes);
    const aufloesen = await this.zuordnung.ladeAufloeser();

    const fehler: SapImportFehler[] = parseFehler.map((f) => ({
      zeile: f.zeile,
      meldung: f.meldung,
    }));
    let anzahlNeu = 0;
    let anzahlAktualisiert = 0;
    const gesehen = new Set<string>();

    for (const zeile of zeilen) {
      // Doppelte Auftragsnummer innerhalb derselben Datei nicht doppelt zählen.
      const erstmalig = !gesehen.has(zeile.sapAuftragsnummer);
      gesehen.add(zeile.sapAuftragsnummer);
      try {
        const platz = platzNachCode.get(zeile.technischerPlatzCodeRoh ?? "") ?? null;
        const neu = await this.upsertAuftrag(
          zeile,
          platz?.id ?? null,
          platz?.fachbereichId ?? null,
          aufloesen(zeile.verantwortlicherArbeitsplatz).gewerkId,
        );
        if (erstmalig) {
          if (neu) anzahlNeu++;
          else anzahlAktualisiert++;
        }
      } catch (e) {
        fehler.push({
          zeile: zeile.quellzeile,
          sapAuftragsnummer: zeile.sapAuftragsnummer,
          meldung: (e as Error).message,
        });
      }
    }

    const beendetAm = new Date();
    const erfolgreiche = anzahlNeu + anzahlAktualisiert;
    const ergebnis: ImportErgebnis =
      zeilen.length === 0
        ? ImportErgebnis.FEHLER
        : fehler.length === 0
          ? ImportErgebnis.ERFOLG
          : erfolgreiche > 0
            ? ImportErgebnis.TEILWEISE
            : ImportErgebnis.FEHLER;

    const protokoll = await this.prisma.importProtokoll.create({
      data: {
        art: ImportArt.SAP,
        ausloeser: ImportAusloeser.MANUELL,
        benutzerId: user.id,
        dateiname,
        gestartetAm,
        beendetAm,
        anzahlNeu,
        anzahlAktualisiert,
        anzahlFehler: fehler.length,
        fehlerDetails: fehler.length ? (fehler as unknown as object) : undefined,
        ergebnis,
      },
    });

    this.logger.log(
      `SAP-Import: ${anzahlNeu} neu, ${anzahlAktualisiert} aktualisiert, ${fehler.length} Fehler, ${uebersprungen} übersprungen.`,
    );

    // EasyFlow-Grundbefüllung im Hintergrund anstoßen (fire & forget, gedrosselt).
    // Blockiert die Import-Antwort nicht; Fehler werden im Service geloggt.
    void this.anreicherung.reichereOffeneImHintergrund();

    return {
      protokollId: protokoll.id,
      dateiname,
      gestartetAm: gestartetAm.toISOString(),
      beendetAm: beendetAm.toISOString(),
      anzahlNeu,
      anzahlAktualisiert,
      anzahlFehler: fehler.length,
      anzahlUebersprungen: uebersprungen,
      ergebnis: ergebnis as SapImportErgebnis["ergebnis"],
      fehler: fehler.slice(0, 100),
    };
  }

  /** Upsert eines Auftrags; liefert true, wenn neu angelegt. */
  private async upsertAuftrag(
    zeile: SapAuftragZeile,
    technischerPlatzId: string | null,
    fachbereichId: string | null,
    gewerkId: string | null,
  ): Promise<boolean> {
    const vorhanden = await this.prisma.ihAuftrag.findUnique({
      where: { sapAuftragsnummer: zeile.sapAuftragsnummer },
      select: { id: true },
    });

    const gemeinsam = {
      kurztext: zeile.kurztext,
      easyFlowTag: zeile.easyFlowTag,
      sapStatus: zeile.sapStatus,
      sapAbgeschlossen: zeile.sapAbgeschlossen,
      offen: !zeile.sapAbgeschlossen,
      sapErstellungsdatum: zeile.sapErstellungsdatum,
      kostenGesamt: zeile.kostenGesamt,
      technischerPlatzId,
      technischerPlatzCodeRoh: zeile.technischerPlatzCodeRoh,
      produktionsbereich: zeile.technischerPlatzBezeichnung,
      sapPrioritaet: zeile.prioritaet,
      verantwArbeitsplatz: zeile.verantwortlicherArbeitsplatz,
    };

    // Fachbereich (aus techn. Platz) bzw. Gewerk (aus Arbeitsplatz-Zuordnung)
    // nur setzen, wenn ermittelbar – damit beim Update eine manuell gepflegte
    // Zuordnung nicht durch null überschrieben wird.
    const zuordnungsFelder: { fachbereichId?: string; gewerkId?: string } = {};
    if (fachbereichId) zuordnungsFelder.fachbereichId = fachbereichId;
    if (gewerkId) zuordnungsFelder.gewerkId = gewerkId;

    if (vorhanden) {
      // langtextLokal/langtextQuelle bewusst NICHT im Update (AP-IH-002).
      await this.prisma.ihAuftrag.update({
        where: { sapAuftragsnummer: zeile.sapAuftragsnummer },
        data: { ...gemeinsam, ...zuordnungsFelder },
      });
      return false;
    }

    await this.prisma.ihAuftrag.create({
      data: {
        sapAuftragsnummer: zeile.sapAuftragsnummer,
        langtextLokal: zeile.kurztext,
        langtextQuelle: LangtextQuelle.SAP_KURZTEXT,
        ...gemeinsam,
        ...zuordnungsFelder,
      },
    });
    return true;
  }

  /** Letzte Import-Läufe (SAP und WPL) für die Protokollanzeige. */
  async protokolle(limit = 20): Promise<ImportProtokollListItem[]> {
    const rows = await this.prisma.importProtokoll.findMany({
      orderBy: { gestartetAm: "desc" },
      take: Math.min(100, Math.max(1, limit)),
      include: { benutzer: { select: { name: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      art: r.art as "SAP" | "WPL",
      ausloeser: r.ausloeser as "MANUELL" | "ZEITPLAN",
      dateiname: r.dateiname,
      benutzerName: r.benutzer?.name ?? null,
      gestartetAm: r.gestartetAm.toISOString(),
      beendetAm: r.beendetAm ? r.beendetAm.toISOString() : null,
      anzahlNeu: r.anzahlNeu,
      anzahlAktualisiert: r.anzahlAktualisiert,
      anzahlFehler: r.anzahlFehler,
      ergebnis: r.ergebnis as ImportProtokollListItem["ergebnis"],
    }));
  }
}
