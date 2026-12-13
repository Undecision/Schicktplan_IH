import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileText, Mail, Pencil, Plus } from "lucide-react";
import type { AnlageListItem } from "@schichtbuch/shared";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAnlagen } from "./wartung-queries";
import { EreignisTypBadge, formatTag } from "./wartung-format";
import { AnlageDialog } from "./anlage-dialog";

/** Anlagen-Verwaltung: Stammdaten, Verteiler (An/CC), Platzzuordnung (E3, AP-AD-003). */
export function AnlagenPage() {
  const { data, isLoading, isError } = useAnlagen();
  const [bearbeiten, setBearbeiten] = useState<AnlageListItem | null>(null);
  const [neu, setNeu] = useState(false);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/arbeitsplan/wartung"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Wartung
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/arbeitsplan/wartung/vorlagen">
              <FileText className="mr-2 h-4 w-4" /> Übergabe-Vorlagen
            </Link>
          </Button>
          <Button onClick={() => setNeu(true)}>
            <Plus className="mr-2 h-4 w-4" /> Neue Anlage
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Anlagen werden beim Wochenplan-Import automatisch angelegt. Hier pflegst du Bezeichnung,
        technische Plätze und den Verteiler für die Wartungsübergabe.
      </p>

      {isLoading && <p className="text-muted-foreground">Lädt…</p>}
      {isError && <p className="text-destructive">Die Anlagen konnten nicht geladen werden.</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {data?.map((a) => (
          <div key={a.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold">{a.kennung}</span>
                  {!a.aktiv && <Badge variant="secondary">inaktiv</Badge>}
                </div>
                {a.bezeichnung !== a.kennung && (
                  <div className="text-sm text-muted-foreground">{a.bezeichnung}</div>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Bearbeiten"
                onClick={() => setBearbeiten(a)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </div>
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted-foreground">Plätze</dt>
                <dd>
                  {a.technischePlaetze.length
                    ? a.technischePlaetze.map((p) => p.code).join(", ")
                    : "–"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted-foreground">Bereich</dt>
                <dd>{a.produktionsbereich ?? "–"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted-foreground">Verteiler</dt>
                <dd className="min-w-0">
                  {a.empfaengerAn.length + a.empfaengerCc.length === 0 ? (
                    <span className="text-warning">nicht gepflegt</span>
                  ) : (
                    <span className="flex items-center gap-1 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      {a.empfaengerAn.length} An · {a.empfaengerCc.length} CC
                    </span>
                  )}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted-foreground">Nächstes</dt>
                <dd>
                  {a.naechstesEreignis ? (
                    <Link
                      to={`/arbeitsplan/wartung/${a.naechstesEreignis.id}`}
                      className="inline-flex flex-wrap items-center gap-1.5 hover:underline"
                    >
                      <EreignisTypBadge typ={a.naechstesEreignis.typ} />
                      {formatTag(a.naechstesEreignis.beginn)}
                    </Link>
                  ) : (
                    "–"
                  )}
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </div>

      <AnlageDialog
        anlage={bearbeiten}
        neu={neu}
        onOpenChange={(o) => {
          if (!o) {
            setBearbeiten(null);
            setNeu(false);
          }
        }}
      />
    </div>
  );
}
