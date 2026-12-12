import type { Prioritaet } from "./eintraege";

/**
 * Modul „Arbeitsplan" – geteilte Typen (Phase 1, Fundament).
 *
 * Grundsatz (Lastenheft Kap. 2 / Entscheidungsprotokoll Kap. 8.1): vier
 * eigenständige Kernobjekte mit unveränderlichen IDs:
 *   IH-Auftrag 1:n Aufgabe 1:n Rückmeldung  und  Aufgabe 1:n Zeitbuchung.
 */

/** Lokaler Aufgabenstatus (unabhängig vom SAP-Status, AP-ST-001 / E17). */
export enum AufgabeStatus {
  GEPLANT = "GEPLANT",
  GESCHOBEN = "GESCHOBEN",
  AN_FOLGESCHICHT = "AN_FOLGESCHICHT",
  NICHT_ERLEDIGT = "NICHT_ERLEDIGT",
  NICHT_MOEGLICH = "NICHT_MOEGLICH",
  ERLEDIGT = "ERLEDIGT",
  STORNIERT = "STORNIERT",
}

export const AUFGABE_STATUS = [
  AufgabeStatus.GEPLANT,
  AufgabeStatus.GESCHOBEN,
  AufgabeStatus.AN_FOLGESCHICHT,
  AufgabeStatus.NICHT_ERLEDIGT,
  AufgabeStatus.NICHT_MOEGLICH,
  AufgabeStatus.ERLEDIGT,
  AufgabeStatus.STORNIERT,
] as const;

export const AUFGABE_STATUS_LABELS: Record<AufgabeStatus, string> = {
  [AufgabeStatus.GEPLANT]: "Geplant",
  [AufgabeStatus.GESCHOBEN]: "Geschoben",
  [AufgabeStatus.AN_FOLGESCHICHT]: "An Folgeschicht übergeben",
  [AufgabeStatus.NICHT_ERLEDIGT]: "Nicht erledigt",
  [AufgabeStatus.NICHT_MOEGLICH]: "Nicht möglich",
  [AufgabeStatus.ERLEDIGT]: "Erledigt",
  [AufgabeStatus.STORNIERT]: "Storniert",
};

/** Offene Status (Aufgabe bleibt in „Meine Aufgaben"). ERLEDIGT/STORNIERT = geschlossen. */
export const AUFGABE_STATUS_OFFEN: readonly AufgabeStatus[] = [
  AufgabeStatus.GEPLANT,
  AufgabeStatus.GESCHOBEN,
  AufgabeStatus.AN_FOLGESCHICHT,
  AufgabeStatus.NICHT_ERLEDIGT,
  AufgabeStatus.NICHT_MOEGLICH,
];

const AUFGABE_STATUS_OFFEN_SET = new Set<string>(AUFGABE_STATUS_OFFEN);

/**
 * true, wenn der Status eine offene (noch zu bearbeitende) Aufgabe kennzeichnet.
 * Nimmt `string` entgegen, damit auch der (nominal anderen) Prisma-Enum-Wert
 * ohne Cast geprüft werden kann.
 */
export function istOffenerStatus(status: string): boolean {
  return AUFGABE_STATUS_OFFEN_SET.has(status);
}

/** Rolle eines Mitarbeiters an einer Aufgabe (D04): genau ein Hauptverantwortlicher. */
export enum AufgabeMitarbeiterRolle {
  HAUPTVERANTWORTLICH = "HAUPTVERANTWORTLICH",
  BETEILIGT = "BETEILIGT",
}

/** Herkunft des erstmalig übernommenen Auftragslangtexts (AP-IH-002). */
export enum LangtextQuelle {
  EASYFLOW = "EASYFLOW",
  SAP_KURZTEXT = "SAP_KURZTEXT",
  MANUELL = "MANUELL",
}

/** Format der werksweit fortlaufenden Aufgabennummer (E1): AP-000001. */
export const AUFGABEN_NUMMER_REGEX = /^AP-\d{6,}$/;

// --- API-Typen (Request/Response) ------------------------------------------

export interface CreateIhAuftragRequest {
  sapAuftragsnummer: string;
  easyFlowTag?: string | null;
  kurztext: string;
  sapStatus?: string | null;
  technischerPlatzId?: string | null;
  fachbereichId?: string | null;
  produktionsbereich?: string | null;
}

export interface MitarbeiterZuordnungDto {
  userId: string;
  rolle: AufgabeMitarbeiterRolle;
}

export interface CreateAufgabeRequest {
  ihAuftragId: string;
  kurztext: string;
  beschreibung: string;
  prioritaet: Prioritaet;
  /** Hauptverantwortlicher (Pflicht) + optionale weitere Beteiligte (D04). */
  hauptverantwortlicherId: string;
  beteiligteIds?: string[];
  fachbereichId: string;
  schichtId?: string | null;
  plantermin?: string | null;
  faelligkeit: string;
}

export interface CreateRueckmeldungRequest {
  text: string;
  statusEntscheidung: AufgabeStatus;
  /** Pflicht bei GESCHOBEN (D02). */
  zieltermin?: string | null;
  /** Pflicht bei AN_FOLGESCHICHT (D03). */
  zielschichtId?: string | null;
  zielMitarbeiterId?: string | null;
  /** Pflicht bei NICHT_MOEGLICH. */
  grund?: string | null;
}

export interface CreateZeitbuchungRequest {
  aufgabeId: string;
  beginn: string;
  ende: string;
  rueckmeldungId?: string | null;
}

export interface KorrekturZeitbuchungRequest {
  beginn: string;
  ende: string;
  grund: string;
}

// --- In-App-Benachrichtigungen (D01) ---------------------------------------

/** Auslöser einer In-App-Benachrichtigung (D01). */
export enum ArbeitsplanBenachrichtigungTyp {
  AUFGABE_ZUGEWIESEN = "AUFGABE_ZUGEWIESEN",
  AUFGABE_UEBERGABE = "AUFGABE_UEBERGABE",
  AUFGABE_WIEDEREROEFFNET = "AUFGABE_WIEDEREROEFFNET",
}

export interface ArbeitsplanBenachrichtigung {
  id: string;
  typ: ArbeitsplanBenachrichtigungTyp;
  aufgabeId: string | null;
  titel: string;
  text: string;
  gelesenAm: string | null;
  createdAt: string;
}

export interface BenachrichtigungenResponse {
  eintraege: ArbeitsplanBenachrichtigung[];
  ungelesen: number;
}

// --- Zeitbuchungs-Tagesübersicht -------------------------------------------

export interface ZeitbuchungTagesPosition {
  id: string;
  aufgabeId: string;
  aufgabenNummer: string;
  kurztext: string;
  beginn: string;
  ende: string;
  dauerMinuten5: number;
}

export interface ZeitbuchungTagesuebersicht {
  datum: string;
  positionen: ZeitbuchungTagesPosition[];
  summeMinuten: number;
}
