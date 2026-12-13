/**
 * Modul „Arbeitsplan" – Phase 4: Wochenplan (WPL, U02), Wartungsereignisse
 * (E16), Anlagen (E3) und Wartungsübergabe (E11/E12).
 */
import type { ImportErgebnisStatus } from "./arbeitsplan";

/** Zellstatus laut WPL-Legende. */
export type WplStatusCode = "P" | "S" | "W" | "R" | "U";
/** Schichtkürzel im WPL (Früh/Spät/Nacht). */
export type WplSchichtCode = "F" | "S" | "N";
export type WartungsereignisTypCode = "WARTUNG" | "REPARATUR" | "STILLSTAND";

export const WPL_STATUS_LABELS: Record<WplStatusCode, string> = {
  P: "Produktion",
  S: "Stillstand",
  W: "Wartung",
  R: "geplante Reparatur",
  U: "Umbau",
};

export const WARTUNGSEREIGNIS_TYP_LABELS: Record<WartungsereignisTypCode, string> = {
  WARTUNG: "Wartung",
  REPARATUR: "geplante Reparatur",
  STILLSTAND: "Stillstand",
};

/** WPL-Zellstatus → Ereignistyp (nur W/R/S erzeugen Ereignisse). */
export const WPL_STATUS_EREIGNIS_TYP: Partial<Record<WplStatusCode, WartungsereignisTypCode>> = {
  W: "WARTUNG",
  R: "REPARATUR",
  S: "STILLSTAND",
};

// --- Import -----------------------------------------------------------------

export interface WplImportMeldung {
  /** Zeile in der Excel-Datei (1-basiert), falls zuordenbar. */
  zeile?: number;
  meldung: string;
}

export interface WplImportErgebnis {
  protokollId: string;
  wplImportId: string | null;
  dateiname: string | null;
  gestartetAm: string;
  beendetAm: string;
  /** Erster/letzter Tag im Plan (YYYY-MM-DD). */
  zeitraumVon: string | null;
  zeitraumBis: string | null;
  anzahlSchichten: number;
  anzahlZellen: number;
  /** Erkannte Anlagen (WPL-Bezeichnung). */
  anlagen: string[];
  /** Davon beim Import neu angelegte Anlagen. */
  anlagenNeu: string[];
  ereignisseNeu: number;
  ereignisseAktualisiert: number;
  /** Im neuen Plan nicht mehr enthaltene Ereignisse (bleiben erhalten, „entfallen"). */
  ereignisseEntfallen: number;
  /** Davon mit bereits angelegter Übergabe → Konflikt, bitte prüfen. */
  entfalleneMitUebergabe: number;
  ergebnis: ImportErgebnisStatus;
  fehler: WplImportMeldung[];
  warnungen: WplImportMeldung[];
}

/** Ein Importlauf = eine Version des Wochenplans (E18). */
export interface WplVersion {
  id: string;
  istAktuell: boolean;
  createdAt: string;
  dateiname: string | null;
  benutzerName: string | null;
  anzahlZellen: number;
}

// --- Matrix -----------------------------------------------------------------

export interface WochenplanMatrixZelle {
  datum: string;
  schicht: WplSchichtCode;
  status: WplStatusCode;
  text: string | null;
  ereignisId: string | null;
}

export interface WochenplanMatrixAnlage {
  id: string;
  kennung: string;
  bezeichnung: string;
  zellen: WochenplanMatrixZelle[];
}

export interface WochenplanMatrix {
  /** Montag der Woche (YYYY-MM-DD). */
  von: string;
  /** Sonntag der Woche (YYYY-MM-DD). */
  bis: string;
  kw: number;
  jahr: number;
  wplImportId: string | null;
  importiertAm: string | null;
  tage: string[];
  anlagen: WochenplanMatrixAnlage[];
}

// --- Ereignisse ---------------------------------------------------------------

