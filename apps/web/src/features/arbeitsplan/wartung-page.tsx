import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, Factory, Upload } from "lucide-react";
import type { WartungsereignisTypCode } from "@schichtbuch/shared";
import { WARTUNGSEREIGNIS_TYP_LABELS, WARTUNGSUEBERGABE_STATUS_LABELS } from "@schichtbuch/shared";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RequirePermission } from "@/features/auth/protected-route";
import { cn } from "@/lib/utils";
import { useAnlagen, useWartungsereignisse } from "./wartung-queries";
import { EreignisTypBadge, formatZeitraum, schichtgruppenText } from "./wartung-format";
import { WochenplanMatrix } from "./wochenplan-matrix";
import { WplImportDialog } from "./wpl-import-dialog";

const ALLE_TYPEN: WartungsereignisTypCode[] = ["WARTUNG", "REPARATUR", "STILLSTAND"];

/** Wartung: nächste Ereignisse (AP-WR-003) und Wochenplan-Matrix (AP-WR-002). */
export function WartungPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("ansicht") === "wochenplan" ? "wochenplan" : "naechste";
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="space-y-4">
      <Tabs
        value={tab}
        onValueChange={(v) =>
          setParams(v === "wochenplan" ? { ansicht: "wochenplan" } : {}, { replace: true })
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="naechste">Nächste Wartungen</TabsTrigger>
            <TabsTrigger value="wochenplan">Wochenplan</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-2">
            <RequirePermission permission="arbeitsplan:admin">
              <Button variant="outline" asChild>
                <Link to="/arbeitsplan/wartung/anlagen">
                  <Factory className="mr-2 h-4 w-4" /> Anlagen
                </Link>
              </Button>
            </RequirePermission>
            <RequirePermission permission="arbeitsplan:import:wpl">
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="mr-2 h-4 w-4" /> WPL-Import
              </Button>
            </RequirePermission>
          </div>
        </div>
        <TabsContent value="naechste" className="mt-4">
          <NaechsteWartungen />
        </TabsContent>
        <TabsContent value="wochenplan" className="mt-4">
          <WochenplanMatrix />
        </TabsContent>
      </Tabs>
      <WplImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}

function NaechsteWartungen() {
  const navigate = useNavigate();
  const [typen, setTypen] = useState<WartungsereignisTypCode[]>(["WARTUNG", "REPARATUR"]);
  const [mitEntfallenen, setMitEntfallenen] = useState(false);
  const [limit, setLimit] = useState(10);
  const [anlageId, setAnlageId] = useState("");
  const { data: anlagen } = useAnlagen();
  const filter = useMemo(
    () => ({
      typen,
      mitEntfallenen: mitEntfallenen || undefined,
      limit,
      anlageId: anlageId || undefined,
    }),
    [typen, mitEntfallenen, limit, anlageId],
  );
  const { data, isLoading, isError, isFetching } = useWartungsereignisse(filter);

  const umschalten = (t: WartungsereignisTypCode) =>
    setTypen((alt) =>
      alt.includes(t) ? (alt.length > 1 ? alt.filter((x) => x !== t) : alt) : [...alt, t],
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {ALLE_TYPEN.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => umschalten(t)}
            aria-pressed={typen.includes(t)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              typen.includes(t)
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground",
            )}
          >
            {WARTUNGSEREIGNIS_TYP_LABELS[t]}
          </button>
        ))}
        <select
          value={anlageId}
          onChange={(ev) => setAnlageId(ev.target.value)}
          aria-label="Anlage"
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="">Alle Anlagen</option>
          {anlagen?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.kennung}
            </option>
          ))}
        </select>
        <label className="ml-2 flex items-center gap-2 text-sm">
          <Switch checked={mitEntfallenen} onCheckedChange={setMitEntfallenen} />
          Entfallene anzeigen
        </label>
      </div>

      {isLoading && <p className="text-muted-foreground">Lädt…</p>}
      {isError && <p className="text-destructive">Die Wartungen konnten nicht geladen werden.</p>}
      {data && data.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
          Keine anstehenden Ereignisse. Ist der Wochenplan importiert?
        </p>
      )}

      <div className={cn("space-y-2", isFetching && "opacity-70")}>
        {data?.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => navigate(`/arbeitsplan/wartung/${e.id}`)}
            className="w-full rounded-lg border border-border bg-card p-3 text-left hover:bg-accent/50 active:bg-accent"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{e.anlageKennung}</span>
                {e.anlageBezeichnung !== e.anlageKennung && (
                  <span className="text-sm text-muted-foreground">{e.anlageBezeichnung}</span>
                )}
                <EreignisTypBadge typ={e.typ} />
                {!e.aktivImPlan && <Badge variant="destructive">entfallen</Badge>}
              </div>
              <span className="text-right text-sm">
                {formatZeitraum(e.beginn, e.ende)}
                {schichtgruppenText(e.besetzung) && (
                  <span className="block text-xs text-muted-foreground">
                    anwesend: {schichtgruppenText(e.besetzung)}
                  </span>
                )}
              </span>
            </div>
            {e.text && (
              <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {e.text}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <ClipboardList className="h-3.5 w-3.5" />
                {e.anzahlAufgaben} Aufgabe{e.anzahlAufgaben === 1 ? "" : "n"}
                {e.anzahlOffeneAufgaben > 0 && ` (${e.anzahlOffeneAufgaben} offen)`}
              </span>
              {e.uebergabeStatus && (
                <Badge variant={e.uebergabeStatus === "ABGESCHLOSSEN" ? "success" : "outline"}>
                  Übergabe {WARTUNGSUEBERGABE_STATUS_LABELS[e.uebergabeStatus]}
                </Badge>
              )}
            </div>
          </button>
        ))}
      </div>

      {data && data.length >= limit && limit < 100 && (
        <Button variant="outline" onClick={() => setLimit((l) => Math.min(100, l + 10))}>
          Weitere anzeigen
        </Button>
      )}
    </div>
  );
}
