import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { X } from "lucide-react";
import { PRIORITAETEN, PRIORITAET_LABELS, Prioritaet } from "@schichtbuch/shared";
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
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useBenutzerAuswahl, useSchichten } from "./queries";
import { useCreateAufgabe, useFachbereiche } from "./planung-queries";

const schema = z.object({
  kurztext: z.string().trim().min(1, "Kurztext ist erforderlich."),
  beschreibung: z.string().trim().min(1, "Beschreibung ist erforderlich."),
  prioritaet: z.nativeEnum(Prioritaet),
  hauptverantwortlicherId: z.string().min(1, "Hauptverantwortlicher ist erforderlich."),
  fachbereichId: z.string().min(1, "Fachbereich ist erforderlich."),
  schichtId: z.string().optional(),
  plantermin: z.string().optional(),
  faelligkeit: z.string().min(1, "Fälligkeit ist erforderlich."),
});

type FormWerte = z.infer<typeof schema>;

export function AufgabeFormDialog({
  ihAuftragId,
  vorgabeFachbereichId,
  vorgabePrioritaet,
  open,
  onOpenChange,
}: {
  ihAuftragId: string;
  vorgabeFachbereichId?: string | null;
  vorgabePrioritaet?: Prioritaet;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const benutzer = useBenutzerAuswahl();
  const schichten = useSchichten();
  const fachbereiche = useFachbereiche();
  const mutation = useCreateAufgabe();
  const [beteiligte, setBeteiligte] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormWerte>({
    resolver: zodResolver(schema),
    defaultValues: {
      prioritaet: vorgabePrioritaet ?? Prioritaet.NORMAL,
      fachbereichId: vorgabeFachbereichId ?? "",
    },
  });

  const hauptId = watch("hauptverantwortlicherId");
  const benutzerOptionen = useMemo(
    () => (benutzer.data ?? []).map((b) => ({ value: b.id, label: b.name })),
    [benutzer.data],
  );
  const beteiligteOptionen = useMemo(
    () => benutzerOptionen.filter((o) => o.value !== hauptId && !beteiligte.includes(o.value)),
    [benutzerOptionen, hauptId, beteiligte],
  );
  const schichtOptionen = useMemo(
    () => (schichten.data ?? []).map((s) => ({ value: s.id, label: s.name })),
    [schichten.data],
  );
  const fachbereichOptionen = useMemo(
    () => (fachbereiche.data ?? []).map((f) => ({ value: f.id, label: f.name })),
    [fachbereiche.data],
  );
  const nameVon = (id: string) => benutzerOptionen.find((o) => o.value === id)?.label ?? id;

  const schliessen = () => {
    reset({
      prioritaet: vorgabePrioritaet ?? Prioritaet.NORMAL,
      fachbereichId: vorgabeFachbereichId ?? "",
    });
    setBeteiligte([]);
    onOpenChange(false);
  };

  const onSubmit = handleSubmit((werte) => {
    mutation.mutate(
      {
        ihAuftragId,
        kurztext: werte.kurztext,
        beschreibung: werte.beschreibung,
        prioritaet: werte.prioritaet,
        hauptverantwortlicherId: werte.hauptverantwortlicherId,
        beteiligteIds: beteiligte,
        fachbereichId: werte.fachbereichId,
        schichtId: werte.schichtId || null,
        plantermin: werte.plantermin ? new Date(werte.plantermin).toISOString() : null,
        faelligkeit: new Date(werte.faelligkeit).toISOString(),
      },
      { onSuccess: schliessen },
    );
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Neue Aufgabe anlegen</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="kurztext">Kurztext</Label>
            <Input id="kurztext" {...register("kurztext")} />
            {errors.kurztext && (
              <p className="text-sm text-destructive">{errors.kurztext.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="beschreibung">Beschreibung</Label>
            <Textarea id="beschreibung" rows={3} {...register("beschreibung")} />
            {errors.beschreibung && (
              <p className="text-sm text-destructive">{errors.beschreibung.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
            <div className="space-y-1.5">
              <Label>Fachbereich</Label>
              <Controller
                control={control}
                name="fachbereichId"
                render={({ field }) => (
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
                    options={fachbereichOptionen}
                    placeholder="Fachbereich…"
                  />
                )}
              />
              {errors.fachbereichId && (
                <p className="text-sm text-destructive">{errors.fachbereichId.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Hauptverantwortlicher</Label>
            <Controller
              control={control}
              name="hauptverantwortlicherId"
              render={({ field }) => (
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  options={benutzerOptionen.filter((o) => !beteiligte.includes(o.value))}
                  placeholder="Mitarbeiter…"
                />
              )}
            />
            {errors.hauptverantwortlicherId && (
              <p className="text-sm text-destructive">{errors.hauptverantwortlicherId.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Weitere Beteiligte (optional)</Label>
            <Combobox
              value=""
              onChange={(id) => id && setBeteiligte((prev) => [...prev, id])}
              options={beteiligteOptionen}
              placeholder="Beteiligten hinzufügen…"
            />
            {beteiligte.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {beteiligte.map((id) => (
                  <Badge key={id} variant="secondary" className="gap-1">
                    {nameVon(id)}
                    <button
                      type="button"
                      onClick={() => setBeteiligte((prev) => prev.filter((x) => x !== id))}
                      aria-label="Entfernen"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="plantermin">Plantermin</Label>
              <Input id="plantermin" type="date" {...register("plantermin")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="faelligkeit">Fälligkeit</Label>
              <Input id="faelligkeit" type="date" {...register("faelligkeit")} />
              {errors.faelligkeit && (
                <p className="text-sm text-destructive">{errors.faelligkeit.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Schicht</Label>
              <Controller
                control={control}
                name="schichtId"
                render={({ field }) => (
                  <Combobox
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={schichtOptionen}
                    placeholder="Schicht…"
                    emptyOption="– keine –"
                  />
                )}
              />
            </div>
          </div>

          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Die Aufgabe konnte nicht angelegt werden."}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={schliessen}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Anlegen…" : "Aufgabe anlegen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
