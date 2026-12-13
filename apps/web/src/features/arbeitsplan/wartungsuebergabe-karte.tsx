import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, FileDown, FileSignature, Loader2, Mail, Pencil, Undo2, Upload } from "lucide-react";
import type {
  WartungsereignisDetail,
  WartungsrueckgabeDaten,
  WartungsuebergabeDaten,
  WartungsuebergabeStatusCode,
  WartungsuebergabeView,
} from "@schichtbuch/shared";
import { WARTUNGSUEBERGABE_STATUS_LABELS } from "@schichtbuch/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RequirePermission } from "@/features/auth/protected-route";
import { useAuth } from "@/features/auth/auth-context";
import { cn } from "@/lib/utils";
import {
  useAktualisiereUebergabe,
  useErstelleUebergabe,
  useLadeSigniertHoch,
  useSpeichereRueckgabe,
} from "./wartung-queries";
import { ladeDateiHerunter } from "./wartung-api";
import { formatTag, formatWerkszeit } from "./wartung-format";

const SCHRITTE: WartungsuebergabeStatusCode[] = ["ENTWURF", "VERSENDET", "ABGESCHLOSSEN"];

const fehlerText = (e: unknown): string | null => {
  if (!e) return null;
  const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data
    ?.message;
  return Array.isArray(m) ? m.join(" ") : (m ?? "Die Aktion ist fehlgeschlagen.");
};