export type WartungsuebergabeStatusCode = "ENTWURF" | "VERSENDET" | "ABGESCHLOSSEN";

export const WARTUNGSUEBERGABE_STATUS_LABELS: Record<WartungsuebergabeStatusCode, string> = {
  ENTWURF: "Entwurf",
  VERSENDET: "versendet",
  ABGESCHLOSSEN: "abgeschlossen",
};

export interface WartungsereignisListItem {
  id: string;
  anlageId: string;
  anlageKennung: string;
  anlageBezeichnung: string;
  typ: WartungsereignisTypCode;
  beginn: string;
  ende: string;
  text: string | null;
  aktivImPlan: boolean;
  /** Aufgaben an den Plätzen der Anlage mit Plantermin im Ereigniszeitraum. */
  anzahlAufgaben: number;
  anzahlOffeneAufgaben: number;
  /** Status der jüngsten Übergabe, falls vorhanden. */
  uebergabeStatus: WartungsuebergabeStatusCode | null;
}

export interface WartungsereignisFilter {
  /** Ab Zeitpunkt (ISO); Standard: jetzt. */
  ab?: string;
  bis?: string;
  anlageId?: string;
  typen?: WartungsereignisTypCode[];
  /** Auch entfallene (nicht mehr im Plan) einschließen. */
  mitEntfallenen?: boolean;
  limit?: number;
}

export interface WartungsAufgabe {
  id: string;
  aufgabenNummer: string;
  kurztext: string;
  status: string;
  prioritaet: string;
  aktPlantermin: string | null;
  ihAuftragId: string;
  sapAuftragsnummer: string;
  hauptverantwortlicher: string | null;
}

export interface WartungsIhAuftrag {
  id: string;
  sapAuftragsnummer: string;
  kurztext: string;
  technischerPlatzCode: string | null;
  anzahlOffeneAufgaben: number;
}

export interface WartungsereignisDetail extends WartungsereignisListItem {
  anlageProduktionsbereich: string | null;
  technischePlaetze: { id: string; code: string; bezeichnung: string }[];
  /** Vorherige Ereignisse derselben Anlage (neueste zuerst). */
  letzteEreignisse: WartungsereignisListItem[];
  offeneIhAuftraege: WartungsIhAuftrag[];
  aufgabenImZeitraum: WartungsAufgabe[];
}

// --- Anlagen (E3, AP-AD-003) ----------------------------------------------------

export interface AnlagePlatz {
  id: string;
  code: string;
  bezeichnung: string;
}

export interface AnlageListItem {
  id: string;
  kennung: string;
  bezeichnung: string;
  produktionsbereich: string | null;
  /** Spaltenbezeichnung im Wochenplan (Matching beim Import). */
  wplBezeichnung: string | null;
  empfaengerAn: string[];
  empfaengerCc: string[];
  aktiv: boolean;
  protokollVorlageId: string | null;
  protokollVorlageName: string | null;
  /** Aktuell gültige Platzzuordnung. */
  technischePlaetze: AnlagePlatz[];
  /** Nächstes anstehendes Wartungs-/Reparaturereignis. */
  naechstesEreignis: { id: string; typ: WartungsereignisTypCode; beginn: string } | null;
}

export interface CreateAnlageRequest {
  kennung: string;
  bezeichnung: string;
  produktionsbereich?: string | null;
  wplBezeichnung?: string | null;
  empfaengerAn?: string[];
  empfaengerCc?: string[];
}

export interface UpdateAnlageRequest {
  bezeichnung?: string;
  produktionsbereich?: string | null;
  wplBezeichnung?: string | null;
  empfaengerAn?: string[];
  empfaengerCc?: string[];
  aktiv?: boolean;
  protokollVorlageId?: string | null;
}

/** Setzt die aktuell gültigen Plätze; Änderungen werden historisiert (E3). */
export interface SetzeAnlagePlaetzeRequest {
  technischerPlatzIds: string[];
}
