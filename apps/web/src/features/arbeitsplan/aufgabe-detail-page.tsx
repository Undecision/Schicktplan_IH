import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BookText, Clock, MessageSquarePlus, Pencil, Timer } from "lucide-react";
import { istOffenerStatus } from "@schichtbuch/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AufgabePrioritaetBadge, AufgabeStatusBadge } from "./aufgabe-badges";
import { useAufgabe } from "./queries";
import { RueckmeldeDialog } from "./rueckmelde-dialog";
import { ZeitbuchungDialog } from "./zeitbuchung-dialog";
import { ZeitbuchungKorrekturDialog } from "./zeitbuchung-korrektur-dialog";
import { RueckmeldungEditDialog } from "./rueckmeldung-edit-dialog";
import { SchichtbuchAusRueckmeldungDialog } from "./schichtbuch-aus-rueckmeldung-dialog";
import { ArbeitsplanAnhaenge } from "./arbeitsplan-anhaenge";
import { formatDatum, formatDatumZeit, formatDauer, formatZeit } from "./format";
import type { RueckmeldungView, ZeitbuchungView } from "./types";

function Zeile({ label, wert }: { label: string; wert: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{wert}</span>
    </div>
  );
}

export function AufgabeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: aufgabe, isLoading, isError } = useAufgabe(id);
  const [rueckOpen, setRueckOpen] = useState(false);
  const [zeitOpen, setZeitOpen] = useState(false);
  const [korrekturBuchung, setKorrekturBuchung] = useState<ZeitbuchungView | null>(null);
  const [editRueckmeldung, setEditRueckmeldung] = useState<RueckmeldungView | null>(null);
  const [schichtbuchRueckmeldung, setSchichtbuchRueckmeldung] = useState<RueckmeldungView | null>(
    null,
  );

  if (isLoading) return <p className="text-muted-foreground">Lädt…</p>;
  if (isError || !aufgabe)
    return <p className="text-destructive">Die Aufgabe konnte nicht geladen werden.</p>;

  const offen = istOffenerStatus(aufgabe.status);
  const aktiveMitarbeiter = aufgabe.mitarbeiter.filter((m) => m.gueltigBis === null);
  const ehemalige = aufgabe.mitarbeiter.filter((m) => m.gueltigBis !== null);
  const zeitSumme = aufgabe.zeitbuchungen
    .filter((z) => z.gueltig)
    .reduce((s, z) => s + z.dauerMinuten5, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        to="/arbeitsplan/meine-aufgaben"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Meine Aufgaben
      </Link>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">
              {aufgabe.aufgabenNummer}
            </span>
            <AufgabeStatusBadge status={aufgabe.status} />
            <AufgabePrioritaetBadge prioritaet={aufgabe.prioritaet} />
          </div>
          <CardTitle className="mt-1">{aufgabe.kurztext}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {aufgabe.ihAuftrag.sapAbgeschlossen && offen && (
            <Alert variant="warning">
              <AlertDescription>
                Der zugehörige SAP-Auftrag ist bereits abgeschlossen – diese Aufgabe ist jedoch noch
                offen (Konflikt).
              </AlertDescription>
            </Alert>
          )}

          <p className="whitespace-pre-wrap text-sm">{aufgabe.beschreibung}</p>

          {offen && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setRueckOpen(true)}>
                <MessageSquarePlus className="mr-2 h-4 w-4" /> Rückmeldung
              </Button>
              <Button variant="outline" onClick={() => setZeitOpen(true)}>
                <Timer className="mr-2 h-4 w-4" /> Zeit buchen
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">IH-Auftrag</CardTitle>
          </CardHeader>
          <CardContent>
            <Zeile label="SAP-Auftrag" wert={aufgabe.ihAuftrag.sapAuftragsnummer} />
            <Zeile label="EasyFlow-TAG" wert={aufgabe.ihAuftrag.easyFlowTag ?? "–"} />
            <Zeile label="SAP-Status" wert={aufgabe.ihAuftrag.sapStatus ?? "–"} />
            <Zeile
              label="SAP abgeschlossen"
              wert={aufgabe.ihAuftrag.sapAbgeschlossen ? "Ja" : "Nein"}
            />
            <Zeile label="Fachbereich" wert={aufgabe.fachbereich.name} />
            <div className="mt-2 border-t border-border pt-2">
              <p className="text-xs text-muted-foreground">SAP-Kopftext</p>
              <p className="whitespace-pre-wrap text-sm">
                {aufgabe.ihAuftrag.langtextLokal || aufgabe.ihAuftrag.kurztext || "–"}
              </p>
            </div>
            {(aufgabe.ihAuftrag.efStoerung ||
              aufgabe.ihAuftrag.efUrsache ||
              aufgabe.ihAuftrag.efKorrektur) && (
              <div className="mt-2 space-y-2 border-t border-border pt-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  EasyFlow
                </p>
                {aufgabe.ihAuftrag.efStoerung && (
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">Störung</p>
                    <p className="whitespace-pre-wrap">{aufgabe.ihAuftrag.efStoerung}</p>
                  </div>
                )}
                {aufgabe.ihAuftrag.efUrsache && (
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">Ursache</p>
                    <p className="whitespace-pre-wrap">{aufgabe.ihAuftrag.efUrsache}</p>
                  </div>
                )}
                {aufgabe.ihAuftrag.efKorrektur && (
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">Korrekturmaßnahme</p>
                    <p className="whitespace-pre-wrap">{aufgabe.ihAuftrag.efKorrektur}</p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Termine</CardTitle>
          </CardHeader>
          <CardContent>
            <Zeile label="Urspr. Plantermin" wert={formatDatum(aufgabe.ursprPlantermin)} />
            <Zeile label="Akt. Plantermin" wert={formatDatum(aufgabe.aktPlantermin)} />
            <Zeile label="Fälligkeit" wert={formatDatum(aufgabe.faelligkeit)} />
            <Zeile label="Schicht" wert={aufgabe.schicht?.name ?? "–"} />
            <Zeile label="Tats. Abschluss" wert={formatDatum(aufgabe.tatsAbschluss)} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mitarbeiter</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {aktiveMitarbeiter.map((m) => (
            <div key={m.id} className="flex justify-between text-sm">
              <span>{m.user.name}</span>
              <span className="text-muted-foreground">
                {m.rolle === "HAUPTVERANTWORTLICH" ? "Hauptverantwortlich" : "Beteiligt"}
              </span>
            </div>
          ))}
          {ehemalige.length > 0 && (
            <div className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
              Frühere Zuordnungen:{" "}
              {ehemalige.map((m) => `${m.user.name} (bis ${formatDatum(m.gueltigBis)})`).join(", ")}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            <span>Zeitbuchungen</span>
            <span className="flex items-center gap-1 text-sm font-normal text-muted-foreground">
              <Clock className="h-4 w-4" /> Summe: {formatDauer(zeitSumme)}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {aufgabe.zeitbuchungen.filter((z) => z.gueltig).length === 0 ? (
            <p className="text-sm text-muted-foreground">Noch keine Zeiten gebucht.</p>
          ) : (
            <div className="space-y-1">
              {aufgabe.zeitbuchungen
                .filter((z) => z.gueltig)
                .map((z) => (
                  <div key={z.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>
                      {formatDatum(z.beginn)} · {formatZeit(z.beginn)}–{formatZeit(z.ende)}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="font-medium">{formatDauer(z.dauerMinuten5)}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Korrigieren"
                        onClick={() => setKorrekturBuchung(z)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rückmeldungen</CardTitle>
        </CardHeader>
        <CardContent>
          {aufgabe.rueckmeldungen.length === 0 ? (
            <p className="text-sm text-muted-foreground">Noch keine Rückmeldungen.</p>
          ) : (
            <ol className="space-y-3">
              {aufgabe.rueckmeldungen.map((r) => (
                <li key={r.id} className="border-l-2 border-border pl-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <AufgabeStatusBadge status={r.statusEntscheidung} />
                    <span>{formatDatumZeit(r.createdAt)}</span>
                    <span className="ml-auto flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2"
                        onClick={() => setEditRueckmeldung(r)}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" /> Ändern
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2"
                        onClick={() => setSchichtbuchRueckmeldung(r)}
                      >
                        <BookText className="mr-1 h-3.5 w-3.5" /> Schichtbuch
                      </Button>
                    </span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm">{r.text}</p>
                  {r.grund && <p className="text-xs text-muted-foreground">Grund: {r.grund}</p>}
                  <div className="mt-2">
                    <ArbeitsplanAnhaenge ziel="rueckmeldungen" zielId={r.id} titel="Anhänge" />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Anhänge der Aufgabe</CardTitle>
        </CardHeader>
        <CardContent>{id && <ArbeitsplanAnhaenge ziel="aufgaben" zielId={id} />}</CardContent>
      </Card>

      {id && (
        <>
          <RueckmeldeDialog aufgabeId={id} open={rueckOpen} onOpenChange={setRueckOpen} />
          <ZeitbuchungDialog aufgabeId={id} open={zeitOpen} onOpenChange={setZeitOpen} />
        </>
      )}
      <ZeitbuchungKorrekturDialog
        buchung={korrekturBuchung}
        onOpenChange={(o) => !o && setKorrekturBuchung(null)}
      />
      <RueckmeldungEditDialog
        rueckmeldung={editRueckmeldung}
        onOpenChange={(o) => !o && setEditRueckmeldung(null)}
      />
      <SchichtbuchAusRueckmeldungDialog
        aufgabe={aufgabe}
        rueckmeldung={schichtbuchRueckmeldung}
        onOpenChange={(o) => !o && setSchichtbuchRueckmeldung(null)}
      />
    </div>
  );
}