/** ISO → Wert für <input type="datetime-local"> (Gerätezeit). */
function alsLokal(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Übergabeprotokoll zum Wartungsereignis (AP-WR-005…007). */
export function WartungsuebergabeKarte({ ereignis }: { ereignis: WartungsereignisDetail }) {
  const aktuell = ereignis.uebergaben[0] ?? null;
  const [uebergabeOffen, setUebergabeOffen] = useState(false);
  const [rueckgabeOffen, setRueckgabeOffen] = useState(false);
  const [laedt, setLaedt] = useState<string | null>(null);
  const [aktionsFehler, setAktionsFehler] = useState<string | null>(null);
  const dateiRef = useRef<HTMLInputElement>(null);
  const hochladen = useLadeSigniertHoch();
  const ohneVerteiler = ereignis.verteiler.an.length === 0;

  async function herunterladen(art: "pdf" | "mail-entwurf" | "signiert", ersatz: string) {
    if (!aktuell) return;
    setLaedt(art);
    setAktionsFehler(null);
    try {
      await ladeDateiHerunter(`/arbeitsplan/wartungsuebergaben/${aktuell.id}/${art}`, ersatz);
    } catch (e) {
      setAktionsFehler(fehlerText(e));
    } finally {
      setLaedt(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileSignature className="h-4 w-4" /> Übergabeprotokoll
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!aktuell && (
          <>
            <p className="text-muted-foreground">
              Noch keine Übergabe. Das Protokoll wird als PDF erzeugt und kann als E-Mail-Entwurf an
              den Verteiler der Anlage gegeben werden.
            </p>
            <VerteilerZeile an={ereignis.verteiler.an} cc={ereignis.verteiler.cc} />
            <RequirePermission permission="arbeitsplan:wartungsuebergabe">
              <Button onClick={() => setUebergabeOffen(true)}>
                <FileSignature className="mr-2 h-4 w-4" /> Übergabe erstellen
              </Button>
            </RequirePermission>
          </>
        )}

        {aktuell && (
          <>
            <Schritte status={aktuell.status} />

            <div className="grid gap-4 md:grid-cols-2">
              <Block titel="Übergabe an die Instandhaltung">
                {aktuell.uebergabe && (
                  <>
                    <Zeile label="Zeitpunkt" wert={formatWerkszeit(aktuell.uebergabe.zeitpunkt)} />
                    <Zeile label="Übergeben von" wert={aktuell.uebergabe.uebergebenVon} />
                    <Zeile label="Übernommen von" wert={aktuell.uebergabe.uebernommenVon} />
                    {aktuell.uebergabe.sicherheit && (
                      <Zeile label="Sicherung" wert={aktuell.uebergabe.sicherheit} />
                    )}
                  </>
                )}
              </Block>
              <Block titel="Rückgabe an die Produktion">
                {aktuell.rueckgabe ? (
                  <>
                    <Zeile label="Zeitpunkt" wert={formatWerkszeit(aktuell.rueckgabe.zeitpunkt)} />
                    <Zeile label="Zurückgegeben von" wert={aktuell.rueckgabe.zurueckgegebenVon} />
                    <Zeile label="Übernommen von" wert={aktuell.rueckgabe.uebernommenVon} />
                    <Zeile
                      label="Anlage freigegeben"
                      wert={aktuell.rueckgabe.anlageFreigegeben ? "ja" : "nein"}
                    />
                    {aktuell.rueckgabe.durchgefuehrteArbeiten && (
                      <Zeile label="Arbeiten" wert={aktuell.rueckgabe.durchgefuehrteArbeiten} />
                    )}
                  </>
                ) : (
                  <p className="text-muted-foreground">Noch nicht zurückgegeben.</p>
                )}
              </Block>
            </div>

            <div className="text-xs text-muted-foreground">
              Vorlage: {aktuell.vorlageName}
              {aktuell.vorlageVersion ? ` (Version ${aktuell.vorlageVersion})` : ""} · erstellt{" "}
              {formatWerkszeit(aktuell.erstelltAm)}
            </div>
            <VerteilerZeile an={aktuell.empfaenger.an} cc={aktuell.empfaenger.cc} />

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={!!laedt}
                onClick={() => herunterladen("pdf", "protokoll.pdf")}
              >
                {laedt === "pdf" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="mr-2 h-4 w-4" />
                )}
                PDF
              </Button>
              <RequirePermission permission="arbeitsplan:wartungsuebergabe">
                <Button
                  variant="outline"
                  disabled={!!laedt}
                  onClick={() => herunterladen("mail-entwurf", "uebergabe.eml")}
                  title="Öffnet als bearbeitbaren Entwurf mit PDF-Anhang – gesendet wird erst durch dich."
                >
                  {laedt === "mail-entwurf" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="mr-2 h-4 w-4" />
                  )}
                  E-Mail-Entwurf
                </Button>
                {aktuell.status === "ENTWURF" && (
                  <Button variant="outline" onClick={() => setUebergabeOffen(true)}>
                    <Pencil className="mr-2 h-4 w-4" /> Bearbeiten
                  </Button>
                )}
                <Button variant="outline" onClick={() => setRueckgabeOffen(true)}>
                  <Undo2 className="mr-2 h-4 w-4" />{" "}
                  {aktuell.rueckgabe ? "Rückgabe ändern" : "Rückgabe erfassen"}
                </Button>
                <Button
                  variant="outline"
                  disabled={hochladen.isPending}
                  onClick={() => dateiRef.current?.click()}
                >
                  {hochladen.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  Unterschriebenes Protokoll{" "}
                  {aktuell.hatSigniertesDokument ? "ersetzen" : "hochladen"}
                </Button>
                <input
                  ref={dateiRef}
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) hochladen.mutate({ id: aktuell.id, file });
                    e.target.value = "";
                  }}
                />
              </RequirePermission>
              {aktuell.hatSigniertesDokument && (
                <Button
                  variant="outline"
                  disabled={!!laedt}
                  onClick={() => herunterladen("signiert", "unterschrieben")}
                >
                  {laedt === "signiert" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileSignature className="mr-2 h-4 w-4" />
                  )}
                  Unterschriebenes ansehen
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Der E-Mail-Entwurf öffnet sich in Outlook als neue Nachricht mit PDF-Anhang und
              Verteiler – versendet wird erst, wenn du auf „Senden" klickst.
            </p>
          </>
        )}

        {ohneVerteiler && (
          <Alert variant="warning">
            <AlertDescription>
              Für diese Anlage ist kein Verteiler hinterlegt.{" "}
              <RequirePermission permission="arbeitsplan:admin">
                <Link to="/arbeitsplan/wartung/anlagen" className="underline">
                  Verteiler pflegen
                </Link>
              </RequirePermission>
            </AlertDescription>
          </Alert>
        )}
        {(aktionsFehler || hochladen.error) && (
          <Alert variant="destructive">
            <AlertDescription>{aktionsFehler ?? fehlerText(hochladen.error)}</AlertDescription>
          </Alert>
        )}
      </CardContent>

      <UebergabeDialog
        open={uebergabeOffen}
        onOpenChange={setUebergabeOffen}
        ereignis={ereignis}
        vorhanden={aktuell?.status === "ENTWURF" ? aktuell : null}
      />
      {aktuell && (
        <RueckgabeDialog
          open={rueckgabeOffen}
          onOpenChange={setRueckgabeOffen}
          uebergabe={aktuell}
        />
      )}
    </Card>
  );
}

