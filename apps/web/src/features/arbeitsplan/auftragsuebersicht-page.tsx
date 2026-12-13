import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import type { IhAuftragFilter } from "@schichtbuch/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RequirePermission } from "@/features/auth/protected-route";
import { useIhAuftraege } from "./planung-queries";
import { IhAuftragFormDialog } from "./ih-auftrag-form-dialog";
import { SapImportDialog } from "./sap-import-dialog";
import { ArbeitsplatzZuordnungDialog } from "./arbeitsplatz-zuordnung-dialog";
import { formatDatum } from "./format";

export function AuftragsuebersichtPage() {
  const [suchInput, setSuchInput] = useState("");
  const [suche, setSuche] = useState("");
  const [nurOffen, setNurOffen] = useState(false);
  const [nurKonflikt, setNurKonflikt] = useState(false);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [zuordnungOpen, setZuordnungOpen] = useState(false);

  useEffect(() => {
    const h = setTimeout(() => setSuche(suchInput.trim()), 300);
    return () => clearTimeout(h);
  }, [suchInput]);
  useEffect(() => setPage(1), [suche, nurOffen, nurKonflikt]);

  const filter = useMemo<IhAuftragFilter>(
    () => ({
      q: suche || undefined,
      offen: nurOffen || undefined,
      nurKonflikt: nurKonflikt || undefined,
      page,
      pageSize: 25,
    }),
    [suche, nurOffen, nurKonflikt, page],
  );
  const { data, isLoading, isError } = useIhAuftraege(filter);

  const maxPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={suchInput}
              onChange={(e) => setSuchInput(e.target.value)}
              placeholder="SAP-Nr., Kurztext, TAG…"
              className="w-64 pl-8"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={nurOffen} onCheckedChange={setNurOffen} />
            Nur offene
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={nurKonflikt} onCheckedChange={setNurKonflikt} />
            Nur Konflikte
          </label>
        </div>
        <div className="flex items-center gap-2">
          <RequirePermission permission="arbeitsplan:import:sap">
            <Button variant="outline" onClick={() => setZuordnungOpen(true)}>
              <SlidersHorizontal className="mr-2 h-4 w-4" /> Arbeitsplatz-Zuordnung
            </Button>
          </RequirePermission>
          <RequirePermission permission="arbeitsplan:import:sap">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="mr-2 h-4 w-4" /> SAP-Import
            </Button>
          </RequirePermission>
          <RequirePermission permission="arbeitsplan:import:sap">
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> Neuer IH-Auftrag
            </Button>
          </RequirePermission>
        </div>
      </div>

      {isLoading && <p className="text-muted-foreground">Lädt…</p>}
      {isError && <p className="text-destructive">Die Aufträge konnten nicht geladen werden.</p>}

      {data && (
        <>
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SAP-Auftrag</TableHead>
                  <TableHead>Techn. Platz</TableHead>
                  <TableHead>Kurztext</TableHead>
                  <TableHead>Fachbereich</TableHead>
                  <TableHead>Gewerk</TableHead>
                  <TableHead className="text-center">Aufgaben</TableHead>
                  <TableHead className="text-center">offen</TableHead>
                  <TableHead>SAP</TableHead>
                  <TableHead>Angelegt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                      Keine Aufträge gefunden.
                    </TableCell>
                  </TableRow>
                )}
                {data.items.map((a) => (
                  <TableRow key={a.id} className="cursor-pointer">
                    <TableCell>
                      <Link
                        to={`/arbeitsplan/planung/${a.id}`}
                        className="flex items-center gap-2 font-medium hover:underline"
                      >
                        {a.sapAuftragsnummer}
                        {a.hatKonflikt && (
                          <AlertTriangle
                            className="h-4 w-4 text-destructive"
                            aria-label="Konflikt"
                          />
                        )}
                      </Link>
                    </TableCell>
                    <TableCell
                      className="whitespace-nowrap"
                      title={a.technischerPlatzBezeichnung ?? undefined}
                    >
                      {a.technischerPlatzCode ?? "–"}
                    </TableCell>
                    <TableCell className="max-w-xs truncate">{a.kurztext}</TableCell>
                    <TableCell>{a.fachbereichName ?? "–"}</TableCell>
                    <TableCell>{a.gewerkName ?? "–"}</TableCell>
                    <TableCell className="text-center">{a.anzahlAufgaben}</TableCell>
                    <TableCell className="text-center">{a.anzahlOffeneAufgaben}</TableCell>
                    <TableCell>
                      {a.sapAbgeschlossen ? (
                        <Badge variant="secondary">abgeschlossen</Badge>
                      ) : (
                        <Badge variant="outline">offen</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDatum(a.sapErstellungsdatum ?? a.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.total} Aufträge</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span>
                Seite {data.page} / {maxPage}
              </span>
              <Button
                variant="outline"
                size="icon"
                disabled={page >= maxPage}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      <IhAuftragFormDialog open={formOpen} onOpenChange={setFormOpen} />
      <SapImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <ArbeitsplatzZuordnungDialog open={zuordnungOpen} onOpenChange={setZuordnungOpen} />
    </div>
  );
}
