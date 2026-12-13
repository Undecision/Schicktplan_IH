import type { AufgabeMitarbeiterRolle, AufgabeStatus, Prioritaet } from "@schichtbuch/shared";

/** Sichten auf die vom Backend (mit Includes) gelieferten Arbeitsplan-Objekte. */

export interface Referenz {
  id: string;
  name: string;
}

export interface AufgabeMitarbeiterView {
  id: string;
  userId: string;
  rolle: AufgabeMitarbeiterRolle;
  gueltigBis: string | null;
  user: { id: string; name: string };
}

export interface RueckmeldungView {
  id: string;
  text: string;
  statusEntscheidung: AufgabeStatus;
  autorId: string;
  zieltermin: string | null;
  zielschichtId: string | null;
  zielMitarbeiterId: string | null;
  grund: string | null;
  createdAt: string;
}

export interface ZeitbuchungView {
  id: string;
  aufgabeId: string;
  ausfuehrenderId: string;
  beginn: string;
  ende: string;
  dauerMinutenRoh: number;
  dauerMinuten5: number;
  gueltig: boolean;
  korrekturVonId: string | null;
  korrekturGrund: string | null;
  createdAt: string;
}

export interface IhAuftragView {
  id: string;
  sapAuftragsnummer: string;
  easyFlowTag: string | null;
  kurztext: string;
  langtextLokal: string | null;
  sapStatus: string | null;
  sapAbgeschlossen: boolean;
  offen: boolean;
  produktionsbereich: string | null;
  /** Angereicherte EasyFlow-Diagnosedaten (U-EF); SAP bleibt führend. */
  efStoerung: string | null;
  efUrsache: string | null;
  efKorrektur: string | null;
  efSynchronisiertAm: string | null;
}

export interface AufgabeView {
  id: string;
  aufgabenNummer: string;
  ihAuftragId: string;
  kurztext: string;
  beschreibung: string;
  prioritaet: Prioritaet;
  status: AufgabeStatus;
  ursprPlantermin: string | null;
  aktPlantermin: string | null;
  faelligkeit: string;
  tatsAbschluss: string | null;
  schichtId: string | null;
  fachbereichId: string;
  stornoGrund: string | null;
  wiedereroeffnetGrund: string | null;
  createdAt: string;
  updatedAt: string;
  ihAuftrag: IhAuftragView;
  fachbereich: Referenz;
  schicht: (Referenz & { startzeit: string; endzeit: string }) | null;
  mitarbeiter: AufgabeMitarbeiterView[];
  rueckmeldungen: RueckmeldungView[];
  zeitbuchungen: ZeitbuchungView[];
  /** Nur in „Meine Aufgaben" (offene Liste) gesetzt. */
  ueberfaellig?: boolean;
}

export interface MeineAufgabenResponse {
  offen: AufgabeView[];
  erledigt: AufgabeView[];
}

/** IH-Auftrag-Detail (Planung) inkl. Aufgaben und aggregierter Zeit. */
export interface IhAuftragDetail extends IhAuftragView {
  langtextLokal: string | null;
  fachbereich: Referenz | null;
  gewerk: Referenz | null;
  technischerPlatz: (Referenz & { code: string }) | null;
  /** Verantwortlicher Arbeitsplatz aus SAP (roh, z. B. „TS-EL-BG"). */
  verantwArbeitsplatz: string | null;
  /** Aus SAP übernommene Priorität (Vorbelegung für neue Aufgaben). */
  sapPrioritaet: Prioritaet | null;
  aufgaben: AufgabeView[];
  hatKonflikt: boolean;
  gebuchteMinuten: number;
}
