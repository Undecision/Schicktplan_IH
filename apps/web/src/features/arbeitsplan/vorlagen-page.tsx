import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Eye, Loader2, Save, Star } from "lucide-react";
import { WARTUNGSUEBERGABE_PLATZHALTER } from "@schichtbuch/shared";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useErstelleVorlage, useSetzeStandardVorlage, useVorlagen } from "./wartung-queries";
import { fetchVorlageHtml, ladeDateiHerunter } from "./wartung-api";
import { formatDatumZeit } from "./format";

const fehlerText = (e: unknown) => {
  const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data
    ?.message;
  return Array.isArray(m) ? m.join(" ") : (m ?? "Die Aktion ist fehlgeschlagen.");
};

/** Übergabe-Vorlagen (AP-AD-004): versioniert, nie überschrieben. */
export function VorlagenPage() {
  const { data: vorlagen } = useVorlagen();
  const erstellen = useErstelleVorlage();
  const standard = useSetzeStandardVorlage();
  const [name, setName] = useState("Wartungsübergabe");
  const [html, setHtml] = useState("");
  const [alsStandard, setAlsStandard] = useState(true);
  const [meldung, setMeldung] = useState<{ art: "ok" | "fehler"; text: string } | null>(null);
  const [laedt, setLaedt] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);

  async function lade(id: string | null, vorlagenName?: string) {
    setLaedt(true);
    setMeldung(null);
    try {
      setHtml(await fetchVorlageHtml(id));
      if (vorlagenName) setName(vorlagenName);
    } catch (e) {
      setMeldung({ art: "fehler", text: fehlerText(e) });
    } finally {
      setLaedt(false);
    }
  }

  function einfuegen(schluessel: string) {
    const t = editor.current;
    const text = `{{${schluessel}}}`;
    if (!t) return setHtml((h) => h + text);
    const { selectionStart: a, selectionEnd: b } = t;
    setHtml((h) => h.slice(0, a) + text + h.slice(b));
    requestAnimationFrame(() => {
      t.focus();
      t.setSelectionRange(a + text.length, a + text.length);
    });
  }

  async function vorschau() {
    setLaedt(true);
    setMeldung(null);
    try {
      await ladeDateiHerunter("/arbeitsplan/vorlagen/vorschau", "vorschau.pdf", { html });
    } catch (e) {
      setMeldung({ art: "fehler", text: fehlerText(e) });
    } finally {
      setLaedt(false);
    }
  }

  function speichern() {
    setMeldung(null);
    erstellen.mutate(
      { name: name.trim(), html, istStandard: alsStandard },
      {
        onSuccess: (v) =>
          setMeldung({
            art: "ok",
            text: `„${v.name}" Version ${v.version} gespeichert${alsStandard ? " und als Standard gesetzt" : ""}.`,
          }),
        onError: (e) => setMeldung({ art: "fehler", text: fehlerText(e) }),
      },
    );
  }

  const keinStandard = !vorlagen?.some((v) => v.istStandard);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link
        to="/arbeitsplan/wartung/anlagen"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Anlagen
      </Link>
      <p className="text-sm text-muted-foreground">
        Vorlagen sind HTML mit Platzhaltern wie <code>{"{{anlage.kennung}}"}</code>. Jede Änderung
        wird als neue Version gespeichert; bereits erzeugte Protokolle bleiben unverändert. Ohne
        eigene Standardvorlage gilt die eingebaute Systemvorlage.
      </p>

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Versionen</h3>
          <button
            type="button"
            onClick={() => lade(null, "Wartungsübergabe")}
            className="w-full rounded-md border border-border bg-card p-2.5 text-left text-sm hover:bg-accent/50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">Systemvorlage</span>
              {keinStandard && <Badge variant="success">aktiv</Badge>}
            </div>
            <div className="text-xs text-muted-foreground">eingebaut · als Ausgangspunkt laden</div>
          </button>
          {vorlagen?.map((v) => (
            <div key={v.id} className="rounded-md border border-border bg-card p-2.5 text-sm">
              <button type="button" onClick={() => lade(v.id, v.name)} className="w-full text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {v.name} <span className="text-muted-foreground">v{v.version}</span>
                  </span>
                  {v.istStandard && <Badge variant="success">Standard</Badge>}
                </div>
                <div className="text-xs text-muted-foreground">{formatDatumZeit(v.erstelltAm)}</div>
              </button>
              {!v.istStandard && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-1 h-7 px-2"
                  disabled={standard.isPending}
                  onClick={() => standard.mutate(v.id)}
                >
                  <Star className="mr-1 h-3.5 w-3.5" /> Als Standard
                </Button>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="vl-name">Name</Label>
              <Input id="vl-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <Switch checked={alsStandard} onCheckedChange={setAlsStandard} />
              Als Standard verwenden
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {WARTUNGSUEBERGABE_PLATZHALTER.map((p) => (
              <button
                key={p.schluessel}
                type="button"
                title={p.beschreibung}
                onClick={() => einfuegen(p.schluessel)}
                className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-xs hover:bg-accent"
              >
                {p.schluessel}
              </button>
            ))}
          </div>

          <Textarea
            ref={editor}
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            rows={22}
            spellCheck={false}
            placeholder="Links eine Version oder die Systemvorlage laden und anpassen…"
            className="font-mono text-xs"
          />

          {meldung && (
            <Alert variant={meldung.art === "ok" ? "default" : "destructive"}>
              <AlertDescription>{meldung.text}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={vorschau} disabled={!html.trim() || laedt}>
              {laedt ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Eye className="mr-2 h-4 w-4" />
              )}
              Vorschau (PDF)
            </Button>
            <Button
              onClick={speichern}
              disabled={!html.trim() || !name.trim() || erstellen.isPending}
            >
              <Save className="mr-2 h-4 w-4" /> Als neue Version speichern
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
