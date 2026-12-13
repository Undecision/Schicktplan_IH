import { alsIsoDatum, bildeEreignisse, parseWpl, type Zellwert } from "./wpl-import.parser";
import { werkszeitZuUtc } from "./wpl-zeit";
import { nachReihenfolge } from "./wartung.service";

/** Excel-Seriennummer für ein ISO-Datum. */
const serial = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25569;

/**
 * Baut ein Mini-Blatt im Layout des Original-Fertigungsplans:
 * A=Zeitstempel, D=Schicht, E=Datum, F=Schichtgruppe,
 * H/I/J = p1/Zahl/„7181", K/L/M = p2/Zahl/„7161",
 * N/O/P/Q = p6/Zahl/„AFK 1"/„Linie 1", R/S = p9/„Notizen" (keine Codes),
 * T = Anmerkungen.
 */
function blatt(
  daten: {
    datum: string;
    schicht: string;
    a?: [string, string?];
    b?: [string, string?];
    l?: [string, string?];
    notiz?: string;
  }[],
): Zellwert[][] {
  const z: Zellwert[][] = [];
  z[0] = ["Stand"];
  z[2] = [null, null, "Produktion", null, null, null, null, "P", "Produktion", "W", "Wartung"];
  const kopf: Zellwert[] = [];
  Object.assign(kopf, {
    0: "year1",
    2: "week",
    4: "Datum",
    5: "shift",
    7: "p1",
    9: "7181",
    10: "p2",
    12: "7161",
  });
  Object.assign(kopf, {
    13: "p6",
    15: "AFK 1",
    16: "Linie 1",
    17: "p9",
    18: "Notizen",
    19: "Anmerkungen",
  });
  z[4] = Array.from({ length: 20 }, (_, i) => kopf[i] ?? null);
  z[6] = [null, null, null, "S", null, "21"]; // Summenzeile ohne Datum
  for (const d of daten) {
    const r: Zellwert[] = Array(20).fill(null);
    r[3] = d.schicht;
    r[4] = serial(d.datum);
    r[5] = "A";
    if (d.a) [r[7], r[9]] = [d.a[0], d.a[1] ?? null];
    if (d.b) [r[10], r[12]] = [d.b[0], d.b[1] ?? null];
    if (d.l) [r[13], r[16]] = [d.l[0], d.l[1] ?? null];
    if (d.notiz) r[17] = d.notiz;
    z.push(r);
  }
  return Array.from(z, (r) => r ?? []);
}

