import type {
  WartungsereignisTypCode,
  WplImportMeldung,
  WplSchichtCode,
  WplStatusCode,
} from "@schichtbuch/shared";
import { WPL_STATUS_EREIGNIS_TYP } from "@schichtbuch/shared";

/** Normalisierter Zellwert (ExcelJS-Formeln/RichText bereits aufgelöst). */
export type Zellwert = string | number | boolean | Date | null;

/** Spaltenblock einer Anlage im WPL (0-basierte Spaltenindizes). */
export interface WplAnlagenSpalte {
  name: string;
  statusSpalte: number;
  textSpalte: number;
}

export interface WplZelleRoh {
  anlage: string;
  /** YYYY-MM-DD */
  datum: string;
  schicht: WplSchichtCode;
  status: WplStatusCode;
  text: string | null;
  /** Excel-Zeile (1-basiert) – für Meldungen. */
  zeile: number;
}

/** Anwesende Schichtgruppe (z. B. „A") je Datum und Schicht. */
export interface WplSchichtgruppe {
  datum: string;
  schicht: WplSchichtCode;
  gruppe: string;
}

export interface WplParseErgebnis {
  /** In der Spaltenfolge des WPL (Index = Anzeigereihenfolge). */
  anlagen: WplAnlagenSpalte[];
  zellen: WplZelleRoh[];
  schichtgruppen: WplSchichtgruppe[];
  anzahlSchichten: number;
  zeitraumVon: string | null;
  zeitraumBis: string | null;
  fehler: WplImportMeldung[];
  warnungen: WplImportMeldung[];
}

const STATUS: ReadonlySet<string> = new Set(["P", "S", "W", "R", "U"]);
const SCHICHTEN: ReadonlySet<string> = new Set(["F", "S", "N"]);
const SCHICHT_REIHENFOLGE: Record<WplSchichtCode, number> = { F: 0, S: 1, N: 2 };
const STATUS_MARKER = /^p\d+$/i;
const MAX_KOPF_SUCHE = 40;

const text = (v: Zellwert | undefined): string =>
  v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v).trim();

/**
 * Liest den Wochenplan („Fertigungsplan") ohne Vorbearbeitung (E8, U02).
 * Erwartet die Zeilen des Arbeitsblatts als 0-basierte Arrays (Index = Excel-
 * Zeile − 1). Die Struktur wird erkannt statt fest verdrahtet:
 * - Kopfzeile = erste Zeile mit „Datum" und Statusmarkern „p1", „p2", …
 * - je Marker ein Anlagenblock: Statusspalte = Marker, Anlagenname/Textspalte =
 *   letzte Überschrift vor dem nächsten Marker bzw. „Anmerkungen"
 * - Schichtspalte (F/S/N) = die Spalte links der Anlagen mit den meisten F/S/N
 */
