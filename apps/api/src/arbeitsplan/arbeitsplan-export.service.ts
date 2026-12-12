import { Injectable } from "@nestjs/common";
import ExcelJS from "exceljs";
import {
  AUFGABE_STATUS_LABELS,
  type AufgabeStatus,
  type IhAuftragListItem,
  type RueckmeldungUebersichtItem,
  type ZeitbuchungExportItem,
} from "@schichtbuch/shared";

const DATUM_ZEIT = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function fmt(iso: string): string {
  return DATUM_ZEIT.format(new Date(iso));
}

function dauer(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

interface Tabelle {
  titel: string;
  kopf: string[];
  zeilen: (string | number)[][];
}

/**
 * Exporte des Moduls „Arbeitsplan" (D08) als XLSX bzw. PDF-HTML. Die Services
 * liefern die Rohdaten; diese Klasse übernimmt ausschließlich die Formatierung.
 */
@Injectable()
export class ArbeitsplanExportService {
  planungTabelle(items: IhAuftragListItem[]): Tabelle {
    return {
      titel: "Planung – IH-Aufträge",
      kopf: [
        "SAP-Auftrag",
        "EasyFlow-TAG",
        "Kurztext",
        "Fachbereich",
        "SAP-Status",
        "SAP abgeschl.",
        "Aufgaben",
        "davon offen",
        "Konflikt",
      ],
      zeilen: items.map((i) => [
        i.sapAuftragsnummer,
        i.easyFlowTag ?? "",
        i.kurztext,
        i.fachbereichName ?? "",
        i.sapStatus ?? "",
        i.sapAbgeschlossen ? "Ja" : "Nein",
        i.anzahlAufgaben,
        i.anzahlOffeneAufgaben,
        i.hatKonflikt ? "Ja" : "",
      ]),
    };
  }

  rueckmeldungenTabelle(items: RueckmeldungUebersichtItem[]): Tabelle {
    return {
      titel: "Rückmeldungen",
      kopf: [
        "Zeitpunkt",
        "Aufgabe",
        "SAP-Auftrag",
        "Status",
        "Autor",
        "Zielschicht",
        "Text",
        "Grund",
      ],
      zeilen: items.map((i) => [
        fmt(i.createdAt),
        `${i.aufgabenNummer} · ${i.aufgabeKurztext}`,
        i.sapAuftragsnummer,
        AUFGABE_STATUS_LABELS[i.statusEntscheidung as AufgabeStatus],
        i.autorName,
        i.zielschichtName ?? "",
        i.text,
        i.grund ?? "",
      ]),
    };
  }

  zeitbuchungenTabelle(items: ZeitbuchungExportItem[]): Tabelle {
    const summe = items.reduce((s, i) => s + i.dauerMinuten5, 0);
    return {
      titel: `Zeitbuchungen (Summe: ${dauer(summe)})`,
      kopf: ["Aufgabe", "SAP-Auftrag", "Mitarbeiter", "Beginn", "Ende", "Dauer"],
      zeilen: items.map((i) => [
        `${i.aufgabenNummer} · ${i.aufgabeKurztext}`,
        i.sapAuftragsnummer,
        i.ausfuehrenderName,
        fmt(i.beginn),
        fmt(i.ende),
        dauer(i.dauerMinuten5),
      ]),
    };
  }

  async toXlsx(tabelle: Tabelle): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = "Schichtbuch – Arbeitsplan";
    wb.created = new Date();
    const ws = wb.addWorksheet(tabelle.titel.slice(0, 31));
    ws.columns = tabelle.kopf.map(() => ({ width: 22 }));

    const titelRow = ws.addRow([tabelle.titel]);
    titelRow.font = { size: 14, bold: true, color: { argb: "FF1E3A5F" } };
    ws.addRow([`Erzeugt: ${fmt(new Date().toISOString())}`]);
    ws.addRow([]);

    const kopfRow = ws.addRow(tabelle.kopf);
    kopfRow.font = { bold: true };
    kopfRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F3F7" } };
    });
    for (const zeile of tabelle.zeilen) ws.addRow(zeile);

    const out = await wb.xlsx.writeBuffer();
    return Buffer.from(out);
  }

  toHtml(tabelle: Tabelle): string {
    const esc = (v: string | number) =>
      String(v).replace(/[&<>"]/g, (c) =>
        c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
      );
    const kopf = tabelle.kopf.map((k) => `<th>${esc(k)}</th>`).join("");
    const zeilen = tabelle.zeilen
      .map((z) => `<tr>${z.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
      .join("");
    return `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
      body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#1a1a1a;margin:24px;}
      h1{font-size:18px;color:#1E3A5F;margin:0 0 4px;}
      .meta{color:#666;margin-bottom:16px;}
      table{width:100%;border-collapse:collapse;}
      th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top;}
      th{background:#F0F3F7;}
      tr:nth-child(even) td{background:#fafbfc;}
    </style></head><body>
      <h1>${esc(tabelle.titel)}</h1>
      <div class="meta">Erzeugt: ${esc(fmt(new Date().toISOString()))} · ${tabelle.zeilen.length} Einträge</div>
      <table><thead><tr>${kopf}</tr></thead><tbody>${zeilen}</tbody></table>
    </body></html>`;
  }
}