describe("WPL-Parser", () => {
  it("erkennt Kopfzeile, Anlagenblöcke und verwirft Notizspalten", () => {
    const p = parseWpl(
      blatt([
        {
          datum: "2026-12-15",
          schicht: "F",
          a: ["P", "cb3"],
          b: ["W", "IH-Wartung"],
          l: ["R", "Rep. RSV"],
          notiz: "Kühlwasser",
        },
      ]),
    );
    expect(p.fehler).toEqual([]);
    expect(p.anlagen.map((a) => a.name)).toEqual(["7181", "7161", "Linie 1"]);
    expect(p.anzahlSchichten).toBe(1);
    expect(p.schichtgruppen).toEqual([{ datum: "2026-12-15", schicht: "F", gruppe: "A" }]);
    expect(p.zellen).toEqual([
      expect.objectContaining({
        anlage: "7181",
        status: "P",
        text: "cb3",
        datum: "2026-12-15",
        schicht: "F",
      }),
      expect.objectContaining({ anlage: "7161", status: "W", text: "IH-Wartung" }),
      expect.objectContaining({ anlage: "Linie 1", status: "R", text: "Rep. RSV" }),
    ]);
  });

  it("meldet fehlende Kopfzeile", () => {
    const p = parseWpl([["irgendwas"], ["noch was"]]);
    expect(p.fehler[0]?.meldung).toMatch(/Kopfzeile/);
    expect(p.zellen).toHaveLength(0);
  });

  it("warnt bei unbekannten Codes und doppelten Schichten", () => {
    const p = parseWpl(
      blatt([
        { datum: "2026-12-15", schicht: "F", a: ["P"] },
        { datum: "2026-12-15", schicht: "F", a: ["X"] },
      ]),
    );
    const meldungen = p.warnungen.map((w) => w.meldung).join(" | ");
    expect(meldungen).toMatch(/doppelt/);
    expect(meldungen).toMatch(/Unbekannter Status „X" bei 7181/);
  });

  it("wandelt Excel-Seriennummern und deutsche Datumsangaben", () => {
    expect(alsIsoDatum(serial("2025-01-02"))).toBe("2025-01-02");
    expect(alsIsoDatum(45663.000000008)).toBe("2025-01-06");
    expect(alsIsoDatum("3.2.2026")).toBe("2026-02-03");
    expect(alsIsoDatum(42)).toBeNull(); // Menge, kein Datum
  });
});

describe("Ereignisbildung (E16)", () => {
  it("fasst aufeinanderfolgende Schichten gleichen Typs zusammen – auch über Mitternacht", () => {
    const p = parseWpl(
      blatt([
        { datum: "2026-12-15", schicht: "S", a: ["R", "Reparatur AGV 12"] },
        { datum: "2026-12-15", schicht: "N", a: ["R"] },
        { datum: "2026-12-16", schicht: "F", a: ["R", "Reparatur AGV 12"] },
        { datum: "2026-12-16", schicht: "S", a: ["P"] },
        { datum: "2026-12-16", schicht: "N", a: ["W", "IH-Wartung"] },
      ]),
    );
    const e = bildeEreignisse(p.zellen);
    expect(e).toEqual([
      expect.objectContaining({
        anlage: "7181",
        typ: "REPARATUR",
        startDatum: "2026-12-15",
        startSchicht: "S",
        endDatum: "2026-12-16",
        endSchicht: "F",
        text: "Reparatur AGV 12",
        zellen: ["2026-12-15|S", "2026-12-15|N", "2026-12-16|F"],
      }),
      expect.objectContaining({ typ: "WARTUNG", startSchicht: "N", text: "IH-Wartung" }),
    ]);
  });

  it("trennt bei Lücken und Typwechsel; Produktion/Umbau erzeugen keine Ereignisse", () => {
    const p = parseWpl(
      blatt([
        { datum: "2026-12-15", schicht: "F", a: ["W"] },
        { datum: "2026-12-15", schicht: "S", a: ["S", "Stillstand"] },
        { datum: "2026-12-16", schicht: "F", a: ["S"] }, // Lücke (15.12. N fehlt)
        { datum: "2026-12-16", schicht: "S", a: ["U", "Umbau"] },
      ]),
    );
    expect(bildeEreignisse(p.zellen).map((x) => `${x.typ}:${x.zellen.length}`)).toEqual([
      "WARTUNG:1",
      "STILLSTAND:1",
      "STILLSTAND:1",
    ]);
  });
});

describe("Werkszeit → UTC", () => {
  it("berücksichtigt Winter- und Sommerzeit", () => {
    expect(werkszeitZuUtc("2026-12-15", "06:00").toISOString()).toBe("2026-12-15T05:00:00.000Z");
    expect(werkszeitZuUtc("2026-07-15", "06:00").toISOString()).toBe("2026-07-15T04:00:00.000Z");
    // Nachtschicht-Ende am Folgetag
    expect(werkszeitZuUtc("2026-12-15", "06:00", 1).toISOString()).toBe("2026-12-16T05:00:00.000Z");
  });
});

describe("Anlagenreihenfolge", () => {
  it("sortiert nach gepflegter Reihenfolge, ohne Angabe ans Ende", () => {
    const liste = [
      { kennung: "7161", sortierung: 20 },
      { kennung: "Linie 1", sortierung: null },
      { kennung: "7181", sortierung: 10 },
      { kennung: "7023", sortierung: null },
    ];
    expect(liste.sort(nachReihenfolge).map((a) => a.kennung)).toEqual([
      "7181",
      "7161",
      "7023",
      "Linie 1",
    ]);
  });
});
