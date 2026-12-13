/** Zeitzone des Werks – Schichtzeiten sind lokale Uhrzeiten. */
export const WERK_ZEITZONE = "Europe/Berlin";

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: WERK_ZEITZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Abstand der Werkszeit zu UTC in Minuten für einen Zeitpunkt (Sommerzeit-fest). */
function offsetMinuten(zeitpunkt: Date): number {
  const teile = Object.fromEntries(
    formatter.formatToParts(zeitpunkt).map((p) => [p.type, p.value]),
  );
  const alsUtc = Date.UTC(
    Number(teile.year),
    Number(teile.month) - 1,
    Number(teile.day),
    Number(teile.hour),
    Number(teile.minute),
  );
  return Math.round((alsUtc - zeitpunkt.getTime()) / 60_000);
}

/**
 * Lokales Datum + Uhrzeit (Werkszeit) → UTC-Zeitpunkt.
 * @param datum YYYY-MM-DD
 * @param zeit HH:MM
 * @param plusTage z. B. 1 für das Ende einer Nachtschicht am Folgetag
 */
export function werkszeitZuUtc(datum: string, zeit: string, plusTage = 0): Date {
  const [j, m, t] = datum.split("-").map(Number) as [number, number, number];
  const [h, min] = zeit.split(":").map(Number) as [number, number];
  const naiv = Date.UTC(j, m - 1, t + plusTage, h, min);
  // Zweimal korrigieren, damit Zeitpunkte nahe der Umstellung korrekt landen.
  let utc = naiv - offsetMinuten(new Date(naiv)) * 60_000;
  utc = naiv - offsetMinuten(new Date(utc)) * 60_000;
  return new Date(utc);
}

/** UTC-Zeitpunkt → lokales Datum (YYYY-MM-DD) in Werkszeit. */
export function werksDatum(zeitpunkt: Date): string {
  const teile = Object.fromEntries(
    formatter.formatToParts(zeitpunkt).map((p) => [p.type, p.value]),
  );
  return `${teile.year}-${teile.month}-${teile.day}`;
}