export function parseWpl(zeilen: Zellwert[][]): WplParseErgebnis {
  const fehler: WplImportMeldung[] = [];
  const warnungen: WplImportMeldung[] = [];
  const leer: WplParseErgebnis = {
    anlagen: [],
    schichtgruppen: [],
    zellen: [],
    anzahlSchichten: 0,
    zeitraumVon: null,
    zeitraumBis: null,
    fehler,
    warnungen,
  };

  // 1) Kopfzeile finden
  let kopfIndex = -1;
  for (let i = 0; i < Math.min(zeilen.length, MAX_KOPF_SUCHE); i++) {
    const z = zeilen[i] ?? [];
    const hatDatum = z.some((v) => text(v).toLowerCase() === "datum");
    const hatMarker = z.some((v) => STATUS_MARKER.test(text(v)));
    if (hatDatum && hatMarker) {
      kopfIndex = i;
      break;
    }
  }
  if (kopfIndex < 0) {
    fehler.push({
      meldung:
        'Kopfzeile nicht gefunden (erwartet: Spalte „Datum" und Statusmarker „p1", „p2", … in den ersten 40 Zeilen).',
    });
    return leer;
  }
  const kopf = zeilen[kopfIndex] ?? [];
  const datumSpalte = kopf.findIndex((v) => text(v).toLowerCase() === "datum");
  const markerSpalten = kopf
    .map((v, i) => (STATUS_MARKER.test(text(v)) ? i : -1))
    .filter((i) => i >= 0);
  const anmerkungSpalte = kopf.findIndex((v) => /^anmerkung/i.test(text(v)));
  // Schichtgruppe (A/B/C/D): Überschrift „shift" bzw. „Schicht(gruppe)"; optional.
  const gruppenSpalte = kopf.findIndex((v) =>
    /^(shift|schicht|schichtgruppe|gruppe)$/i.test(text(v)),
  );

  // 2) Anlagenblöcke
  const bloecke: WplAnlagenSpalte[] = [];
  markerSpalten.forEach((start, k) => {
    const grenzen = [
      markerSpalten[k + 1],
      anmerkungSpalte > start ? anmerkungSpalte : undefined,
      start + 5,
    ].filter((g): g is number => typeof g === "number");
    const ende = Math.min(...grenzen);
    let textSpalte = -1;
    for (let c = start + 1; c < ende; c++) if (text(kopf[c])) textSpalte = c;
    if (textSpalte >= 0)
      bloecke.push({ name: text(kopf[textSpalte]), statusSpalte: start, textSpalte });
  });

  // 3) Datenzeilen + Schichtspalte bestimmen
  const daten = zeilen
    .slice(kopfIndex + 1)
    .map((z, i) => ({ z: z ?? [], zeile: kopfIndex + 2 + i }));
  const ersteAnlage = markerSpalten[0] ?? 0;
  let schichtSpalte = -1;
  let besteAnzahl = 0;
  for (let c = 0; c < ersteAnlage; c++) {
    if (c === datumSpalte) continue;
    const n = daten.slice(0, 300).filter(({ z }) => SCHICHTEN.has(text(z[c]).toUpperCase())).length;
    if (n > besteAnzahl) {
      besteAnzahl = n;
      schichtSpalte = c;
    }
  }
  if (schichtSpalte < 0 || besteAnzahl < 1) {
    fehler.push({ meldung: "Schichtspalte (F/S/N) nicht gefunden." });
    return leer;
  }

  // 4) Zellen einlesen
  const zellen: WplZelleRoh[] = [];
  const gueltigJeBlock = new Map<string, number>();
  const unbekannt = new Map<string, number>();
  const gesehen = new Set<string>();
  let anzahlSchichten = 0;
  const gruppen = new Map<string, WplSchichtgruppe>();
  let von: string | null = null;
  let bis: string | null = null;

  for (const { z, zeile } of daten) {
    const datum = alsIsoDatum(z[datumSpalte]);
    const schicht = text(z[schichtSpalte]).toUpperCase();
    if (!datum || !SCHICHTEN.has(schicht)) continue;
    const schluessel = `${datum}|${schicht}`;
    if (gesehen.has(schluessel)) {
      warnungen.push({
        zeile,
        meldung: `Schicht ${schicht} am ${datum} doppelt – spätere Zeile übernommen.`,
      });
      for (let i = zellen.length - 1; i >= 0; i--) {
        const x = zellen[i]!;
        if (x.datum === datum && x.schicht === schicht) zellen.splice(i, 1);
      }
    } else {
      anzahlSchichten++;
    }
    gesehen.add(schluessel);
    if (gruppenSpalte >= 0) {
      const gruppe = text(z[gruppenSpalte]).toUpperCase();
      if (/^[A-Z]{1,3}$/.test(gruppe)) {
        gruppen.set(schluessel, { datum, schicht: schicht as WplSchichtCode, gruppe });
      }
    }
    if (!von || datum < von) von = datum;
    if (!bis || datum > bis) bis = datum;

    for (const b of bloecke) {
      const roh = text(z[b.statusSpalte]);
      if (!roh) continue;
      const status = roh.toUpperCase();
      if (STATUS.has(status)) {
        gueltigJeBlock.set(b.name, (gueltigJeBlock.get(b.name) ?? 0) + 1);
        const t = text(z[b.textSpalte]).replace(/\r\n?/g, "\n");
        zellen.push({
          anlage: b.name,
          datum,
          schicht: schicht as WplSchichtCode,
          status: status as WplStatusCode,
          text: t || null,
          zeile,
        });
      } else {
        const k = `${b.name}|${roh.slice(0, 40)}`;
        unbekannt.set(k, (unbekannt.get(k) ?? 0) + 1);
      }
    }
  }

  // Blöcke ohne einen einzigen gültigen Statuscode sind keine Anlagen
  // (z. B. reine Notizspalten) – still verwerfen.
  const anlagen = bloecke.filter((b) => (gueltigJeBlock.get(b.name) ?? 0) > 0);
  const anlagenNamen = new Set(anlagen.map((a) => a.name));
  for (const [k, n] of unbekannt) {
    const [anlage, wert] = k.split("|");
    if (anlagenNamen.has(anlage!)) {
      warnungen.push({ meldung: `Unbekannter Status „${wert}" bei ${anlage} (${n}×) ignoriert.` });
    }
  }
  if (anlagen.length === 0)
    fehler.push({ meldung: "Keine Anlage mit Statuscodes (P/S/W/R/U) gefunden." });

  return {
    anlagen,
    zellen: zellen.filter((x) => anlagenNamen.has(x.anlage)),
    schichtgruppen: [...gruppen.values()],
    anzahlSchichten,
    zeitraumVon: von,
    zeitraumBis: bis,
    fehler,
    warnungen,
  };
}

