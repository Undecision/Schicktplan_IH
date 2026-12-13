import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import type { AufgabeStatus, Prioritaet } from "@schichtbuch/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AufgabePrioritaetBadge, AufgabeStatusBadge } from "./aufgabe-badges";
import { useWartungsereignis } from "./wartung-queries";
import { EreignisTypBadge, formatZeitraum, schichtgruppenText } from "./wartung-format";
import { formatDatum } from "./format";
import { WartungsuebergabeKarte } from "./wartungsuebergabe-karte";

/** Wartungsdetail (AP-WR-004): Anlage, Plätze, Aufgaben im Zeitraum, offene IH-Aufträge, Historie. */
export function WartungDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: e, isLoading, isError } = useWartungsereignis(id);

  if (isLoading) return <p className="text-muted-foreground">Lädt…</p>;
  if (isError || !e)
    return <p className="text-destructive">Das Ereignis konnte nicht geladen werden.</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link
        to="/arbeitsplan/wartung"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Wartungen
      </Link>

      {!e.aktivImPlan && (
        <Alert variant="warning">
          <AlertDescription className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Dieses Ereignis ist im aktuellen Wochenplan nicht mehr enthalten (entfallen oder
            verschoben).
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            {e.anlageKennung}
            {e.anlageBezeichnung !== e.anlageKennung && (
              <span className="font-normal text-muted-foreground">{e.anlageBezeichnung}</span>
            )}
            <EreignisTypBadge typ={e.typ} />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="font-medium">{formatZeitraum(e.beginn, e.ende)}</div>
          {schichtgruppenText(e.besetzung) && (
            <div className="text-muted-foreground">
              Anwesende Schicht:{" "}
              <span className="font-medium text-foreground">{schichtgruppenText(e.besetzung)}</span>
            </div>
          )}
          {e.text && <p className="whitespace-pre-wrap">{e.text}</p>}
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
            {e.anlageProduktionsbereich && (
              <span>Produktionsbereich: {e.anlageProduktionsbereich}</span>
            )}
            <span>
              Technische Plätze:{" "}
              {e.technischePlaetze.length
                ? e.technischePlaetze.map((p) => `${p.code} ${p.bezeichnung}`).join(", ")
                : "keine zugeordnet"}
            </span>
          </div>
        </CardContent>
      </Card>

      <WartungsuebergabeKarte ereignis={e} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Aufgaben im Zeitraum ({e.aufgabenImZeitraum.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {e.aufgabenImZeitraum.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Keine Aufgaben mit Plantermin in diesem Zeitraum an den Plätzen der Anlage.
            </p>
          ) : (
            <div className="space-y-2">
              {e.aufgabenImZeitraum.map((a) => (
                <Link
                  key={a.id}
                  to={`/arbeitsplan/aufgaben/${a.id}`}
                  className="block rounded-md border border-border p-3 hover:bg-accent/50"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {a.aufgabenNummer}
                    </span>
                    <AufgabeStatusBadge status={a.status as AufgabeStatus} />
                    <AufgabePrioritaetBadge prioritaet={a.prioritaet as Prioritaet} />
                  </div>
                  <div className="mt-1 font-medium">{a.kurztext}</div>
                  <div className="text-xs text-muted-foreground">
                    SAP {a.sapAuftragsnummer} · Plantermin {formatDatum(a.aktPlantermin)}
                    {a.hauptverantwortlicher && ` · HV: ${a.hauptverantwortlicher}`}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Offene IH-Aufträge ({e.offeneIhAuftraege.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {e.offeneIhAuftraege.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Keine offenen IH-Aufträge an den Plätzen.
              </p>
            ) : (
              <div className="space-y-1.5">
                {e.offeneIhAuftraege.map((a) => (
                  <Link
                    key={a.id}
                    to={`/arbeitsplan/planung/${a.id}`}
                    className="block rounded-md px-2 py-1.5 text-sm hover:bg-accent/50"
                  >
                    <span className="font-medium">{a.sapAuftragsnummer}</span>
                    {a.technischerPlatzCode && (
                      <span className="text-muted-foreground"> · {a.technischerPlatzCode}</span>
                    )}
                    <div className="truncate text-muted-foreground">{a.kurztext}</div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Letzte Wartungen/Reparaturen</CardTitle>
          </CardHeader>
          <CardContent>
            {e.letzteEreignisse.length === 0 ? (
              <p className="text-sm text-muted-foreground">Keine früheren Ereignisse.</p>
            ) : (
              <div className="space-y-1.5">
                {e.letzteEreignisse.map((v) => (
                  <Link
                    key={v.id}
                    to={`/arbeitsplan/wartung/${v.id}`}
                    className="block rounded-md px-2 py-1.5 text-sm hover:bg-accent/50"
                  >
                    <div className="flex items-center gap-2">
                      <EreignisTypBadge typ={v.typ} />
                      <span>{formatZeitraum(v.beginn, v.ende)}</span>
                    </div>
                    {v.text && <div className="truncate text-muted-foreground">{v.text}</div>}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
