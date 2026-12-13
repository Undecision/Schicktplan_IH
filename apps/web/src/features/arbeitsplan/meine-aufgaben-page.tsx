import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AufgabePrioritaetBadge, AufgabeStatusBadge } from "./aufgabe-badges";
import { useMeineAufgaben } from "./queries";
import { formatDatum } from "./format";
import type { AufgabeView } from "./types";

/** Tagesbeginn (lokal) eines Datums als Zeitstempel. */
function tagStart(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function istHeute(iso: string): boolean {
  return tagStart(new Date(iso)) === tagStart(new Date());
}

function istMorgen(iso: string): boolean {
  const morgen = new Date();
  morgen.setDate(morgen.getDate() + 1);
  return tagStart(new Date(iso)) === tagStart(morgen);
}

/** Fälligkeit liegt in der folgenden Kalenderwoche (Mo–So). */
function inNaechsterWoche(iso: string): boolean {
  const heute = new Date();
  const dow = (heute.getDay() + 6) % 7; // Mo=0 … So=6
  const naechsterMontag = new Date(heute);
  naechsterMontag.setDate(heute.getDate() - dow + 7);
  const naechsterSonntag = new Date(naechsterMontag);
  naechsterSonntag.setDate(naechsterMontag.getDate() + 6);
  const t = tagStart(new Date(iso));
  return t >= tagStart(naechsterMontag) && t <= tagStart(naechsterSonntag);
}

type FaelligFilter = "alle" | "heute" | "morgen" | "woche";

const FILTER_LABELS: { key: FaelligFilter; label: string }[] = [
  { key: "alle", label: "Alle" },
  { key: "heute", label: "Heute" },
  { key: "morgen", label: "Morgen" },
  { key: "woche", label: "Nächste Woche" },
];

function passtFilter(iso: string, filter: FaelligFilter): boolean {
  if (filter === "heute") return istHeute(iso);
  if (filter === "morgen") return istMorgen(iso);
  if (filter === "woche") return inNaechsterWoche(iso);
  return true;
}

function AufgabenKarte({ aufgabe }: { aufgabe: AufgabeView }) {
  const hv = aufgabe.mitarbeiter.find(
    (m) => m.gueltigBis === null && m.rolle === "HAUPTVERANTWORTLICH",
  );
  return (
    <Link to={`/arbeitsplan/aufgaben/${aufgabe.id}`} className="block">
      <Card className="transition-colors hover:border-primary/50">
        <CardContent className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {aufgabe.aufgabenNummer}
              </span>
              <AufgabeStatusBadge status={aufgabe.status} />
              <AufgabePrioritaetBadge prioritaet={aufgabe.prioritaet} />
            </div>
            <p className="mt-1 truncate font-medium">{aufgabe.kurztext}</p>
            <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
              <span>SAP {aufgabe.ihAuftrag.sapAuftragsnummer}</span>
              <span>Fällig: {formatDatum(aufgabe.faelligkeit)}</span>
              {hv && <span>HV: {hv.user.name}</span>}
            </p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </CardContent>
      </Card>
    </Link>
  );
}

function Gruppe({
  titel,
  icon: Icon,
  farbe,
  aufgaben,
}: {
  titel: string;
  icon: typeof Clock;
  farbe: string;
  aufgaben: AufgabeView[];
}) {
  if (aufgaben.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className={`h-4 w-4 ${farbe}`} />
        {titel}
        <span className="rounded-full bg-muted px-2 text-xs">{aufgaben.length}</span>
      </h2>
      <div className="space-y-2">
        {aufgaben.map((a) => (
          <AufgabenKarte key={a.id} aufgabe={a} />
        ))}
      </div>
    </section>
  );
}

export function MeineAufgabenPage() {
  const { data, isLoading, isError } = useMeineAufgaben();
  const [filter, setFilter] = useState<FaelligFilter>("alle");

  const gruppen = useMemo(() => {
    const offen = data?.offen ?? [];
    return {
      ueberfaellig: offen.filter((a) => a.ueberfaellig),
      heute: offen.filter((a) => !a.ueberfaellig && istHeute(a.faelligkeit)),
      kommend: offen.filter((a) => !a.ueberfaellig && !istHeute(a.faelligkeit)),
      erledigt: data?.erledigt ?? [],
    };
  }, [data]);

  const gefiltert = useMemo(
    () =>
      (data?.offen ?? [])
        .filter((a) => passtFilter(a.faelligkeit, filter))
        .sort((a, b) => new Date(a.faelligkeit).getTime() - new Date(b.faelligkeit).getTime()),
    [data, filter],
  );

  if (isLoading) {
    return <p className="text-muted-foreground">Lädt…</p>;
  }
  if (isError) {
    return <p className="text-destructive">Die Aufgaben konnten nicht geladen werden.</p>;
  }

  const offenGesamt = gruppen.ueberfaellig.length + gruppen.heute.length + gruppen.kommend.length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-2">
        {FILTER_LABELS.map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={filter === f.key ? "default" : "outline"}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {filter === "alle" ? (
        <>
          {offenGesamt === 0 && gruppen.erledigt.length === 0 && (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                Ihnen sind aktuell keine Aufgaben zugewiesen.
              </CardContent>
            </Card>
          )}
          <Gruppe
            titel="Überfällig"
            icon={AlertTriangle}
            farbe="text-destructive"
            aufgaben={gruppen.ueberfaellig}
          />
          <Gruppe titel="Heute fällig" icon={Clock} farbe="text-warning" aufgaben={gruppen.heute} />
          <Gruppe
            titel="Kommend"
            icon={CalendarClock}
            farbe="text-primary"
            aufgaben={gruppen.kommend}
          />
          <Gruppe
            titel="Erledigt / abgeschlossen"
            icon={CheckCircle2}
            farbe="text-success"
            aufgaben={gruppen.erledigt}
          />
        </>
      ) : gefiltert.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            Keine offenen Aufgaben in diesem Zeitraum.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {gefiltert.map((a) => (
            <AufgabenKarte key={a.id} aufgabe={a} />
          ))}
        </div>
      )}
    </div>
  );
}
