import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import {
  EintragStatus,
  EintragTyp,
  PRIORITAETEN,
  PRIORITAET_LABELS,
  Prioritaet,
} from "@schichtbuch/shared";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useCreateEintrag, useFormOptions } from "@/features/eintraege/queries";
import type { AufgabeView, RueckmeldungView } from "./types";

type FormWerte = {
  schichtId: string;
  gewerkId: string;
  fachbereichId: string;
  technischerPlatzId: string;
  prioritaet: Prioritaet;
  stoerung: string;
  ursache: string;
  korrekturmassnahme: string;
};

/**
 * Erzeugt aus einer Rückmeldung einen Schichtbucheintrag (Störung). Felder sind
 * aus Aufgabe/IH-Auftrag/Rückmeldung vorbelegt und vor dem Speichern editierbar.
 */
export function SchichtbuchAusRueckmeldungDialog({
  aufgabe,
  rueckmeldung,
  onOpenChange,
}: {
  aufgabe: AufgabeView;
  rueckmeldung: RueckmeldungView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: options } = useFormOptions();
  const mutation = useCreateEintrag();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<FormWerte>();

  useEffect(() => {
    if (!rueckmeldung) return;
    reset({
      schichtId: aufgabe.schichtId ?? "",
      gewerkId: "",
      fachbereichId: aufgabe.fachbereichId ?? "",
      technischerPlatzId: "",
      prioritaet: aufgabe.prioritaet,
      stoerung: aufgabe.ihAuftrag.efStoerung ?? aufgabe.kurztext,
      ursache: aufgabe.ihAuftrag.efUrsache ?? "",
      korrekturmassnahme: aufgabe.ihAuftrag.efKorrektur ?? rueckmeldung.text,
    });
  }, [rueckmeldung, aufgabe, reset]);

  const opt = (list: { id: string; name: string }[] | undefined) =>
    (list ?? []).map((o) => ({ value: o.id, label: o.name }));
  const gewerke = useMemo(() => opt(options?.gewerke), [options]);
  const fachbereiche = useMemo(() => opt(options?.fachbereiche), [options]);
  const schichten = useMemo(() => opt(options?.schichten), [options]);
  const plaetze = useMemo(
    () => (options?.technischePlaetze ?? []).map((p) => ({ value: p.id, label: p.name })),
    [options],
  );

  const onSubmit = handleSubmit((werte) => {
    if (!rueckmeldung) return;
    mutation.mutate(
      {
        typ: EintragTyp.STOERUNG,
        zeitpunkt: new Date().toISOString(),
        schichtId: werte.schichtId,
        gewerkId: werte.gewerkId,
        fachbereichId: werte.fachbereichId,
        technischerPlatzId: werte.technischerPlatzId,
        prioritaet: werte.prioritaet,
        status: EintragStatus.OFFEN,
        stoerung: werte.stoerung,
        ursache: werte.ursache,
        korrekturmassnahme: werte.korrekturmassnahme,
        sapIhAuftrag: aufgabe.ihAuftrag.sapAuftragsnummer,
        easyFlowTag: aufgabe.ihAuftrag.easyFlowTag,
      },
      {
        onSuccess: (eintrag) => {
          onOpenChange(false);
          navigate(`/schichtbuch/${eintrag.id}`);
        },
      },
    );
  });

  return (
    <Dialog open={!!rueckmeldung} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Schichtbucheintrag aus Rückmeldung</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-xs text-muted-foreground">
            SAP-Auftrag {aufgabe.ihAuftrag.sapAuftragsnummer}
            {aufgabe.ihAuftrag.easyFlowTag ? ` · TAG ${aufgabe.ihAuftrag.easyFlowTag}` : ""}
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="sb-text">Störungsbeschreibung</Label>
            <Textarea
              id="sb-text"
              rows={3}
              {...register("stoerung", { required: "Beschreibung ist erforderlich." })}
            />
            {errors.stoerung && (
              <p className="text-sm text-destructive">{errors.stoerung.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-ursache">Ursache</Label>
            <Textarea
              id="sb-ursache"
              rows={2}
              {...register("ursache", { required: "Ursache ist erforderlich." })}
            />
            {errors.ursache && <p className="text-sm text-destructive">{errors.ursache.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-korrektur">Korrekturmaßnahme</Label>
            <Textarea
              id="sb-korrektur"
              rows={2}
              {...register("korrekturmassnahme", {
                required: "Korrekturmaßnahme ist erforderlich.",
              })}
            />
            {errors.korrekturmassnahme && (
              <p className="text-sm text-destructive">{errors.korrekturmassnahme.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Feld label="Schicht" fehler={errors.schichtId?.message}>
              <Controller
                control={control}
                name="schichtId"
                rules={{ required: "Schicht wählen." }}
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
                    options={schichten}
                    placeholder="Schicht…"
                  />
                )}
              />
            </Feld>
            <Feld label="Gewerk" fehler={errors.gewerkId?.message}>
              <Controller
                control={control}
                name="gewerkId"
                rules={{ required: "Gewerk wählen." }}
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
                    options={gewerke}
                    placeholder="Gewerk…"
                  />
                )}
              />
            </Feld>
            <Feld label="Fachbereich" fehler={errors.fachbereichId?.message}>
              <Controller
                control={control}
                name="fachbereichId"
                rules={{ required: "Fachbereich wählen." }}
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
                    options={fachbereiche}
                    placeholder="Fachbereich…"
                  />
                )}
              />
            </Feld>
            <Feld label="Technischer Platz" fehler={errors.technischerPlatzId?.message}>
              <Controller
                control={control}
                name="technischerPlatzId"
                rules={{ required: "Technischen Platz wählen." }}
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
                    options={plaetze}
                    placeholder="Platz…"
                  />
                )}
              />
            </Feld>
          </div>

          <div className="space-y-1.5">
            <Label>Priorität</Label>
            <Controller
              control={control}
              name="prioritaet"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITAETEN.map((p) => (
                      <SelectItem key={p} value={p}>
                        {PRIORITAET_LABELS[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Der Schichtbucheintrag konnte nicht angelegt werden."}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Anlegen…" : "Eintrag anlegen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Feld({
  label,
  fehler,
  children,
}: {
  label: string;
  fehler?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {fehler && <p className="text-sm text-destructive">{fehler}</p>}
    </div>
  );
}
