import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Loader2 } from "lucide-react";
import type { SapImportErgebnis } from "@schichtbuch/shared";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useImportProtokolle, useImportSap } from "./planung-queries";
import { formatDatumZeit } from "./format";

export function SapImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mutation = useImportSap();
  const protokolle = useImportProtokolle();
  const [ergebnis, setErgebnis] = useState<SapImportErgebnis | null>(null);
  const [dateiname, setDateiname] = useState<string | null>(null);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setDateiname(file.name);
    setErgebnis(null);
    mutation.mutate(file, { onSuccess: setErgebnis });
    if (inputRef.current) inputRef.current.value = "";
  }

  const sapLaeufe = (protokolle.data ?? []).filter((p) => p.art === "SAP").slice(0, 5);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>SAP-Auftragsdaten importieren</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            SAP-Ausleitung (Textdatei der „Dynamischen Listenausgabe", .txt) auswählen. Bestehende
            Aufträge werden über die SAP-Nummer aktualisiert, neue angelegt. Der lokale Langtext
            bleibt erhalten.
          </p>

          <div className="flex items-center gap-3">
            <input
              ref={inputRef}
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <Button onClick={() => inputRef.current?.click()} disabled={mutation.isPending}>
              {mutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="mr-2 h-4 w-4" />
              )}
              Datei auswählen…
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
                  Import{" "}
                  {ergebnis.ergebnis === "ERFOLG" ? "erfolgreich" : ergebnis.ergebnis.toLowerCase()}
                </div>
                <ul className="mt-1 space-y-0.5 text-sm">
                  <li>Neu angelegt: {ergebnis.anzahlNeu}</li>
                  <li>Aktualisiert: {ergebnis.anzahlAktualisiert}</li>
                  <li>Fehler: {ergebnis.anzahlFehler}</li>
                  <li>Übersprungen (Kopf/Summe): {ergebnis.anzahlUebersprungen}</li>
                </ul>
                {ergebnis.fehler.length > 0 && (
                  <div className="mt-2 max-h-32 overflow-y-auto rounded bg-background/50 p-2 text-xs">
                    {ergebnis.fehler.map((f, i) => (
                      <div key={i}>
                        Zeile {f.zeile}
                        {f.sapAuftragsnummer ? ` (${f.sapAuftragsnummer})` : ""}: {f.meldung}
                      </div>
                    ))}
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}

          {sapLaeufe.length > 0 && (
            <div>
              <h4 className="mb-1 text-sm font-semibold">Letzte Importe</h4>
              <div className="space-y-1 text-xs text-muted-foreground">
                {sapLaeufe.map((p) => (
                  <div key={p.id} className="flex justify-between gap-2">
                    <span>{formatDatumZeit(p.gestartetAm)}</span>
                    <span>
                      {p.anzahlNeu} neu · {p.anzahlAktualisiert} akt. · {p.anzahlFehler} Fehler
                    </span>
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