/** Excel-Seriennummer, Date oder „TT.MM.JJJJ"/„JJJJ-MM-TT" → YYYY-MM-DD. */
export function alsIsoDatum(v: Zellwert | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    // Plausibler Bereich (1982–2119); verhindert, dass Mengen als Datum gelten.
    if (v < 30000 || v > 80000) return null;
    const tage = Math.floor(v + 1e-6);
    return new Date(Date.UTC(1899, 11, 30) + tage * 86_400_000).toISOString().slice(0, 10);
  }
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const s = String(v).trim();
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (de) return `${de[3]}-${de[2]!.padStart(2, "0")}-${de[1]!.padStart(2, "0")}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
}

// --- Ereignisbildung (E16) ----------------------------------------------------

export interface WplEreignisEntwurf {
  anlage: string;
  typ: WartungsereignisTypCode;
  startDatum: string;
  startSchicht: WplSchichtCode;
  endDatum: string;
  endSchicht: WplSchichtCode;
  text: string | null;
  /** Schlüssel „datum|schicht" der zusammengefassten Zellen. */
  zellen: string[];
}

const slot = (datum: string, schicht: WplSchichtCode): number =>
  (Date.parse(`${datum}T00:00:00Z`) / 86_400_000) * 3 + SCHICHT_REIHENFOLGE[schicht];

/**
 * Fasst unmittelbar aufeinanderfolgende Schichten gleichen Typs (W/R/S) einer
 * Anlage zu einem Ereignis zusammen – auch über Mitternacht und Tagesgrenzen
 * (AT-52). Jede Lücke oder jeder andere Status beendet das Ereignis.
 */
export function bildeEreignisse(zellen: WplZelleRoh[]): WplEreignisEntwurf[] {
  const jeAnlage = new Map<string, WplZelleRoh[]>();
  for (const z of zellen) {
    const liste = jeAnlage.get(z.anlage) ?? [];
    liste.push(z);
    jeAnlage.set(z.anlage, liste);
  }

  const ergebnis: WplEreignisEntwurf[] = [];
  for (const [anlage, liste] of jeAnlage) {
    liste.sort((a, b) => slot(a.datum, a.schicht) - slot(b.datum, b.schicht));
    let aktuell: (WplEreignisEntwurf & { letzterSlot: number; texte: string[] }) | null = null;
    const abschliessen = () => {
      if (!aktuell) return;
      const { letzterSlot: _l, texte, ...rest } = aktuell;
      ergebnis.push({ ...rest, text: texte.length ? texte.join("\n") : null });
      aktuell = null;
    };
    for (const z of liste) {
      const typ = WPL_STATUS_EREIGNIS_TYP[z.status];
      const s = slot(z.datum, z.schicht);
      if (typ && aktuell && aktuell.typ === typ && s === aktuell.letzterSlot + 1) {
        aktuell.endDatum = z.datum;
        aktuell.endSchicht = z.schicht;
        aktuell.letzterSlot = s;
        aktuell.zellen.push(`${z.datum}|${z.schicht}`);
        if (z.text && !aktuell.texte.includes(z.text)) aktuell.texte.push(z.text);
        continue;
      }
      abschliessen();
      if (typ) {
        aktuell = {
          anlage,
          typ,
          startDatum: z.datum,
          startSchicht: z.schicht,
          endDatum: z.datum,
          endSchicht: z.schicht,
          text: null,
          zellen: [`${z.datum}|${z.schicht}`],
          letzterSlot: s,
          texte: z.text ? [z.text] : [],
        };
      }
    }
    abschliessen();
  }
  return ergebnis;
}
