import { baueEml, sichererDateiname } from "./eml";
import {
  SYSTEM_VORLAGE_HTML,
  bereinigeVorlage,
  findePlatzhalter,
  fuelleVorlage,
} from "./wartungsuebergabe.vorlage";

describe("E-Mail-Entwurf (.eml, E12)", () => {
  const pdf = Buffer.from("%PDF-1.4 Testinhalt");
  const eml = baueEml({
    an: ["meister@werk.de", "prod@werk.de"],
    cc: ["leitung@werk.de"],
    betreff: "Übergabe Wartung 7181 – Di., 15.12.2026",
    text: "Hallo zusammen,\nanbei das Protokoll.",
    anhang: { dateiname: "Wartungsübergabe 7181.pdf", mime: "application/pdf", inhalt: pdf },
  }).toString("utf8");

  it("ist als unversendeter Entwurf gekennzeichnet und adressiert", () => {
    expect(eml).toMatch(/^X-Unsent: 1\r\n/);
    expect(eml).toContain("To: meister@werk.de, prod@werk.de\r\n");
    expect(eml).toContain("Cc: leitung@werk.de\r\n");
  });

  it("kodiert Umlaute im Betreff (RFC 2047) und im Text (UTF-8/base64)", () => {
    const betreff = /Subject: =\?UTF-8\?B\?([^?]+)\?=/.exec(eml)?.[1];
    expect(Buffer.from(betreff!, "base64").toString("utf8")).toBe(
      "Übergabe Wartung 7181 – Di., 15.12.2026",
    );
    expect(eml).toContain("Content-Type: text/plain; charset=UTF-8");
  });

  it("hängt das PDF base64-kodiert mit ASCII-sicherem Namen an", () => {
    expect(eml).toContain('Content-Disposition: attachment; filename="Wartungsuebergabe_7181.pdf"');
    expect(eml).toContain(pdf.toString("base64"));
    expect(eml.trimEnd()).toMatch(/--\r?$|--$/);
  });

  it("verhindert Header-Injection über Adressen", () => {
    const boese = baueEml({
      an: ["a@werk.de\r\nBcc: angreifer@x.de"],
      cc: [],
      betreff: "Test\r\nBcc: x@y.de",
      text: "",
      anhang: { dateiname: "a.pdf", mime: "application/pdf", inhalt: pdf },
    }).toString("utf8");
    expect(boese).not.toMatch(/\r\nBcc:/);
  });

  it("transliteriert Dateinamen", () => {
    expect(sichererDateiname("Übergabe Größe/Prüfung.pdf")).toBe("Uebergabe_Groesse_Pruefung.pdf");
  });
});

describe("Übergabe-Vorlagen", () => {
  it("füllt Platzhalter, unbekannte werden leer", () => {
    expect(
      fuelleVorlage("<b>{{ anlage.kennung }}</b>{{gibt.es_nicht}}", { "anlage.kennung": "7181" }),
    ).toBe("<b>7181</b>");
  });

  it("findet die Platzhalter der Systemvorlage", () => {
    const p = findePlatzhalter(SYSTEM_VORLAGE_HTML);
    expect(p).toEqual(
      expect.arrayContaining(["anlage.kennung", "aufgaben.tabelle", "uebergabe.sicherheit"]),
    );
  });

  it("entfernt aktive Inhalte aus nutzergepflegten Vorlagen", () => {
    const sauber = bereinigeVorlage(`
      <p onclick="alert(1)">Text {{anlage.kennung}}</p>
      <script>fetch("http://intern")</script>
      <iframe src="http://intern"></iframe>
      <img src="x" onerror="alert(1)">
      <a href="javascript:alert(1)">x</a>
      <link rel="stylesheet" href="http://intern/x.css">
      <meta http-equiv="refresh" content="0;url=http://intern">`);
    expect(sauber).not.toMatch(/<script|<iframe|onclick|onerror|javascript:|<link|http-equiv/i);
    expect(sauber).toContain("{{anlage.kennung}}");
  });
});
