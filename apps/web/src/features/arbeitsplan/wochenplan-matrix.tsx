import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { WochenplanMatrixZelle, WplSchichtCode, WplStatusCode } from "@schichtbuch/shared";
import { WPL_STATUS_LABELS } from "@schichtbuch/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useWochenplanMatrix } from "./wartung-queries";
import {
  WPL_STATUS_KLASSEN,
  WplStatusChip,
  formatMatrixTag,
  heute,
  verschiebeTage,
} from "./wartung-format";
import { formatDatumZeit } from "./format";

const SCHICHTEN: WplSchichtCode[] = ["F", "S", "N"];
const SCHICHT_NAMEN: Record<WplSchichtCode, string> = { F: "Früh", S: "Spät", N: "Nacht" };
const LEGENDE: WplStatusCode[] = ["P", "S", "W", "R", "U"];

/** Wochenmatrix Anlagen × (Tag/Schicht) mit KW-Navigation (AP-WR-002). */
export function WochenplanMatrix() {
  const navigate = useNavigate();
  const [datum, setDatum] = useState(heute());
  const { data, isLoading, isError, isFetching } = useWochenplanMatrix(datum);
  const [mobilTag, setMobilTag] = useState<string | null>(null);

  // Am Handy standardmäßig den heutigen Tag (oder Montag) der KW zeigen.
  useEffect(() => {
    if (!data) return;
    setMobilTag((t) =>
      t && data.tage.includes(t) ? t : data.tage.includes(heute()) ? heute() : data.tage[0]!,
    );
  }, [data]);

  const zelle = (zellen: WochenplanMatrixZelle[], tag: string, s: WplSchichtCode) =>
    zellen.find((z) => z.datum === tag && z.schicht === s);
  const gruppe = (tag: string, s: WplSchichtCode) =>
    data?.besetzung.find((b) => b.datum === tag && b.schicht === s)?.gruppe;

  const oeffnen = (z: WochenplanMatrixZelle | undefined) => {
    if (z?.ereignisId) navigate(`/arbeitsplan/wartung/${z.ereignisId}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Vorherige Woche"
            onClick={() => setDatum(verschiebeTage(datum, -7))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-36 text-center">
            <div className="font-semibold">{data ? `KW ${data.kw} / ${data.jahr}` : "…"}</div>
            {data && (
              <div className="text-xs text-muted-foreground">
                {formatMatrixTag(data.von).datum} – {formatMatrixTag(data.bis).datum}
              </div>
            )}
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Nächste Woche"
            onClick={() => setDatum(verschiebeTage(datum, 7))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDatum(heute())}>
            Heute
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {LEGENDE.map((s) => (
            <WplStatusChip key={s} status={s} />
          ))}
        </div>
      </div>

      {isLoading && <p className="text-muted-foreground">Lädt…</p>}
      {isError && <p className="text-destructive">Der Wochenplan konnte nicht geladen werden.</p>}
      {data && !data.wplImportId && (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
          Noch kein Wochenplan importiert.
        </p>
      )}
      {data && data.wplImportId && data.anlagen.every((a) => a.zellen.length === 0) && (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
          Für diese Woche enthält der Wochenplan keine Einträge.
        </p>
      )}

      {data && data.anlagen.some((a) => a.zellen.length > 0) && (
        <>
          {/* Desktop: volle Woche */}
          <div
            className={cn(
              "hidden overflow-x-auto rounded-lg border border-border bg-card md:block",
              isFetching && "opacity-70",
            )}
          >
            <table className="w-full min-w-[1080px] table-fixed border-collapse text-xs">
              {/* Gleich breite Schichtspalten; erste Spalte für die Anlage. */}
              <colgroup>
                <col className="w-24" />
                {data.tage.flatMap((t) => SCHICHTEN.map((s) => <col key={`${t}${s}`} />))}
              </colgroup>
              <thead>
                <tr>
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-10 border-b border-r border-border bg-card px-3 py-2 text-left text-sm"
                  >
                    Anlage
                  </th>
                  {data.tage.map((t) => {
                    const f = formatMatrixTag(t);
                    return (
                      <th
                        key={t}
                        colSpan={3}
                        className={cn(
                          "border-b border-l border-border px-1 py-1 text-center font-medium",
                          t === heute() && "bg-primary/10",
                        )}
                      >
                        {f.wochentag} {f.datum}
                      </th>
                    );
                  })}
                </tr>
                <tr>
                  {data.tage.flatMap((t) =>
                    SCHICHTEN.map((s) => (
                      <th
                        key={`${t}${s}`}
                        className={cn(
                          "border-b border-border px-0.5 py-0.5 text-center font-normal text-muted-foreground",
                          s === "F" && "border-l",
                        )}
                        title={gruppe(t, s) ? `Anwesend: Schicht ${gruppe(t, s)}` : undefined}
                      >
                        <div>{s}</div>
                        {gruppe(t, s) && (
                          <div className="text-[10px] font-semibold text-foreground">
                            {gruppe(t, s)}
                          </div>
                        )}
                      </th>
                    )),
                  )}
                </tr>
              </thead>
              <tbody>
                {data.anlagen.map((a) => (
                  <tr key={a.id}>
                    <td
                      className="sticky left-0 z-10 truncate border-b border-r border-border bg-card px-3 py-1.5 text-sm font-medium"
                      title={a.bezeichnung}
                    >
                      {a.kennung}
                    </td>
                    {data.tage.flatMap((t) =>
                      SCHICHTEN.map((s) => {
                        const z = zelle(a.zellen, t, s);
                        return (
                          <td
                            key={`${t}${s}`}
                            className={cn(
                              "h-12 border-b border-border p-0.5 align-top",
                              s === "F" && "border-l",
                            )}
                          >
                            {z && (
                              <button
                                type="button"
                                onClick={() => oeffnen(z)}
                                disabled={!z.ereignisId}
                                title={`${WPL_STATUS_LABELS[z.status]}${z.text ? `\n${z.text}` : ""}`}
                                className={cn(
                                  "flex h-full w-full flex-col items-start rounded px-1 py-0.5 text-left",
                                  WPL_STATUS_KLASSEN[z.status],
                                  z.ereignisId
                                    ? "cursor-pointer hover:ring-2 hover:ring-primary"
                                    : "cursor-default",
                                )}
                              >
                                <span className="font-bold">{z.status}</span>
                                {z.text && (
                                  <span
                                    lang="de"
                                    className="line-clamp-2 w-full hyphens-auto break-words text-[11px] leading-tight"
                                  >
                                    {z.text}
                                  </span>
                                )}
                              </button>
                            )}
                          </td>
                        );
                      }),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Handy: Tagesansicht mit vollständigen Zelltexten */}
          <div className="space-y-3 md:hidden">
            <div className="grid grid-cols-7 gap-1">
              {data.tage.map((t) => {
                const f = formatMatrixTag(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setMobilTag(t)}
                    className={cn(
                      "rounded-md border border-border px-1 py-1.5 text-center text-xs",
                      mobilTag === t
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-card",
                    )}
                  >
                    <div className="font-semibold">{f.wochentag}</div>
                    <div>{f.datum}</div>
                  </button>
                );
              })}
            </div>
            {mobilTag &&
              data.anlagen.map((a) => (
                <div key={a.id} className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 font-medium">
                    {a.kennung}
                    {a.bezeichnung !== a.kennung && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {a.bezeichnung}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {SCHICHTEN.map((s) => {
                      const z = zelle(a.zellen, mobilTag, s);
                      return (
                        <button
                          key={s}
                          type="button"
                          disabled={!z?.ereignisId}
                          onClick={() => oeffnen(z)}
                          className={cn(
                            "flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-sm",
                            z ? WPL_STATUS_KLASSEN[z.status] : "bg-muted/40 text-muted-foreground",
                          )}
                        >
                          <span className="w-16 shrink-0 text-xs">
                            {SCHICHT_NAMEN[s]}
                            {gruppe(mobilTag, s) && (
                              <span className="block font-semibold">
                                Schicht {gruppe(mobilTag, s)}
                              </span>
                            )}
                          </span>
                          <span className="font-bold">{z?.status ?? "–"}</span>
                          <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                            {z ? (z.text ?? WPL_STATUS_LABELS[z.status]) : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </>
      )}

      {data?.importiertAm && (
        <p className="text-xs text-muted-foreground">
          Stand des Wochenplans: Import vom {formatDatumZeit(data.importiertAm)}
        </p>
      )}
    </div>
  );
}
