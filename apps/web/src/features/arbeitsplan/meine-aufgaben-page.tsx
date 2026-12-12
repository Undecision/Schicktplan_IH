import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { AufgabePrioritaetBadge, AufgabeStatusBadge } from "./aufgabe-badges";
import { useMeineAufgaben } from "./queries";
import { formatDatum } from "./format";
import type { AufgabeView } from "./types";

function istHeute(iso: string): boolean {
  const d = new Date(iso);
  const heute = new Date();
  return (
    d.getFullYear() === heute.getFullYear() &&
    d.getMonth() === heute.getMonth() &&
    d.getDate() === heute.getDate()
  );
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

  const gruppen = useMemo(() => {
    const offen = data?.offen ?? [];
    return {
      ueberfaellig: offen.filter((a) => a.ueberfaellig),
      heute: offen.filter((a) => !a.ueberfaellig && istHeute(a.faelligkeit)),
      kommend: offen.filter((a) => !a.ueberfaellig && !istHeute(a.faelligkeit)),
      erledigt: data?.erledigt ?? [],
    };
  }, [data]);

  if (isLoading) {
    return <p className="text-muted-foreground">Lädt…</p>;
  }
  if (isError) {
    return <p className="text-destructive">Die Aufgaben konnten nicht geladen werden.</p>;
  }

  const offenGesamt = gruppen.ueberfaellig.length + gruppen.heute.length + gruppen.kommend.length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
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
    </div>
  );
}
