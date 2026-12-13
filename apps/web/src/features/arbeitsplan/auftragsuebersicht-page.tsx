import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Filter as FilterIcon,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import type { IhAuftragFilter, IhAuftragSortFeld } from "@schichtbuch/shared";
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
import { useAuth } from "@/features/auth/auth-context";
import { useFachbereiche, useGewerke, useIhAuftraege } from "./planung-queries";
import { IhAuftragFormDialog } from "./ih-auftrag-form-dialog";
import { SapImportDialog } from "./sap-import-dialog";
import { ArbeitsplatzZuordnungDialog } from "./arbeitsplatz-zuordnung-dialog";
import { MehrfachFilter, MobilSortierung, SortKopf, StatusFilter } from "./auftrag-tabellen-kopf";
import { formatDatum } from "./format";

/** Verzögert einen Wert (für Tipp-Filter), damit nicht jede Taste eine Abfrage auslöst. */
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
}

export function AuftragsuebersichtPage() {
  const navigate = useNavigate();
  const oeffne = (id: string) => navigate(`/arbeitsplan/planung/${id}`);

  const [suchInput, setSuchInput] = useState("");
  const suche = useDebounced(suchInput, 300);

  // Spalten-Textfilter
  const [sapInput, setSapInput] = useState("");
  const sapFilter = useDebounced(sapInput, 300);
  const [platzInput, setPlatzInput] = useState("");
  const platzFilter = useDebounced(platzInput, 300);
  const [kurzInput, setKurzInput] = useState("");
  const kurzFilter = useDebounced(kurzInput, 300);

  // Spalten-Auswahlfilter
  const [fachbereichIds, setFachbereichIds] = useState<string[]>([]);
  const [ohneFachbereich, setOhneFachbereich] = useState(false);
  const [gewerkIds, setGewerkIds] = useState<string[]>([]);
  const [ohneGewerk, setOhneGewerk] = useState(false);
  const [sapStatus, setSapStatus] = useState<"offen" | "abgeschlossen" | undefined>();
  const [nurKonflikt, setNurKonflikt] = useState(false);
  const [alleGewerke, setAlleGewerke] = useState(false);

  // „Alle Gewerke anzeigen"-Schalter nur, wenn der Nutzer das darf UND selbst
  // eine Gewerke-Einschränkung hat (sonst sieht er ohnehin alles).
  const { user, hasPermission } = useAuth();
  const zeigeAlleGewerkeSchalter =
    hasPermission("arbeitsplan:planung:alle-gewerke") &&
    (user?.gewerkeSichtbarkeit.length ?? 0) > 0;

  // Sortierung
  const [sortBy, setSortBy] = useState<IhAuftragSortFeld | undefined>();
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [zuordnungOpen, setZuordnungOpen] = useState(false);
  const [mobilFilterOffen, setMobilFilterOffen] = useState(false);

  const { data: fachbereiche } = useFachbereiche();
  const { data: gewerke } = useGewerke();

  const sortSetzen = (feld: IhAuftragSortFeld | undefined, dir: "asc" | "desc") => {
    setSortBy(feld);
    setSortDir(dir);
  };

  // Anzahl aktiver Spaltenfilter (ohne Suche/Konflikt, die separat stehen).
  const aktiveSpaltenFilter =
    (sapFilter ? 1 : 0) +
    (platzFilter ? 1 : 0) +
    (kurzFilter ? 1 : 0) +
    (fachbereichIds.length || ohneFachbereich ? 1 : 0) +
    (gewerkIds.length || ohneGewerk ? 1 : 0) +
    (sapStatus ? 1 : 0);

  const filterAktiv = !!suche || nurKonflikt || aktiveSpaltenFilter > 0;

  const alleFilterZuruecksetzen = () => {
    setSuchInput("");
    setSapInput("");
    setPlatzInput("");
    setKurzInput("");
    setFachbereichIds([]);
    setOhneFachbereich(false);
    setGewerkIds([]);
    setOhneGewerk(false);
    setSapStatus(undefined);
    setNurKonflikt(false);
  };

  useEffect(() => {
    setPage(1);
  }, [
    suche,
    sapFilter,
    platzFilter,
    kurzFilter,
    fachbereichIds,
    ohneFachbereich,
    gewerkIds,
    ohneGewerk,
    sapStatus,
    nurKonflikt,
    alleGewerke,
    sortBy,
    sortDir,
  ]);

  const filter = useMemo<IhAuftragFilter>(
    () => ({
      q: suche || undefined,
      sapAuftragsnummer: sapFilter || undefined,
      technischerPlatz: platzFilter || undefined,
      kurztext: kurzFilter || undefined,
      fachbereichIds: fachbereichIds.length ? fachbereichIds : undefined,
      ohneFachbereich: ohneFachbereich || undefined,
      gewerkIds: gewerkIds.length ? gewerkIds : undefined,
      ohneGewerk: ohneGewerk || undefined,
      sapStatus,
      nurKonflikt: nurKonflikt || undefined,
      alleGewerke: alleGewerke || undefined,
      sortBy,
      sortDir: sortBy ? sortDir : undefined,
      page,
      pageSize: 25,
    }),
    [
      suche,
      sapFilter,
      platzFilter,
      kurzFilter,
      fachbereichIds,
      ohneFachbereich,
      gewerkIds,
      ohneGewerk,
      sapStatus,
      nurKonflikt,
      alleGewerke,
      sortBy,
      sortDir,
      page,
    ],
  );
  const { data, isLoading, isError } = useIhAuftraege(filter);

  const maxPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const fachbereichFilter = (
    <MehrfachFilter
      optionen={fachbereiche ?? []}
      auswahl={fachbereichIds}
      onAuswahl={setFachbereichIds}
      ohne={ohneFachbereich}
      onOhne={setOhneFachbereich}
    />
  );
  const gewerkFilter = (
    <MehrfachFilter
      optionen={gewerke ?? []}
      auswahl={gewerkIds}
      onAuswahl={setGewerkIds}
      ohne={ohneGewerk}
      onOhne={setOhneGewerk}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={suchInput}
              onChange={(e) => setSuchInput(e.target.value)}
              placeholder="SAP-Nr., Kurztext, TAG…"
              className="w-full min-w-56 pl-8 sm:w-64"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={nurKonflikt} onCheckedChange={setNurKonflikt} />
            Nur Konflikte
          </label>
          {zeigeAlleGewerkeSchalter && (
            <label
              className="flex items-center gap-2 text-sm"
              title="Gewerke-Sichtbarkeit aufheben"
            >
              <Switch checked={alleGewerke} onCheckedChange={setAlleGewerke} />
              Alle Gewerke
            </label>
          )}
          {filterAktiv && (
            <Button variant="ghost" size="sm" onClick={alleFilterZuruecksetzen}>
              <X className="mr-1 h-4 w-4" /> Filter zurücksetzen
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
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

      {/* Mobile Filter-/Sortierleiste */}
      <div className="flex items-center gap-2 md:hidden">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setMobilFilterOffen((o) => !o)}
          className={aktiveSpaltenFilter > 0 ? "border-primary text-primary" : undefined}
        >
          <FilterIcon className="mr-1 h-4 w-4" />
          Filter{aktiveSpaltenFilter > 0 ? ` (${aktiveSpaltenFilter})` : ""}
        </Button>
        <MobilSortierung sortBy={sortBy} sortDir={sortDir} onSort={sortSetzen} />
      </div>
      {mobilFilterOffen && (
        <div className="space-y-3 rounded-lg border border-border bg-card p-3 md:hidden">
          <Input
            value={sapInput}
            onChange={(e) => setSapInput(e.target.value)}
            placeholder="SAP-Auftrag…"
          />
          <Input
            value={platzInput}
            onChange={(e) => setPlatzInput(e.target.value)}
            placeholder="Techn. Platz…"
          />
          <Input
            value={kurzInput}
            onChange={(e) => setKurzInput(e.target.value)}
            placeholder="Kurztext / TAG…"
          />
          <div className="grid grid-cols-1 gap-2">
            <div>
              <p className="mb-1 text-xs text-muted-foreground">Fachbereich</p>
              {fachbereichFilter}
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">Gewerk</p>
              {gewerkFilter}
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">SAP-Status</p>
              <StatusFilter value={sapStatus} onChange={setSapStatus} />
            </div>
          </div>
        </div>
      )}

      {isLoading && <p className="text-muted-foreground">Lädt…</p>}
      {isError && <p className="text-destructive">Die Aufträge konnten nicht geladen werden.</p>}

      {data && (
        <>
          {/* Desktop: Tabelle */}
          <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <SortKopf
                      label="SAP-Auftrag"
                      feld="sapAuftragsnummer"
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSort={sortSetzen}
                    />
                  </TableHead>
                  <TableHead>
                    <SortKopf
                      label="Techn. Platz"
                      feld="technischerPlatz"
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSort={sortSetzen}
                    />
                  </TableHead>
                  <TableHead>Kurztext</TableHead>
                  <TableHead>
                    <SortKopf
                      label="Fachbereich"
                      feld="fachbereich"
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSort={sortSetzen}
                    />
                  </TableHead>
                  <TableHead>
                    <SortKopf
                      label="Gewerk"
                      feld="gewerk"
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSort={sortSetzen}
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortKopf
                      label="Aufgaben"
                      feld="anzahlAufgaben"
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSort={sortSetzen}
                      className="mx-auto"
                    />
                  </TableHead>
                  <TableHead className="text-center">offen</TableHead>
                  <TableHead>SAP</TableHead>
                  <TableHead>
                    <SortKopf
                      label="Angelegt"
                      feld="angelegt"
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSort={sortSetzen}
                    />
                  </TableHead>
                </TableRow>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="py-1.5">
                    <Input
                      value={sapInput}
                      onChange={(e) => setSapInput(e.target.value)}
                      placeholder="Filter…"
                      className="h-8"
                    />
                  </TableHead>
                  <TableHead className="py-1.5">
                    <Input
                      value={platzInput}
                      onChange={(e) => setPlatzInput(e.target.value)}
                      placeholder="Filter…"
                      className="h-8"
                    />
                  </TableHead>
                  <TableHead className="py-1.5">
                    <Input
                      value={kurzInput}
                      onChange={(e) => setKurzInput(e.target.value)}
                      placeholder="Filter…"
                      className="h-8"
                    />
                  </TableHead>
                  <TableHead className="py-1.5">{fachbereichFilter}</TableHead>
                  <TableHead className="py-1.5">{gewerkFilter}</TableHead>
                  <TableHead className="py-1.5" />
                  <TableHead className="py-1.5" />
                  <TableHead className="py-1.5">
                    <StatusFilter value={sapStatus} onChange={setSapStatus} />
                  </TableHead>
                  <TableHead className="py-1.5" />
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
                  <TableRow
                    key={a.id}
                    className="cursor-pointer"
                    onClick={() => oeffne(a.id)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        oeffne(a.id);
                      }
                    }}
                  >
                    <TableCell>
                      <span className="flex items-center gap-2 font-medium">
                        {a.sapAuftragsnummer}
                        {a.hatKonflikt && (
                          <AlertTriangle
                            className="h-4 w-4 text-destructive"
                            aria-label="Konflikt"
                          />
                        )}
                      </span>
                    </TableCell>
                    <TableCell
                      className="whitespace-nowrap"
                      title={a.technischerPlatzBezeichnung ?? undefined}
                    >
                      {a.technischerPlatzCode ?? "–"}
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="truncate">{a.kurztext}</div>
                      {a.easyFlowTag && (
                        <span className="text-xs text-muted-foreground">
                          EasyFlow-TAG {a.easyFlowTag}
                        </span>
                      )}
                    </TableCell>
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
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDatum(a.sapErstellungsdatum ?? a.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile: Karten */}
          <div className="space-y-2 md:hidden">
            {data.items.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">Keine Aufträge gefunden.</p>
            )}
            {data.items.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => oeffne(a.id)}
                className="w-full rounded-lg border border-border bg-card p-3 text-left active:bg-accent"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium">
                    {a.sapAuftragsnummer}
                    {a.hatKonflikt && (
                      <AlertTriangle className="h-4 w-4 text-destructive" aria-label="Konflikt" />
                    )}
                  </span>
                  {a.sapAbgeschlossen ? (
                    <Badge variant="secondary">abgeschlossen</Badge>
                  ) : (
                    <Badge variant="outline">offen</Badge>
                  )}
                </div>
                <p className="mt-1 text-sm">{a.kurztext}</p>
                {a.easyFlowTag && (
                  <p className="text-xs text-muted-foreground">EasyFlow-TAG {a.easyFlowTag}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>Techn. Platz: {a.technischerPlatzCode ?? "–"}</span>
                  <span>Fachbereich: {a.fachbereichName ?? "–"}</span>
                  <span>Gewerk: {a.gewerkName ?? "–"}</span>
                  <span>
                    Aufgaben: {a.anzahlAufgaben} ({a.anzahlOffeneAufgaben} offen)
                  </span>
                  <span>Angelegt: {formatDatum(a.sapErstellungsdatum ?? a.createdAt)}</span>
                </div>
              </button>
            ))}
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
