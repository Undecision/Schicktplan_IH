import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { AUFGABE_STATUS, AUFGABE_STATUS_LABELS, AufgabeStatus } from "@schichtbuch/shared";
import type { RueckmeldungFilter } from "@schichtbuch/shared";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequirePermission } from "@/features/auth/protected-route";
import { useRueckmeldungsUebersicht } from "./planung-queries";
import { exportHerunterladen } from "./planung-api";
import { formatDatumZeit } from "./format";

const ALLE = "__alle__";

export function RueckmeldungsuebersichtPage() {
  const [suchInput, setSuchInput] = useState("");
  const [suche, setSuche] = useState("");
  const [status, setStatus] = useState<string>(ALLE);
  const [von, setVon] = useState("");
  const [bis, setBis] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const h = setTimeout(() => setSuche(suchInput.trim()), 300);
    return () => clearTimeout(h);
  }, [suchInput]);
  useEffect(() => setPage(1), [suche, status, von, bis]);

  const filter = useMemo<RueckmeldungFilter>(
    () => ({
      q: suche || undefined,
      statusEntscheidung: status === ALLE ? undefined : (status as AufgabeStatus),
      von: von || undefined,
      bis: bis || undefined,
      page,
      pageSize: 25,
    }),
    [suche, status, von, bis, page],
  );
  const { data, isLoading, isError } = useRueckmeldungsUebersicht(filter);
  const maxPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const exportFilter = {
    q: suche || undefined,
    statusEntscheidung: status === ALLE ? undefined : status,
    von: von || undefined,
    bis: bis || undefined,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={suchInput}
              onChange={(e) => setSuchInput(e.target.value)}
              placeholder="Text, Aufgabe…"
              className="w-56 pl-8"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALLE}>Alle Status</SelectItem>
              {AUFGABE_STATUS.map((s) => (
                <SelectItem key={s} value={s}>
                  {AUFGABE_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={von}
            onChange={(e) => setVon(e.target.value)}
            className="w-auto"
          />
          <Input
            type="date"
            value={bis}
            onChange={(e) => setBis(e.target.value)}
            className="w-auto"
          />
        </div>
        <RequirePermission permission="arbeitsplan:export">
          <Button
            variant="outline"
            onClick={() => exportHerunterladen("rueckmeldungen", "xlsx", exportFilter)}
          >
            <Download className="mr-2 h-4 w-4" /> Export (XLSX)
          </Button>
        </RequirePermission>
      </div>

      {isLoading && <p className="text-muted-foreground">Lädt…</p>}
      {isError && (
        <p className="text-destructive">Die Rückmeldungen konnten nicht geladen werden.</p>
      )}

      {data && (
        <>
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Zeitpunkt</TableHead>
                  <TableHead>Aufgabe</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Autor</TableHead>
                  <TableHead>Text</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      Keine Rückmeldungen gefunden.
                    </TableCell>
                  </TableRow>
                )}
                {data.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDatumZeit(r.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Link
                        to={`/arbeitsplan/aufgaben/${r.aufgabeId}`}
                        className="font-medium hover:underline"
                      >
                        {r.aufgabenNummer}
                      </Link>
                      <div className="max-w-[16rem] truncate text-xs text-muted-foreground">
                        {r.aufgabeKurztext}
                      </div>
                    </TableCell>
                    <TableCell>{AUFGABE_STATUS_LABELS[r.statusEntscheidung]}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.autorName}</TableCell>
                    <TableCell className="max-w-sm truncate">{r.text}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.total} Rückmeldungen</span>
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
    </div>
  );
}
