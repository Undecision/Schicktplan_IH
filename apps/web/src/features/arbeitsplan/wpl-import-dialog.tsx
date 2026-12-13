import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Loader2 } from "lucide-react";
import type { WplImportErgebnis } from "@schichtbuch/shared";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useImportWpl, useWplVersionen } from "./wartung-queries";
import { formatDatum, formatDatumZeit } from "./format";

export function WplImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mutation = useImportWpl();
  const versionen = useWplVersionen();
  const [ergebnis, setErgebnis] = useState<WplImportErgebnis | null>(null);
  const [dateiname, setDateiname] = useState<string | null>(null);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setDateiname(file.name);
    setErgebnis(null);
    mutation.mutate(file, { onSuccess: setErgebnis });
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Wochenplan importieren</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Den Wochenplan (Excel, .xlsm/.xlsx) unverändert auswählen. Jeder Import wird als neue
            Version gespeichert. Wartungen (W), geplante Reparaturen (R) und Stillstände (S) werden
            zu Ereignissen zusammengefasst. Aufgaben werden dabei nicht verschoben.
          </p>

          <div className="flex items-center gap-3">
            <input
              ref={inputRef}
              type="file"
              accept=".xlsm,.xlsx,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <Button onClick={() => inputRef.current?.click()} disabled={mutation.isPending}>
              {mutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="mr-2 h-4 w-4" />
              )}
              {mutation.isPending ? "Wird importiert…" : "Datei auswählen…"}
            </Button>
            {dateiname && (
              <span className="truncate text-sm text-muted-foreground">{dateiname}</span>
            )}
          </div>

          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Der Import ist fehlgeschlagen."}
              </AlertDescription>
            </Alert>
          )}

          {ergebnis && (
            <Alert variant={ergebnis.ergebnis === "FEHLER" ? "destructive" : "warning"}>
              <AlertDescription>
                <div className="flex items-center gap-2 font-medium">
                  {ergebnis.ergebnis === "ERFOLG" ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" />
                  )}
                  {ergebnis.ergebnis === "ERFOLG"
                    ? "Import erfolgreich"
                    : ergebnis.ergebnis === "TEILWEISE"
                      ? "Import mit Hinweisen"
                      : "Import fehlgeschlagen"}
                </div>
                {ergebnis.ergebnis !== "FEHLER" && (
                  <ul className="mt-1 space-y-0.5 text-sm">
                    <li>
                      Zeitraum: {formatDatum(ergebnis.zeitraumVon)} –{" "}
                      {formatDatum(ergebnis.zeitraumBis)} ({ergebnis.anzahlSchichten} Schichten)
                    </li>
                    <li>
                      Anlagen: {ergebnis.anlagen.join(", ")}
                      {ergebnis.anlagenNeu.length > 0 &&
                        ` (neu: ${ergebnis.anlagenNeu.join(", ")})`}
                    </li>
                    <li>
                      Ereignisse: {ergebnis.ereignisseNeu} neu · {ergebnis.ereignisseAktualisiert}{" "}
                      geändert · {ergebnis.ereignisseEntfallen} entfallen
                    </li>
                  </ul>
                )}
                {[...ergebnis.fehler, ...ergebnis.warnungen].length > 0 && (
                  <div className="mt-2 max-h-32 overflow-y-auto rounded bg-background/50 p-2 text-xs">
                    {[...ergebnis.fehler, ...ergebnis.warnungen].map((f, i) => (
                      <div key={i}>
                        {f.zeile ? `Zeile ${f.zeile}: ` : ""}
                        {f.meldung}
                      </div>
                    ))}
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}

          {(versionen.data ?? []).length > 0 && (
            <div>
              <h4 className="mb-1 text-sm font-semibold">Versionen</h4>
              <div className="space-y-1 text-xs text-muted-foreground">
                {(versionen.data ?? []).slice(0, 5).map((v) => (
                  <div key={v.id} className="flex justify-between gap-2">
                    <span>
                      {formatDatumZeit(v.createdAt)}
                      {v.benutzerName ? ` · ${v.benutzerName}` : ""}
                    </span>
                    <span>{v.istAktuell ? "aktuell" : v.dateiname}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Schließen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
