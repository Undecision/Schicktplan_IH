import { Prioritaet } from "@schichtbuch/shared";

/**
 * Eine aus der SAP-„Dynamischen Listenausgabe" geparste Auftragszeile
 * (pipe-/strichgetrenntes Textformat, U01). Pro Zeile = ein SAP-Auftrag.
 */
export interface SapAuftragZeile {
  /** Quellzeilennummer (1-basiert), für Fehlerprotokoll. */
  quellzeile: number;
  sapAuftragsnummer: string;
  kurztext: string;
  /** Aus dem Kurztext extrahierte EasyFlow-TAG (6-stellig) oder null. */
  easyFlowTag: string | null;
  /** Roher technischer Platz (Code), für späteres Matching. */
  technischerPlatzCodeRoh: string | null;
  technischerPlatzBezeichnung: string | null;
  sapStatus: string;
  /** Systemstatus enthält „TABG" (technisch abgeschlossen) → gesperrt (E14). */
  sapAbgeschlossen: boolean;
  sapErstellungsdatum: Date | null;
  kostenGesamt: number | null;
  prioritaet: Prioritaet;
  art: string | null;
  verantwortlicherArbeitsplatz: string | null;
}

export interface SapImportParseResult {
  zeilen: SapAuftragZeile[];
  /** Kopf-, Trenn- und Summenzeilen ohne verwertbaren Auftrag. */
  uebersprungen: number;
  fehler: { zeile: number; meldung: string }[];
}

const SAP_AUFTRAG = /^\d{9}$/;
const TAG_IM_KURZTEXT = /\bTAG\s*:?\s*0*(\d{1,})/i;

/** Spaltenindizes (0 = leer vor dem ersten „|"). */
const COL = {
  erfDatum: 1,
  technPlatz: 3,
  auftrag: 4,
  technPlatzBez: 5,
  kurztext: 6,
  systemstatus: 8,
  bezeichnung: 9,
  verArbPl: 10,
  gesSumIst: 11,
  art: 16,
  prioritaet: 20,
} as const;

/**
 * Parst die SAP-Textausleitung. Robust gegen Kopf-/Trenn-/Summenzeilen:
 * verwertet nur Zeilen mit 9-stelliger Auftragsnummer in der Auftragsspalte.
 */
export function parseSapExport(text: string): SapImportParseResult {
  const zeilen: SapAuftragZeile[] = [];
  const fehler: { zeile: number; meldung: string }[] = [];
  let uebersprungen = 0;

  const rohzeilen = text.split(/\r?\n/);
  rohzeilen.forEach((roh, index) => {
    const quellzeile = index + 1;
    if (!roh.includes("|")) {
      uebersprungen++;
      return;
    }
    const felder = roh.split("|");
    const auftrag = (felder[COL.auftrag] ?? "").trim();
    if (!SAP_AUFTRAG.test(auftrag)) {
      // Kopf-, Trenn- oder Summenzeile.
      uebersprungen++;
      return;
    }

    try {
      const kurztext = (felder[COL.kurztext] ?? "").trim();
      const systemstatus = (felder[COL.systemstatus] ?? "").trim();
      zeilen.push({
        quellzeile,
        sapAuftragsnummer: auftrag,
        kurztext,
        easyFlowTag: extrahiereTag(kurztext),
        technischerPlatzCodeRoh: leerAlsNull((felder[COL.technPlatz] ?? "").trim()),
        technischerPlatzBezeichnung: leerAlsNull((felder[COL.technPlatzBez] ?? "").trim()),
        sapStatus: systemstatus,
        sapAbgeschlossen: /\bTABG\b/.test(systemstatus),
        sapErstellungsdatum: parseDeDatum((felder[COL.erfDatum] ?? "").trim()),
        kostenGesamt: parseDeZahl((felder[COL.gesSumIst] ?? "").trim()),
        prioritaet: mappePrioritaet((felder[COL.prioritaet] ?? "").trim()),
        art: leerAlsNull((felder[COL.art] ?? "").trim()),
        verantwortlicherArbeitsplatz: leerAlsNull((felder[COL.verArbPl] ?? "").trim()),
      });
    } catch (e) {
      fehler.push({ zeile: quellzeile, meldung: (e as Error).message });
    }
  });

  return { zeilen, uebersprungen, fehler };
}

/** TAG aus dem Kurztext (z. B. „TAG 191934: …" oder „TAG:192106"); nur 6-stellig. */
export function extrahiereTag(kurztext: string): string | null {
  const treffer = TAG_IM_KURZTEXT.exec(kurztext);
  if (!treffer) return null;
  const nummer = treffer[1];
  // „TAG 0" u. ä. sind Platzhalter – nur echte 6-stellige TAGs übernehmen.
  return /^\d{6}$/.test(nummer) ? nummer : null;
}

/** Deutsches Datum „DD.MM.YYYY" → Date (UTC-Mitternacht) oder null. */
export function parseDeDatum(wert: string): Date | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(wert);
  if (!m) return null;
  const [, tag, monat, jahr] = m;
  return new Date(`${jahr}-${monat}-${tag}T00:00:00.000Z`);
}

/** Deutsche Zahl „22.843,42" (Tausenderpunkt, Dezimalkomma) → number oder null. */
export function parseDeZahl(wert: string): number | null {
  if (!wert) return null;
  const normalisiert = wert.replace(/\./g, "").replace(",", ".");
  const zahl = Number(normalisiert);
  return Number.isFinite(zahl) ? zahl : null;
}

/** SAP-Priorität (1 sehr hoch … 4 niedrig) → interne Prioritätsstufe. */
export function mappePrioritaet(wert: string): Prioritaet {
  switch (wert) {
    case "1":
      return Prioritaet.KRITISCH;
    case "2":
      return Prioritaet.HOCH;
    case "4":
      return Prioritaet.NIEDRIG;
    // 3 sowie leer / S / M → Standard.
    default:
      return Prioritaet.NORMAL;
  }
}

function leerAlsNull(wert: string): string | null {
  return wert.length > 0 ? wert : null;
}
