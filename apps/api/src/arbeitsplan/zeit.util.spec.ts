import { dauerMinutenRoh, intervalleUeberschneidenSich, runde5 } from "./zeit.util";

describe("zeit.util", () => {
  describe("dauerMinutenRoh", () => {
    it("berechnet die Dauer in Minuten", () => {
      expect(
        dauerMinutenRoh(new Date("2026-01-01T08:00:00Z"), new Date("2026-01-01T09:30:00Z")),
      ).toBe(90);
    });

    it("funktioniert über Mitternacht", () => {
      expect(
        dauerMinutenRoh(new Date("2026-01-01T23:30:00Z"), new Date("2026-01-02T00:15:00Z")),
      ).toBe(45);
    });
  });

  describe("runde5 (kaufmännisch, D09)", () => {
    it.each([
      [0, 0],
      [2, 0],
      [3, 5],
      [7, 5],
      [8, 10],
      [12, 10],
      [13, 15],
      [90, 90],
      [92, 90],
      [93, 95],
    ])("rundet %i → %i", (roh, erwartet) => {
      expect(runde5(roh)).toBe(erwartet);
    });
  });

  describe("intervalleUeberschneidenSich", () => {
    const d = (s: string) => new Date(`2026-01-01T${s}:00Z`);

    it("erkennt echte Überschneidung", () => {
      expect(intervalleUeberschneidenSich(d("08:00"), d("10:00"), d("09:00"), d("11:00"))).toBe(
        true,
      );
    });

    it("bloße Berührung ist keine Überschneidung", () => {
      expect(intervalleUeberschneidenSich(d("08:00"), d("10:00"), d("10:00"), d("11:00"))).toBe(
        false,
      );
    });

    it("getrennte Intervalle überschneiden sich nicht", () => {
      expect(intervalleUeberschneidenSich(d("08:00"), d("09:00"), d("10:00"), d("11:00"))).toBe(
        false,
      );
    });
  });
});
