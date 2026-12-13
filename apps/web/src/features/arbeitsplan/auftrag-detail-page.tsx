import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Copy, Download, FileSpreadsheet, Lock, Plus } from "lucide-react";
import { PRIORITAET_LABELS } from "@schichtbuch/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RequirePermission } from "@/features/auth/protected-route";
import { AufgabePrioritaetBadge, AufgabeStatusBadge } from "./aufgabe-badges";
import {
  useDuplizierenAufgabe,
  useIhAuftrag,
  useMarkiereSapAbgeschlossen,
} from "./planung-queries";
import { exportHerunterladen } from "./planung-api";
import { AufgabeFormDialog } from "./aufgabe-form-dialog";
import { formatDatum, formatDauer } from "./format";

function Zeile({ label, wert }: { label: string; wert: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{wert}</span>
    </div>
  );
}

export function AuftragDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: auftrag, isLoading, isError } = useIhAuftrag(id);
  const sapAbschluss = useMarkiereSapAbgeschlossen();
  const duplizieren = useDuplizierenAufgabe();
  const [formOpen, setFormOpen] = useState(false);

  if (isLoading) return <p className="text-muted-foreground">Lädt…</p>;
  if (isError || !auftrag)
    return <p className="text-destructive">Der Auftrag konnte nicht geladen werden.</p>;

  const dupliziere = (aufgabeId: string) => {
    duplizieren.mutate(
      { id: aufgabeId, payload: {} },
      { onSuccess: (neu) => navigate(`/arbeitsplan/aufgaben/${neu.id}`) },
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link
        to="/arbeitsplan/planung"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Auftragsübersicht
      </Link>

      {auftrag.hatKonflikt && (
        <Alert variant="warning">
          <AlertDescription>
            Der SAP-Auftrag ist abgeschlossen, enthält aber noch offene Aufgaben (E14-Konflikt).
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">SAP-Auftrag {auftrag.sapAuftragsnummer}</CardTitle>
          </CardHeader>
          <CardContent>
            <Zeile label="Kurztext" wert={auftrag.kurztext} />
            {auftrag.easyFlowTag && <Zeile label="EasyFlow-TAG" wert={auftrag.easyFlowTag} />}
            <Zeile label="SAP-Status" wert={auftrag.sapStatus ?? "–"} />
            <Zeile label="Verantw. Arbeitsplatz" wert={auftrag.verantwArbeitsplatz ?? "–"} />
            <Zeile label="Fachbereich" wert={auftrag.fachbereich?.name ?? "–"} />
            <Zeile label="Gewerk" wert={auftrag.gewerk?.name ?? "–"} />
            <Zeile label="Produktionsbereich" wert={auftrag.produktionsbereich ?? "–"} />
            <Zeile
              label="SAP-Priorität"
              wert={auftrag.sapPrioritaet ? PRIORITAET_LABELS[auftrag.sapPrioritaet] : "–"}
            />
            <Zeile label="SAP abgeschlossen" wert={auftrag.sapAbgeschlossen ? "Ja" : "Nein"} />
            <Zeile label="Gebuchte Zeit" wert={formatDauer(auftrag.gebuchteMinuten)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Aktionen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-2">
            <RequirePermission permission="arbeitsplan:aufgaben:manage">
              <Button onClick={() => setFormOpen(true)}>
                <Plus className="mr-2 h-4 w-4" /> Neue Aufgabe
              </Button>
            </RequirePermission>
            {!auftrag.sapAbgeschlossen && (
              <RequirePermission permission="arbeitsplan:import:sap">
                <Button
                  variant="outline"
                  disabled={sapAbschluss.isPending}
                  onClick={() => id && sapAbschluss.mutate(id)}
                >
                  <Lock className="mr-2 h-4 w-4" /> SAP-Auftrag abschließen
                </Button>
              </RequirePermission>
            )}
            <RequirePermission permission="arbeitsplan:export">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <Download className="mr-2 h-4 w-4" /> Export
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem
                    onClick={() =>
                      exportHerunterladen("zeitbuchungen", "xlsx", { ihAuftragId: id })
                    }
                  >
                    <FileSpreadsheet className="mr-2 h-4 w-4" /> Zeitbuchungen (XLSX)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      exportHerunterladen("rueckmeldungen", "xlsx", { ihAuftragId: id })
                    }
                  >
                    <FileSpreadsheet className="mr-2 h-4 w-4" /> Rückmeldungen (XLSX)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => exportHerunterladen("zeitbuchungen", "pdf", { ihAuftragId: id })}
                  >
                    <Download className="mr-2 h-4 w-4" /> Zeitbuchungen (PDF)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </RequirePermission>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Aufgaben ({auftrag.aufgaben.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {auftrag.aufgaben.length === 0 ? (
            <p className="text-sm text-muted-foreground">Noch keine Aufgaben angelegt.</p>
          ) : (
            <div className="space-y-2">
              {auftrag.aufgaben.map((a) => {
                const hv = a.mitarbeiter.find(
                  (m) => m.gueltigBis === null && m.rolle === "HAUPTVERANTWORTLICH",
                );
                return (
                  <div
                    key={a.id}
                    className="flex items-center gap-3 rounded-md border border-border p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {a.aufgabenNummer}
                        </span>
                        <AufgabeStatusBadge status={a.status} />
                        <AufgabePrioritaetBadge prioritaet={a.prioritaet} />
                      </div>
                      <Link
                        to={`/arbeitsplan/aufgaben/${a.id}`}
                        className="mt-1 block truncate font-medium hover:underline"
                      >
                        {a.kurztext}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        Fällig: {formatDatum(a.faelligkeit)}
                        {hv && ` · HV: ${hv.user.name}`}
                      </p>
                    </div>
                    <RequirePermission permission="arbeitsplan:aufgaben:manage">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Duplizieren"
                        disabled={duplizieren.isPending}
                        onClick={() => dupliziere(a.id)}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </RequirePermission>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {id && (
        <AufgabeFormDialog
          ihAuftragId={id}
          vorgabeFachbereichId={auftrag.fachbereich?.id ?? null}
          vorgabePrioritaet={auftrag.sapPrioritaet ?? undefined}
          open={formOpen}
          onOpenChange={setFormOpen}
        />
      )}
    </div>
  );
}
