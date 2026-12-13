import { Prioritaet } from "@schichtbuch/shared";
import {
  extrahiereTag,
  mappePrioritaet,
  parseDeDatum,
  parseDeZahl,
  parseSapExport,
} from "./sap-import.parser";

// Ausschnitt echter SAP-Ausleitung (U01), inkl. Kopf-/Trenn-/Summenzeilen.
const BEISPIEL = [
  "11.12.2026                          Dynamische Listenausgabe                          1",
  "-------------------------------------------------------------",
  "|   Erf.datum |Kostenst.|TechnPlatz|Auftrag  |TechnPlatzBezeichng |Kurztext |Erfasser|Systemstatus |Bezeichnung |VerArbPl.|  GesSumIst|Währ.|Meldung |Equipment|Baugrp.|Art |BezDatum  |BezZeit |LT|P|",
  "-------------------------------------------------------------",
  "|   13.08.2026|7115     |7115      |101293696|Breitstanze 7115    |TAG 191934: Motorschutz ausgelöst|WAS     |TABG TRÜC ABRV KKMP VOKL|Randstreifenabsaugung 7115|TS-EL    |     72,39 |EUR  |10983997|20002008 |       |PM01|13.08.2026|04:18:03|E |3|",
  "|   13.08.2026|7129     |7123      |101293757|AFK 7123            |Die Sikoanzeigen der an der Maschinen se|DE12911 |FREI ABRV KKMP VOKL|                    |TS-EL    |      0,00 |EUR  |        |         |       |PM04|13.08.2026|23:59:59|D | |",
  "|   14.09.2026|7160     |7161      |101300327|Druckmaschine 7161  |Speicher Bahnlauf n.i.O.Austausch Kugelg|DE11454 |FREI TRÜC ABRV KKMP VOKL WABE|Speicher 7161|TS-ME    | 22.843,42 |EUR  |        |20001920 |       |PM04|14.09.2026|23:59:59|D |1|",
  "|   17.09.2026|7181     |7181      |101301322|Beschichtungsanlage 7181|TAG 0:          |WAS     |TABG ABRV KKMP VOKL|                    |TS-EL    |      0,00 |EUR  |        |         |       |PM04|17.09.2026|17:23:04|E |3|",
  "|   13.08.2026|7129     |7123      |101293875|AFK 7123            |TAG:192106 Schälwerk Nr.21 überholen|WAS     |TABG TRÜC ABRV KKMP VOKL|                    |TS-ME    |    325,76 |EUR  |10984297|         |       |PM04|17.08.2026|04:53:28|E |1|",
  "-------------------------------------------------------------",
  "|  *          |         |          |         |                    |                    |        |            |                    |         |997.613,99 |EUR  |        |         |       |    |          |        |  | |",
].join("\n");

describe("SAP-Import – Parser (U01)", () => {
  const result = parseSapExport(BEISPIEL);

  it("verwertet nur echte Auftragszeilen und überspringt Kopf/Trenn/Summe", () => {
    expect(result.zeilen).toHaveLength(5);
    expect(result.fehler).toHaveLength(0);
    expect(result.uebersprungen).toBeGreaterThanOrEqual(5);
  });

  it("liest Kernfelder korrekt", () => {
    const z = result.zeilen[0];
    expect(z.sapAuftragsnummer).toBe("101293696");
    expect(z.technischerPlatzCodeRoh).toBe("7115");
    expect(z.sapStatus).toContain("TABG");
    expect(z.sapAbgeschlossen).toBe(true);
    expect(z.sapErstellungsdatum?.toISOString().slice(0, 10)).toBe("2026-08-13");
    expect(z.kostenGesamt).toBe(72.39);
    expect(z.prioritaet).toBe(Prioritaet.NORMAL); // P=3
  });

  it("extrahiert die 6-stellige EasyFlow-TAG aus dem Kurztext", () => {
    expect(result.zeilen[0].easyFlowTag).toBe("191934"); // „TAG 191934: …"
    expect(result.zeilen[4].easyFlowTag).toBe("192106"); // „TAG:192106 …"
    expect(result.zeilen[1].easyFlowTag).toBeNull(); // kein TAG im Text
    expect(result.zeilen[3].easyFlowTag).toBeNull(); // „TAG 0:" ist Platzhalter
  });

  it("FREI/EROF gelten als offen, TABG als abgeschlossen", () => {
    expect(result.zeilen[1].sapAbgeschlossen).toBe(false); // FREI
    expect(result.zeilen[2].sapAbgeschlossen).toBe(false); // FREI … WABE
  });

  it("parst deutsche Zahlen und Priorität", () => {
    expect(result.zeilen[2].kostenGesamt).toBe(22843.42);
    expect(result.zeilen[2].prioritaet).toBe(Prioritaet.KRITISCH); // P=1
    expect(result.zeilen[4].prioritaet).toBe(Prioritaet.KRITISCH); // P=1
  });

  it("Hilfsfunktionen", () => {
    expect(parseDeZahl("1.375,41")).toBe(1375.41);
    expect(parseDeZahl("")).toBeNull();
    expect(parseDeDatum("05.10.2026")?.toISOString().slice(0, 10)).toBe("2026-10-05");
    expect(parseDeDatum("x")).toBeNull();
    expect(extrahiereTag("TAG 165129: Kabel")).toBe("165129");
    expect(extrahiereTag("DSP: ohne tag")).toBeNull();
    expect(mappePrioritaet("2")).toBe(Prioritaet.HOCH);
    expect(mappePrioritaet("")).toBe(Prioritaet.NORMAL);
  });
});
