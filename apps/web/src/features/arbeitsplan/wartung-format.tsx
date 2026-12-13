import type { WartungsereignisTypCode, WplBesetzung, WplStatusCode } from "@schichtbuch/shared";
import { WARTUNGSEREIGNIS_TYP_LABELS, WPL_STATUS_LABELS } from "@schichtbuch/shared";
import { cn } from "@/lib/utils";

/** Matrixfarben laut Pflichtenheft (AP-WR-002): P grün, S rot, W gelb, R blau, U grau. */
export const WPL_STATUS_KLASSEN: Record<WplStatusCode, string> = {
  P: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  S: "bg-red-500/20 text-red-800 dark:text-red-200",
  W: "bg-yellow-400/40 text-yellow-900 dark:bg-yellow-400/30 dark:text-yellow-100",
  R: "bg-blue-500/20 text-blue-800 dark:text-blue-200",
  U: "bg-zinc-500/20 text-zinc-800 dark:text-zinc-200",
};

const TYP_STATUS: Record<WartungsereignisTypCode, WplStatusCode> = {
  WARTUNG: "W",
  REPARATUR: "R",
  STILLSTAND: "S",
};

/** Farbiges Kürzel + Klartext – Status nie nur über Farbe (AP-NF-001). */
export function WplStatusChip({
  status,
  mitText = true,
}: {
  status: WplStatusCode;
  mitText?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold",
        WPL_STATUS_KLASSEN[status],
      )}
    >
      {status}
      {mitText && <span className="font-normal">{WPL_STATUS_LABELS[status]}</span>}
    </span>
  );
}

export function EreignisTypBadge({ typ }: { typ: WartungsereignisTypCode }) {
  const status = TYP_STATUS[typ];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold",
        WPL_STATUS_KLASSEN[status],
      )}
    >
      {status} · {WARTUNGSEREIGNIS_TYP_LABELS[typ]}
    </span>
  );
}

/** Wartungszeiten sind Werkszeiten – unabhängig von der Zeitzone des Geräts. */
const WERK = "Europe/Berlin";
const TAG = new Intl.DateTimeFormat("de-DE", {
  timeZone: WERK,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const TAG_KURZ = new Intl.DateTimeFormat("de-DE", {
  timeZone: WERK,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});
const UHR = new Intl.DateTimeFormat("de-DE", {
  timeZone: WERK,
  hour: "2-digit",
  minute: "2-digit",
});
const TAG_SCHLUESSEL = new Intl.DateTimeFormat("en-CA", { timeZone: WERK });

/** „Di., 15.12.2026 06:00–14:00" bzw. „Di., 15.12. 22:00 – Mi., 16.12. 06:00". */
export function formatZeitraum(beginn: string, ende: string): string {
  const b = new Date(beginn);
  const e = new Date(ende);
  const gleicherTag = TAG_SCHLUESSEL.format(b) === TAG_SCHLUESSEL.format(new Date(e.getTime() - 1));
  if (gleicherTag) return `${TAG.format(b)} ${UHR.format(b)}–${UHR.format(e)}`;
  return `${TAG_KURZ.format(b)} ${UHR.format(b)} – ${TAG_KURZ.format(e)} ${UHR.format(e)}`;
}

const ZEITPUNKT = new Intl.DateTimeFormat("de-DE", {
  timeZone: WERK,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** „05.01.2027, 06:00" in Werkszeit. */
export function formatWerkszeit(iso: string): string {
  return ZEITPUNKT.format(new Date(iso));
}

/** „Di., 15.12.2026" in Werkszeit. */
export function formatTag(iso: string): string {
  return TAG.format(new Date(iso));
}

/** „Mo 14.12." für Matrixköpfe (Datum YYYY-MM-DD, zeitzonenneutral). */
export function formatMatrixTag(datum: string): { wochentag: string; datum: string } {
  const d = new Date(`${datum}T12:00:00`);
  return {
    wochentag: new Intl.DateTimeFormat("de-DE", { weekday: "short" }).format(d),
    datum: new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" }).format(d),
  };
}

/** Heutiges Datum im Werk (YYYY-MM-DD). */
export function heute(): string {
  return TAG_SCHLUESSEL.format(new Date()); // en-CA liefert YYYY-MM-DD
}

/** Datum um n Tage verschieben (YYYY-MM-DD). */
export function verschiebeTage(datum: string, tage: number): string {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10);
}

const SCHICHT_NAME = { F: "Früh", S: "Spät", N: "Nacht" } as const;

/** „Früh A" bzw. über mehrere Tage „15.12. Spät C, 16.12. Früh A"; leer → null. */
export function schichtgruppenText(besetzung: WplBesetzung[]): string | null {
  if (besetzung.length === 0) return null;
  const mehrereTage = new Set(besetzung.map((b) => b.datum)).size > 1;
  return besetzung
    .map(
      (b) =>
        `${mehrereTage ? `${b.datum.slice(8, 10)}.${b.datum.slice(5, 7)}. ` : ""}${SCHICHT_NAME[b.schicht]} ${b.gruppe}`,
    )
    .join(", ");
}
