/** Formatierungs-Helfer für das Modul „Arbeitsplan". */

const DATUM = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const DATUM_ZEIT = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const ZEIT = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

export function formatDatum(iso: string | null | undefined): string {
  if (!iso) return "–";
  return DATUM.format(new Date(iso));
}

export function formatDatumZeit(iso: string | null | undefined): string {
  if (!iso) return "–";
  return DATUM_ZEIT.format(new Date(iso));
}

export function formatZeit(iso: string | null | undefined): string {
  if (!iso) return "–";
  return ZEIT.format(new Date(iso));
}

/** Minuten als „1 h 30 min" bzw. „45 min". */
export function formatDauer(minuten: number): string {
  const h = Math.floor(minuten / 60);
  const m = minuten % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** Heutiges Datum als YYYY-MM-DD in lokaler Zeit (für Date-Inputs / Tagesübersicht). */
export function heuteIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Date-Objekt → Wert für <input type="datetime-local"> (lokale Zeit, ohne Sekunden). */
export function toDatetimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
