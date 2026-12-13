import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Clock, Copy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTagesuebersicht } from "./queries";
import { formatDauer, formatZeit, heuteIso } from "./format";

export function TagesuebersichtPage() {
  const [datum, setDatum] = useState(heuteIso());
  const [kopiert, setKopiert] = useState<string | null>(null);
  const { data, isLoading, isError } = useTagesuebersicht(datum);

  const kopiere = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setKopiert(text);
      setTimeout(() => setKopiert((c) => (c === text ? null : c)), 1500);
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="datum">Datum</Label>
          <Input
            id="datum"
            type="date"
            value={datum}
            onChange={(e) => setDatum(e.target.value)}
            className="w-auto"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            <span>Gebuchte Zeiten</span>
            {data && (
              <span className="flex items-center gap-1 text-sm font-normal text-muted-foreground">
                <Clock className="h-4 w-4" /> Summe: {formatDauer(data.summeMinuten)}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-sm text-muted-foreground">Lädt…</p>}
          {isError && (
            <p className="text-sm text-destructive">
              Die Tagesübersicht konnte nicht geladen werden.
            </p>
          )}
          {data && data.positionen.length === 0 && (
            <p className="text-sm text-muted-foreground">
              An diesem Tag wurden keine Zeiten gebucht.
            </p>
          )}
          {data && data.positionen.length > 0 && (
            <div className="space-y-2">
              {data.positionen.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/arbeitsplan/aufgaben/${p.aufgabeId}`}
                      className="block truncate font-medium hover:underline"
                    >
                      {p.kurztext}
                    </Link>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span>{p.aufgabenNummer}</span>
                      <span className="inline-flex items-center gap-1">
                        <span className="font-mono">SAP {p.sapAuftragsnummer}</span>
                        <button
                          type="button"
                          title="SAP-Auftragsnummer kopieren"
                          className="rounded p-0.5 hover:bg-muted"
                          onClick={() => kopiere(p.sapAuftragsnummer)}
                        >
                          {kopiert === p.sapAuftragsnummer ? (
                            <Check className="h-3 w-3 text-success" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </span>
                      <span>
                        {formatZeit(p.beginn)}–{formatZeit(p.ende)}
                      </span>
                    </p>
                  </div>
                  <span className="shrink-0 font-medium">{formatDauer(p.dauerMinuten5)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
