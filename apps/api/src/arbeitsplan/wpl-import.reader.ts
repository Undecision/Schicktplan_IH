import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import type { Zellwert } from "./wpl-import.parser";

/** Bevorzugtes Arbeitsblatt des Wochenplans. */
const BLATT_NAME = /fertigungsplan/i;

/**
 * Liest das Wochenplan-Arbeitsblatt einer .xlsx/.xlsm-Datei im Streaming-Modus
 * (Makros werden nicht ausgeführt, Formeln liefern ihren gespeicherten Wert).
 * Liefert die Zeilen 0-basiert (Index = Excel-Zeile − 1). Ohne Blatt
 * „Fertigungsplan" wird das erste Arbeitsblatt verwendet.
 */
export async function leseWplArbeitsblatt(
  buffer: Buffer,
): Promise<{ blatt: string; zeilen: Zellwert[][] }> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(buffer), {
    worksheets: "emit",
    sharedStrings: "cache",
    styles: "ignore",
    hyperlinks: "ignore",
    entries: "ignore",
  });

  let treffer: { blatt: string; zeilen: Zellwert[][] } | null = null;
  let erstes: { blatt: string; zeilen: Zellwert[][] } | null = null;

  for await (const ws of reader) {
    const name = (ws as unknown as { name?: string }).name ?? "";
    const sammeln = !treffer && (BLATT_NAME.test(name) || !erstes);
    const zeilen: Zellwert[][] = [];
    for await (const row of ws) {
      if (!sammeln) continue; // Blatt dennoch vollständig lesen (Stream leeren)
      const werte = row.values as unknown[];
      zeilen[row.number - 1] = Array.from(werte.slice(1), normalisiere);
    }
    if (!sammeln) continue;
    const ergebnis = { blatt: name, zeilen: Array.from(zeilen, (z) => z ?? []) };
    if (BLATT_NAME.test(name)) treffer = ergebnis;
    else if (!erstes) erstes = ergebnis;
  }

  const gewaehlt = treffer ?? erstes;
  if (!gewaehlt) throw new Error("Die Datei enthält kein Arbeitsblatt.");
  return gewaehlt;
}

/** ExcelJS-Zellwert → einfacher Wert (Formel → Ergebnis, RichText → Text). */
export function normalisiere(v: unknown): Zellwert {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return normalisiere(o.result);
    if ("formula" in o || "sharedFormula" in o) return null;
    if (Array.isArray(o.richText)) {
      return (o.richText as { text?: string }[]).map((t) => t.text ?? "").join("");
    }
    if ("text" in o) return String(o.text);
    if ("error" in o) return null;
  }
  return null;
}
