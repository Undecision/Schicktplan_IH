/**
 * Reine Zeit-Hilfen für Zeitbuchungen (Modul „Arbeitsplan").
 *
 * Grundsatz (Entscheidung D09): tatsächliche Zeitpunkte werden unverändert
 * gespeichert; die Dauer je Buchung wird kaufmännisch auf 5 Minuten gerundet.
 * Summen basieren auf den gerundeten Werten, Warnungen/Historie auf den Rohwerten.
 */

/** Rohdauer in ganzen Minuten zwischen zwei Zeitpunkten (kaufmännisch gerundet). */
export function dauerMinutenRoh(beginn: Date, ende: Date): number {
  const diffMs = ende.getTime() - beginn.getTime();
  return Math.round(diffMs / 60_000);
}

/** Kaufmännische Rundung auf das nächste Vielfache von 5 Minuten (D09). */
export function runde5(minuten: number): number {
  return Math.round(minuten / 5) * 5;
}

/** true, wenn sich zwei Zeitintervalle echt überschneiden (Berührung zählt nicht). */
export function intervalleUeberschneidenSich(
  aBeginn: Date,
  aEnde: Date,
  bBeginn: Date,
  bEnde: Date,
): boolean {
  return aBeginn.getTime() < bEnde.getTime() && bBeginn.getTime() < aEnde.getTime();
}
