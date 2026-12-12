import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AUFGABE_STATUS_LABELS, AufgabeStatus } from "@schichtbuch/shared";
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
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useBenutzerAuswahl, useCreateRueckmeldung, useSchichten } from "./queries";

/** Auswählbare Statusentscheidungen einer Rückmeldung (ohne GEPLANT/STORNIERT). */
const RUECKMELDE_STATUS = [
  AufgabeStatus.ERLEDIGT,
  AufgabeStatus.GESCHOBEN,
  AufgabeStatus.AN_FOLGESCHICHT,
  AufgabeStatus.NICHT_ERLEDIGT,
  AufgabeStatus.NICHT_MOEGLICH,
] as const;

const schema = z
  .object({
    statusEntscheidung: z.nativeEnum(AufgabeStatus),
    text: z.string().trim().min(1, "Rückmeldetext ist erforderlich."),
    zieltermin: z.string().optional(),
    zielschichtId: z.string().optional(),
    zielMitarbeiterId: z.string().optional(),
    grund: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.statusEntscheidung === AufgabeStatus.GESCHOBEN) {
      if (!val.zieltermin)
        ctx.addIssue({
          path: ["zieltermin"],
          code: "custom",
          message: "Neuer Plantermin erforderlich.",
        });
      if (!val.zielschichtId)
        ctx.addIssue({
          path: ["zielschichtId"],
          code: "custom",
          message: "Neue Schicht erforderlich.",
        });
    }
    if (val.statusEntscheidung === AufgabeStatus.AN_FOLGESCHICHT) {
      if (!val.zielschichtId)
        ctx.addIssue({
          path: ["zielschichtId"],
          code: "custom",
          message: "Zielschicht erforderlich.",
        });
      if (!val.zielMitarbeiterId)
        ctx.addIssue({
          path: ["zielMitarbeiterId"],
          code: "custom",
          message: "Zielmitarbeiter erforderlich.",
        });
    }
    if (val.statusEntscheidung === AufgabeStatus.NICHT_MOEGLICH && !val.grund?.trim()) {
      ctx.addIssue({ path: ["grund"], code: "custom", message: "Begründung erforderlich." });
    }
  });

type FormWerte = z.infer<typeof schema>;

export function RueckmeldeDialog({
  aufgabeId,
  open,
  onOpenChange,
}: {
  aufgabeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const schichten = useSchichten();
  const benutzer = useBenutzerAuswahl();
  const mutation = useCreateRueckmeldung(aufgabeId);

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormWerte>({
    resolver: zodResolver(schema),
    defaultValues: { statusEntscheidung: AufgabeStatus.ERLEDIGT, text: "" },
  });

  const status = watch("statusEntscheidung");
  const schichtOptionen = useMemo(
    () => (schichten.data ?? []).map((s) => ({ value: s.id, label: s.name })),
    [schichten.data],
  );
  const benutzerOptionen = useMemo(
    () => (benutzer.data ?? []).map((b) => ({ value: b.id, label: b.name })),
    [benutzer.data],
  );

  const onSubmit = handleSubmit((werte) => {
    mutation.mutate(
      {
        statusEntscheidung: werte.statusEntscheidung,
        text: werte.text,
        zieltermin: werte.zieltermin ? new Date(werte.zieltermin).toISOString() : null,
        zielschichtId: werte.zielschichtId || null,
        zielMitarbeiterId: werte.zielMitarbeiterId || null,
        grund: werte.grund || null,
      },
      {
        onSuccess: () => {
          reset({ statusEntscheidung: AufgabeStatus.ERLEDIGT, text: "" });
          onOpenChange(false);
        },
      },
    );
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rückmeldung erfassen</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Controller
              control={control}
              name="statusEntscheidung"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RUECKMELDE_STATUS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {AUFGABE_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {status === AufgabeStatus.GESCHOBEN && (
            <div className="space-y-1.5">
              <Label htmlFor="zieltermin">Neuer Plantermin</Label>
              <Input id="zieltermin" type="datetime-local" {...register("zieltermin")} />
              {errors.zieltermin && (
                <p className="text-sm text-destructive">{errors.zieltermin.message}</p>
              )}
            </div>
          )}

          {(status === AufgabeStatus.GESCHOBEN || status === AufgabeStatus.AN_FOLGESCHICHT) && (
            <div className="space-y-1.5">
              <Label>{status === AufgabeStatus.GESCHOBEN ? "Neue Schicht" : "Zielschicht"}</Label>
              <Controller
                control={control}
                name="zielschichtId"
                render={({ field }) => (
                  <Combobox
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={schichtOptionen}
                    placeholder="Schicht wählen…"
                  />
                )}
              />
              {errors.zielschichtId && (
                <p className="text-sm text-destructive">{errors.zielschichtId.message}</p>
              )}
            </div>
          )}

          {status === AufgabeStatus.AN_FOLGESCHICHT && (
            <div className="space-y-1.5">
              <Label>Zielmitarbeiter (neuer Hauptverantwortlicher)</Label>
              <Controller
                control={control}
                name="zielMitarbeiterId"
                render={({ field }) => (
                  <Combobox
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={benutzerOptionen}
                    placeholder="Mitarbeiter wählen…"
                  />
                )}
              />
              {errors.zielMitarbeiterId && (
                <p className="text-sm text-destructive">{errors.zielMitarbeiterId.message}</p>
              )}
            </div>
          )}

          {status === AufgabeStatus.NICHT_MOEGLICH && (
            <div className="space-y-1.5">
              <Label htmlFor="grund">Begründung</Label>
              <Input id="grund" {...register("grund")} placeholder="Warum nicht möglich?" />
              {errors.grund && <p className="text-sm text-destructive">{errors.grund.message}</p>}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="text">Rückmeldetext</Label>
            <Textarea id="text" rows={4} {...register("text")} />
            {errors.text && <p className="text-sm text-destructive">{errors.text.message}</p>}
          </div>

          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Die Rückmeldung konnte nicht gespeichert werden."}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Speichern…" : "Rückmeldung speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
