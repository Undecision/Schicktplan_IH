import { randomUUID } from "node:crypto";

export interface EmlAnhang {
  dateiname: string;
  mime: string;
  inhalt: Buffer;
}

export interface EmlEntwurf {
  an: string[];
  cc: string[];
  betreff: string;
  text: string;
  anhang: EmlAnhang;
}

const CRLF = "\r\n";

/** Zeilenumbrüche aus Header-Werten entfernen (Header-Injection). */
const headerSicher = (wert: string) => wert.replace(/[\r\n]+/g, " ").trim();

/** RFC 2047 „encoded word" für Nicht-ASCII-Header (z. B. Umlaute im Betreff). */
function kodiereHeader(wert: string): string {
  const sicher = headerSicher(wert);
  return /^[\x20-\x7e]*$/.test(sicher)
    ? sicher
    : `=?UTF-8?B?${Buffer.from(sicher, "utf8").toString("base64")}?=`;
}

/** Base64 in 76-Zeichen-Zeilen (RFC 2045). */
const base64Zeilen = (b: Buffer) =>
  b
    .toString("base64")
    .replace(/.{1,76}/g, (z) => z + CRLF)
    .trimEnd();

/** Dateiname ASCII-sicher (Umlaute transliteriert, Rest durch „_"). */
export function sichererDateiname(name: string): string {
  return name
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae")
    .replace(/Ö/g, "Oe")
    .replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9._-]+/g, "_");
}

/**
 * Baut einen E-Mail-Entwurf als .eml (RFC 5322/MIME) mit Anhang. „X-Unsent: 1"
 * lässt Outlook die Datei als neue, bearbeitbare Nachricht öffnen – es wird
 * nichts automatisch versendet (E12, AT-48).
 */
export function baueEml(e: EmlEntwurf): Buffer {
  const grenze = `----=_Schichtbuch_${randomUUID()}`;
  const dateiname = sichererDateiname(e.anhang.dateiname);
  const kopf = [
    "X-Unsent: 1",
    `To: ${e.an.map(headerSicher).join(", ")}`,
    ...(e.cc.length ? [`Cc: ${e.cc.map(headerSicher).join(", ")}`] : []),
    `Subject: ${kodiereHeader(e.betreff)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${grenze}"`,
  ];
  const teile = [
    `--${grenze}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Zeilen(Buffer.from(e.text.replace(/\r?\n/g, CRLF), "utf8")),
    `--${grenze}`,
    `Content-Type: ${headerSicher(e.anhang.mime)}; name="${dateiname}"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="${dateiname}"`,
    "",
    base64Zeilen(e.anhang.inhalt),
    `--${grenze}--`,
    "",
  ];
  return Buffer.from([...kopf, "", ...teile].join(CRLF), "utf8");
}
