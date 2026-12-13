import type { WartungsereignisDetail, WartungsuebergabeDaten } from "@schichtbuch/shared";
import { WARTUNGSEREIGNIS_TYP_LABELS } from "@schichtbuch/shared";
import { WERK_ZEITZONE } from "./wpl-zeit";

/** HTML-Escaping für Platzhalterwerte (kein Layoutbruch, kein Markup aus Freitext). */
export function esc(wert: string | null | undefined): string {
  if (!wert) return "";
  return wert
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const mehrzeilig = (wert: string | null | undefined) => esc(wert).replace(/\n/g, "<br/>");

const DATUM_ZEIT = new Intl.DateTimeFormat("de-DE", {
  timeZone: WERK_ZEITZONE,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const UHR = new Intl.DateTimeFormat("de-DE", {
  timeZone: WERK_ZEITZONE,
  hour: "2-digit",
  minute: "2-digit",
});
const TAG_SCHLUESSEL = new Intl.DateTimeFormat("en-CA", { timeZone: WERK_ZEITZONE });

export const formatWerkszeit = (iso: string) => DATUM_ZEIT.format(new Date(iso));

const PLATZHALTER = /\{\{\s*([a-z_.]+)\s*\}\}/gi;

/** Alle in einer Vorlage verwendeten Platzhalter (für Anzeige/Prüfung). */
export function findePlatzhalter(html: string): string[] {
  return [...new Set([...html.matchAll(PLATZHALTER)].map((m) => m[1]!.toLowerCase()))].sort();
}

/**
 * Entfernt aktive Inhalte aus einer nutzergepflegten Vorlage (Skripte,
 * eingebettete Objekte, externe Ressourcen, Event-Handler). Ergänzt den
 * isolierten PDF-Modus (kein JS, kein Netz) als zweite Schutzschicht.
 */
export function bereinigeVorlage(html: string): string {
  return html
    .replace(
      /<\s*(script|iframe|object|embed|frame|frameset|applet|base)\b[\s\S]*?(<\s*\/\s*\1\s*>|\/?>)/gi,
      "",
    )
    .replace(/<\s*link\b[^>]*>/gi, "")
    .replace(/<\s*meta\b[^>]*http-equiv[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src|action)\s*=\s*("|')\s*(javascript|vbscript):[^"']*\2/gi, "$1=$2#$2");
}

export interface VorlagenKontext {
  appName: string;
  protokollId: string;
  erstelltAm: Date;
  erstelltVon: string;
  ereignis: WartungsereignisDetail;
  uebergabe: WartungsuebergabeDaten;
  verteiler: { an: string[]; cc: string[] };
}

function aufgabenTabelle(e: WartungsereignisDetail): string {
  if (e.aufgabenImZeitraum.length === 0) {
    return '<p class="leer">Keine Aufgaben mit Plantermin im Zeitraum.</p>';
  }
  const zeilen = e.aufgabenImZeitraum
    .map(
      (a) => `<tr>
  <td>${esc(a.aufgabenNummer)}</td>
  <td>${esc(a.kurztext)}</td>
  <td>${esc(a.sapAuftragsnummer)}</td>
  <td>${esc(a.hauptverantwortlicher ?? "–")}</td>
  <td class="haken">☐</td>
</tr>`,
    )
    .join("");
  return `<table class="aufgaben">
<thead><tr><th>Nr.</th><th>Aufgabe</th><th>IH-Auftrag</th><th>Verantwortlich</th><th>erledigt</th></tr></thead>
<tbody>${zeilen}</tbody></table>`;
}

const SCHICHT_NAME = { F: "Früh", S: "Spät", N: "Nacht" } as const;

/** „Früh A" bzw. über mehrere Tage „15.12. Spät C, 15.12. Nacht B, 16.12. Früh A". */
export function schichtgruppenText(e: Pick<WartungsereignisDetail, "besetzung">): string {
  if (e.besetzung.length === 0) return "–";
  const mehrereTage = new Set(e.besetzung.map((b) => b.datum)).size > 1;
  return e.besetzung
    .map((b) => {
      const tag = mehrereTage ? `${b.datum.slice(8, 10)}.${b.datum.slice(5, 7)}. ` : "";
      return `${tag}${SCHICHT_NAME[b.schicht]} ${b.gruppe}`;
    })
    .join(", ");
}

/** Platzhalterwerte (bereits HTML-sicher) für ein Protokoll. */
export function baueWerte(k: VorlagenKontext): Record<string, string> {
  const e = k.ereignis;
  const b = new Date(e.beginn);
  const ende = new Date(e.ende);
  const gleicherTag =
    TAG_SCHLUESSEL.format(b) === TAG_SCHLUESSEL.format(new Date(ende.getTime() - 1));
  const zeitraum = gleicherTag
    ? `${DATUM_ZEIT.format(b)}–${UHR.format(ende)}`
    : `${DATUM_ZEIT.format(b)} – ${DATUM_ZEIT.format(ende)}`;
  return {
    "app.name": esc(k.appName),
    "protokoll.nummer": esc(k.protokollId.slice(0, 8).toUpperCase()),
    "protokoll.erstellt_am": esc(DATUM_ZEIT.format(k.erstelltAm)),
    "protokoll.erstellt_von": esc(k.erstelltVon),
    "anlage.kennung": esc(e.anlageKennung),
    "anlage.bezeichnung": esc(e.anlageBezeichnung),
    "anlage.titel": esc(
      e.anlageBezeichnung && e.anlageBezeichnung !== e.anlageKennung
        ? `${e.anlageKennung} – ${e.anlageBezeichnung}`
        : e.anlageKennung,
    ),
    "anlage.produktionsbereich": esc(e.anlageProduktionsbereich ?? "–"),
    "anlage.plaetze": esc(
      e.technischePlaetze.length
        ? e.technischePlaetze.map((p) => `${p.code} ${p.bezeichnung}`).join(", ")
        : "–",
    ),
    "ereignis.typ": esc(WARTUNGSEREIGNIS_TYP_LABELS[e.typ]),
    "ereignis.zeitraum": esc(zeitraum),
    "ereignis.text": mehrzeilig(e.text ?? "–"),
    "ereignis.schichtgruppe": esc(schichtgruppenText(e)),
    "aufgaben.tabelle": aufgabenTabelle(e),
    "aufgaben.anzahl": String(e.aufgabenImZeitraum.length),
    "uebergabe.zeitpunkt": esc(formatWerkszeit(k.uebergabe.zeitpunkt)),
    "uebergabe.uebergeben_von": esc(k.uebergabe.uebergebenVon),
    "uebergabe.uebernommen_von": esc(k.uebergabe.uebernommenVon),
    "uebergabe.sicherheit": mehrzeilig(k.uebergabe.sicherheit ?? "–"),
    "uebergabe.bemerkung": mehrzeilig(k.uebergabe.bemerkung ?? "–"),
    "verteiler.an": esc(k.verteiler.an.join(", ") || "–"),
    "verteiler.cc": esc(k.verteiler.cc.join(", ") || "–"),
  };
}

/** Ersetzt {{platzhalter}}; unbekannte werden leer ersetzt. */
export function fuelleVorlage(html: string, werte: Record<string, string>): string {
  return html.replace(
    PLATZHALTER,
    (_, schluessel: string) => werte[schluessel.toLowerCase()] ?? "",
  );
}

/**
 * Eingebaute Standardvorlage (A4, druck- und unterschriftsfähig). Gilt, solange
 * keine eigene Vorlage als Standard bzw. für die Anlage hinterlegt ist.
 */
export const SYSTEM_VORLAGE_HTML = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 16mm 15mm 20mm 15mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; line-height: 1.45; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #1e3a5f; padding-bottom: 8px; margin-bottom: 12px; }
  header .titel { font-size: 18px; font-weight: 700; color: #1e3a5f; }
  header .meta { text-align: right; font-size: 10px; color: #444; }
  .kopf { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 10px; margin-bottom: 12px; }
  .zelle { border: 1px solid #ccc; border-radius: 4px; padding: 5px 8px; }
  .label { font-size: 9px; text-transform: uppercase; color: #666; letter-spacing: .04em; }
  .wert { font-size: 12px; font-weight: 600; }
  section { margin-bottom: 12px; break-inside: avoid; }
  h2 { font-size: 12px; color: #1e3a5f; border-bottom: 1px solid #ddd; padding-bottom: 3px; margin: 0 0 6px; }
  table.aufgaben { width: 100%; border-collapse: collapse; }
  table.aufgaben th, table.aufgaben td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
  table.aufgaben th { background: #f1f4f8; font-size: 10px; }
  td.haken { text-align: center; width: 50px; }
  .leer { color: #888; }
  .raster { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; }
  .feld .label { margin-bottom: 2px; }
  .linie { border-bottom: 1px solid #333; min-height: 22px; }
  .gross { min-height: 54px; }
  .sig { margin-top: 26px; border-top: 1px solid #333; padding-top: 3px; font-size: 10px; color: #444; }
  footer { position: fixed; bottom: 7mm; left: 0; right: 0; text-align: center; font-size: 9px; color: #888; }
</style>
</head>
<body>
  <header>
    <div>
      <div class="titel">Übergabeprotokoll {{ereignis.typ}} · {{anlage.kennung}}</div>
      <div>{{app.name}} · Instandhaltung</div>
    </div>
    <div class="meta">Protokoll {{protokoll.nummer}}<br/>erstellt {{protokoll.erstellt_am}}<br/>von {{protokoll.erstellt_von}}</div>
  </header>

  <div class="kopf">
    <div class="zelle"><div class="label">Anlage</div><div class="wert">{{anlage.titel}}</div></div>
    <div class="zelle"><div class="label">Zeitraum laut Wochenplan</div><div class="wert">{{ereignis.zeitraum}}</div><div class="label" style="margin-top:3px">Anwesende Schicht: {{ereignis.schichtgruppe}}</div></div>
    <div class="zelle"><div class="label">Produktionsbereich</div><div class="wert">{{anlage.produktionsbereich}}</div></div>
  </div>

  <section>
    <h2>Geplante Arbeiten (Wochenplan)</h2>
    <div>{{ereignis.text}}</div>
    <div class="leer" style="margin-top:4px">Technische Plätze: {{anlage.plaetze}}</div>
  </section>

  <section>
    <h2>Aufgaben im Zeitraum ({{aufgaben.anzahl}})</h2>
    {{aufgaben.tabelle}}
  </section>

  <section>
    <h2>Übergabe an die Instandhaltung</h2>
    <div class="raster">
      <div class="feld"><div class="label">Zeitpunkt</div><div class="linie">{{uebergabe.zeitpunkt}}</div></div>
      <div class="feld"><div class="label">Freischaltung / Sicherungsmaßnahmen</div><div class="linie">{{uebergabe.sicherheit}}</div></div>
      <div class="feld"><div class="label">Übergeben von (Produktion)</div><div class="linie">{{uebergabe.uebergeben_von}}</div><div class="sig">Unterschrift</div></div>
      <div class="feld"><div class="label">Übernommen von (Instandhaltung)</div><div class="linie">{{uebergabe.uebernommen_von}}</div><div class="sig">Unterschrift</div></div>
    </div>
    <div class="feld" style="margin-top:8px"><div class="label">Bemerkung</div><div>{{uebergabe.bemerkung}}</div></div>
  </section>

  <section>
    <h2>Rückgabe an die Produktion</h2>
    <div class="raster">
      <div class="feld"><div class="label">Zeitpunkt</div><div class="linie"></div></div>
      <div class="feld"><div class="label">Anlage freigegeben</div><div class="linie">☐ ja &nbsp;&nbsp; ☐ nein</div></div>
    </div>
    <div class="feld" style="margin-top:8px"><div class="label">Durchgeführte Arbeiten / offene Punkte</div><div class="linie gross"></div></div>
    <div class="raster" style="margin-top:8px">
      <div class="feld"><div class="label">Zurückgegeben von (Instandhaltung)</div><div class="linie"></div><div class="sig">Unterschrift</div></div>
      <div class="feld"><div class="label">Übernommen von (Produktion)</div><div class="linie"></div><div class="sig">Unterschrift</div></div>
    </div>
  </section>

  <footer>Verteiler: {{verteiler.an}} · CC: {{verteiler.cc}}</footer>
</body>
</html>`;
