import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { AnlageListItem } from "@schichtbuch/shared";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Combobox } from "@/components/ui/combobox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useSpeichereAnlage, useTechnischePlaetzeAuswahl, useVorlagen } from "./wartung-queries";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** „a@x.de; b@x.de\nc@x.de" → Liste */
function zerlege(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

/** Anlage anlegen bzw. bearbeiten (Stammdaten, Verteiler, Plätze). */
export function AnlageDialog({
  anlage,
  neu,
  onOpenChange,
}: {
  anlage: AnlageListItem | null;
  neu: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const open = neu || !!anlage;
  const speichern = useSpeichereAnlage();
  const { data: alleplaetze } = useTechnischePlaetzeAuswahl();

  const [kennung, setKennung] = useState("");
  const [bezeichnung, setBezeichnung] = useState("");
  const [produktionsbereich, setProduktionsbereich] = useState("");
  const [wplBezeichnung, setWplBezeichnung] = useState("");
  const [sortierung, setSortierung] = useState("");
  const [an, setAn] = useState("");
  const [cc, setCc] = useState("");
  const [aktiv, setAktiv] = useState(true);
  const [vorlageId, setVorlageId] = useState("");
  const { data: vorlagen } = useVorlagen(open);
  const [platzIds, setPlatzIds] = useState<string[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKennung(anlage?.kennung ?? "");
    setBezeichnung(anlage?.bezeichnung ?? "");
    setProduktionsbereich(anlage?.produktionsbereich ?? "");
    setWplBezeichnung(anlage?.wplBezeichnung ?? "");
    setSortierung(anlage?.sortierung != null ? String(anlage.sortierung) : "");
    setAn((anlage?.empfaengerAn ?? []).join("\n"));
    setCc((anlage?.empfaengerCc ?? []).join("\n"));
    setAktiv(anlage?.aktiv ?? true);
    setVorlageId(anlage?.protokollVorlageId ?? "");
    setPlatzIds((anlage?.technischePlaetze ?? []).map((p) => p.id));
    setFehler(null);
    speichern.reset();
  }, [open, anlage]);

  const platzNach = useMemo(
    () => new Map((alleplaetze ?? []).map((p) => [p.id, p])),
    [alleplaetze],
  );
  const optionen = useMemo(
    () =>
      (alleplaetze ?? [])
        .filter((p) => !platzIds.includes(p.id))
        .map((p) => ({ value: p.id, label: `${p.code} – ${p.bezeichnung}` })),
    [alleplaetze, platzIds],
  );

  function absenden() {
    const anListe = zerlege(an);
    const ccListe = zerlege(cc);
    const ungueltig = [...anListe, ...ccListe].filter((e) => !EMAIL.test(e));
    if (ungueltig.length) {
      setFehler(`Ungültige E-Mail-Adresse: ${ungueltig.join(", ")}`);
      return;
    }
    if (!bezeichnung.trim() || (neu && !kennung.trim())) {
      setFehler("Kennung und Bezeichnung sind Pflichtfelder.");
      return;
    }
    setFehler(null);
    const felder = {
      bezeichnung: bezeichnung.trim(),
      produktionsbereich: produktionsbereich.trim() || null,
      wplBezeichnung: wplBezeichnung.trim() || null,
      empfaengerAn: anListe,
      empfaengerCc: ccListe,
    };
    const plaetzeGeaendert =
      neu ||
      platzIds.length !== (anlage?.technischePlaetze.length ?? 0) ||
      platzIds.some((id) => !anlage?.technischePlaetze.some((p) => p.id === id));
    speichern.mutate(
      neu
        ? { neu: { kennung: kennung.trim(), ...felder }, platzIds }
        : {
            id: anlage!.id,
            aenderung: {
              ...felder,
              aktiv,
              protokollVorlageId: vorlageId || null,
              sortierung: sortierung.trim() ? Number(sortierung) : null,
            },
            platzIds: plaetzeGeaendert ? platzIds : undefined,
          },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  const serverFehler = (
    speichern.error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{neu ? "Neue Anlage" : `Anlage ${anlage?.kennung}`}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="anl-kennung">Kennung</Label>
              <Input
                id="anl-kennung"
                value={kennung}
                onChange={(e) => setKennung(e.target.value)}
                disabled={!neu}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="anl-bez">Bezeichnung</Label>
              <Input
                id="anl-bez"
                value={bezeichnung}
                onChange={(e) => setBezeichnung(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="anl-pb">Produktionsbereich</Label>
              <Input
                id="anl-pb"
                value={produktionsbereich}
                onChange={(e) => setProduktionsbereich(e.target.value)}
              />
            </div>
            {!neu && (
              <div className="space-y-1.5">
                <Label htmlFor="anl-sort">Reihenfolge</Label>
                <Input
                  id="anl-sort"
                  type="number"
                  min={0}
                  value={sortierung}
                  onChange={(e) => setSortierung(e.target.value)}
                  placeholder="z. B. 10 = ganz oben"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="anl-wpl">Bezeichnung im Wochenplan</Label>
              <Input
                id="anl-wpl"
                value={wplBezeichnung}
                onChange={(e) => setWplBezeichnung(e.target.value)}
                placeholder="z. B. Linie 1"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Technische Plätze</Label>
            <div className="flex flex-wrap gap-1.5">
              {platzIds.length === 0 && (
                <span className="text-sm text-muted-foreground">Keine zugeordnet</span>
              )}
              {platzIds.map((id) => {
                const p = platzNach.get(id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-sm"
                  >
                    {p ? `${p.code} – ${p.bezeichnung}` : id}
                    <button
                      type="button"
                      aria-label="Platz entfernen"
                      onClick={() => setPlatzIds((l) => l.filter((x) => x !== id))}
                      className="rounded-full p-0.5 hover:bg-background"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                );
              })}
            </div>
            <Combobox
              value=""
              onChange={(v) => v && setPlatzIds((l) => [...l, v])}
              options={optionen}
              placeholder="Platz hinzufügen…"
            />
            {!neu && (
              <p className="text-xs text-muted-foreground">
                Änderungen gelten ab jetzt; vergangene Wartungen behalten ihre damaligen Plätze.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="anl-an">Verteiler An</Label>
              <Textarea
                id="anl-an"
                rows={3}
                value={an}
                onChange={(e) => setAn(e.target.value)}
                placeholder="eine Adresse pro Zeile"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="anl-cc">Verteiler CC</Label>
              <Textarea
                id="anl-cc"
                rows={3}
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="eine Adresse pro Zeile"
              />
            </div>
          </div>

          {!neu && (
            <div className="space-y-1.5">
              <Label htmlFor="anl-vorlage">Protokollvorlage</Label>

              <select
                id="anl-vorlage"

                value={vorlageId}

                onChange={(e) => setVorlageId(e.target.value)}

                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Standard (automatisch)</option>

                {vorlagen?.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} – Version {v.version}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!neu && (
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={aktiv} onCheckedChange={setAktiv} />
              Aktiv (inaktive Anlagen werden im Wochenplan-Import ignoriert)
            </label>
          )}

          {(fehler || serverFehler) && (
            <Alert variant="destructive">
              <AlertDescription>
                {fehler ?? (Array.isArray(serverFehler) ? serverFehler.join(" ") : serverFehler)}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button onClick={absenden} disabled={speichern.isPending}>
            {speichern.isPending ? "Speichern…" : "Speichern"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