function Schritte({ status }: { status: WartungsuebergabeStatusCode }) {
  const index = SCHRITTE.indexOf(status);
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {SCHRITTE.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
              i < index && "border-success/40 bg-success/10 text-success",
              i === index && "border-primary bg-primary text-primary-foreground",
              i > index && "border-border text-muted-foreground",
            )}
          >
            {i < index && <Check className="h-3 w-3" />}
            {i + 1}. {WARTUNGSUEBERGABE_STATUS_LABELS[s]}
          </span>
          {i < SCHRITTE.length - 1 && <span className="text-muted-foreground">→</span>}
        </li>
      ))}
    </ol>
  );
}

function Block({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border p-3">
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {titel}
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Zeile({ label, wert }: { label: string; wert: string }) {
  return (
    <div className="flex gap-3">
      <span className="w-32 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 whitespace-pre-wrap break-words">{wert}</span>
    </div>
  );
}

function VerteilerZeile({ an, cc }: { an: string[]; cc: string[] }) {
  if (an.length + cc.length === 0) return null;
  return (
    <div className="text-xs text-muted-foreground">
      <span className="font-medium">Verteiler:</span> {an.join(", ") || "–"}
      {cc.length > 0 && <> · CC: {cc.join(", ")}</>}
    </div>
  );
}

function UebergabeDialog({
  open,
  onOpenChange,
  ereignis,
  vorhanden,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  ereignis: WartungsereignisDetail;
  vorhanden: WartungsuebergabeView | null;
}) {
  const { user } = useAuth();
  const erstellen = useErstelleUebergabe();
  const aendern = useAktualisiereUebergabe();
  const mutation = vorhanden ? aendern : erstellen;
  const [zeitpunkt, setZeitpunkt] = useState("");
  const [von, setVon] = useState("");
  const [an, setAn] = useState("");
  const [sicherheit, setSicherheit] = useState("");
  const [bemerkung, setBemerkung] = useState("");

  useEffect(() => {
    if (!open) return;
    const d = vorhanden?.uebergabe;
    setZeitpunkt(alsLokal(d?.zeitpunkt ?? ereignis.beginn));
    setVon(d?.uebergebenVon ?? "");
    setAn(d?.uebernommenVon ?? user?.name ?? "");
    setSicherheit(d?.sicherheit ?? "");
    setBemerkung(d?.bemerkung ?? "");
    erstellen.reset();
    aendern.reset();
  }, [open]);

  function speichern() {
    const daten: WartungsuebergabeDaten = {
      zeitpunkt: new Date(zeitpunkt).toISOString(),
      uebergebenVon: von.trim(),
      uebernommenVon: an.trim(),
      sicherheit: sicherheit.trim() || null,
      bemerkung: bemerkung.trim() || null,
    };
    const fertig = { onSuccess: () => onOpenChange(false) };
    if (vorhanden) aendern.mutate({ id: vorhanden.id, uebergabe: daten }, fertig);
    else erstellen.mutate({ ereignisId: ereignis.id, uebergabe: daten }, fertig);
  }

  const gueltig = !!zeitpunkt && von.trim() && an.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{vorhanden ? "Übergabe bearbeiten" : "Übergabe erstellen"}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {ereignis.anlageKennung} · {formatTag(ereignis.beginn)}
          {ereignis.aufgabenImZeitraum.length > 0 &&
            ` · ${ereignis.aufgabenImZeitraum.length} Aufgaben werden ins Protokoll übernommen`}
        </p>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ue-zeit">Zeitpunkt der Übergabe</Label>
            <Input
              id="ue-zeit"
              type="datetime-local"
              value={zeitpunkt}
              onChange={(e) => setZeitpunkt(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ue-von">Übergeben von (Produktion)</Label>
              <Input id="ue-von" value={von} onChange={(e) => setVon(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ue-an">Übernommen von (Instandhaltung)</Label>
              <Input id="ue-an" value={an} onChange={(e) => setAn(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ue-sich">Freischaltung / Sicherungsmaßnahmen</Label>
            <Textarea
              id="ue-sich"
              rows={2}
              value={sicherheit}
              onChange={(e) => setSicherheit(e.target.value)}
              placeholder="z. B. Hauptschalter aus, Schloss gesetzt"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ue-bem">Bemerkung</Label>
            <Textarea
              id="ue-bem"
              rows={2}
              value={bemerkung}
              onChange={(e) => setBemerkung(e.target.value)}
            />
          </div>
          {mutation.error && (
            <Alert variant="destructive">
              <AlertDescription>{fehlerText(mutation.error)}</AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button onClick={speichern} disabled={!gueltig || mutation.isPending}>
            {mutation.isPending ? "Erzeuge PDF…" : vorhanden ? "Speichern" : "Protokoll erzeugen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RueckgabeDialog({
  open,
  onOpenChange,
  uebergabe,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  uebergabe: WartungsuebergabeView;
}) {
  const { user } = useAuth();
  const mutation = useSpeichereRueckgabe();
  const [zeitpunkt, setZeitpunkt] = useState("");
  const [von, setVon] = useState("");
  const [an, setAn] = useState("");
  const [arbeiten, setArbeiten] = useState("");
  const [freigegeben, setFreigegeben] = useState(true);
  const [bemerkung, setBemerkung] = useState("");

  useEffect(() => {
    if (!open) return;
    const r = uebergabe.rueckgabe;
    setZeitpunkt(alsLokal(r?.zeitpunkt ?? new Date().toISOString()));
    setVon(r?.zurueckgegebenVon ?? user?.name ?? "");
    setAn(r?.uebernommenVon ?? uebergabe.uebergabe?.uebergebenVon ?? "");
    setArbeiten(r?.durchgefuehrteArbeiten ?? "");
    setFreigegeben(r?.anlageFreigegeben ?? true);
    setBemerkung(r?.bemerkung ?? "");
    mutation.reset();
  }, [open]);

  function speichern() {
    const daten: WartungsrueckgabeDaten = {
      zeitpunkt: new Date(zeitpunkt).toISOString(),
      zurueckgegebenVon: von.trim(),
      uebernommenVon: an.trim(),
      durchgefuehrteArbeiten: arbeiten.trim() || null,
      anlageFreigegeben: freigegeben,
      bemerkung: bemerkung.trim() || null,
    };
    mutation.mutate(
      { id: uebergabe.id, rueckgabe: daten },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Rückgabe an die Produktion</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="rg-zeit">Zeitpunkt der Rückgabe</Label>
            <Input
              id="rg-zeit"
              type="datetime-local"
              value={zeitpunkt}
              onChange={(e) => setZeitpunkt(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rg-von">Zurückgegeben von (Instandhaltung)</Label>
              <Input id="rg-von" value={von} onChange={(e) => setVon(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rg-an">Übernommen von (Produktion)</Label>
              <Input id="rg-an" value={an} onChange={(e) => setAn(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rg-arb">Durchgeführte Arbeiten / offene Punkte</Label>
            <Textarea
              id="rg-arb"
              rows={3}
              value={arbeiten}
              onChange={(e) => setArbeiten(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={freigegeben} onCheckedChange={setFreigegeben} />
            Anlage für die Produktion freigegeben
          </label>
          <div className="space-y-1.5">
            <Label htmlFor="rg-bem">Bemerkung</Label>
            <Textarea
              id="rg-bem"
              rows={2}
              value={bemerkung}
              onChange={(e) => setBemerkung(e.target.value)}
            />
          </div>
          {mutation.error && (
            <Alert variant="destructive">
              <AlertDescription>{fehlerText(mutation.error)}</AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button
            onClick={speichern}
            disabled={!zeitpunkt || !von.trim() || !an.trim() || mutation.isPending}
          >
            {mutation.isPending ? "Speichern…" : "Rückgabe speichern"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
