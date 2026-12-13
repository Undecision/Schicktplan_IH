import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useBenutzerAuswahl } from "./queries";
import { useDuplizierenAufgabe } from "./planung-queries";
import type { AufgabeView } from "./types";

type FormWerte = { hauptverantwortlicherId: string; faelligkeit: string; plantermin: string };

function datumInput(iso: string | null | undefined): string {
  return iso ? new Date(iso).toISOString().slice(0, 10) : "";
}

/**
 * Duplizieren einer Aufgabe (D07) mit vorheriger Wahl von Zuständigkeit
 * (Hauptverantwortlicher) und Umsetzungszeitpunkt (Plantermin/Fälligkeit).
 */
export function DuplizierenDialog({
  aufgabe,
  onOpenChange,
}: {
  aufgabe: AufgabeView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const benutzer = useBenutzerAuswahl();
  const mutation = useDuplizierenAufgabe();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<FormWerte>();

  useEffect(() => {
    if (!aufgabe) return;
    const hv = aufgabe.mitarbeiter.find(
      (m) => m.gueltigBis === null && m.rolle === "HAUPTVERANTWORTLICH",
    );
    reset({
      hauptverantwortlicherId: hv?.userId ?? "",
      faelligkeit: datumInput(aufgabe.faelligkeit),
      plantermin: datumInput(aufgabe.aktPlantermin ?? aufgabe.ursprPlantermin),
    });
  }, [aufgabe, reset]);

  const benutzerOptionen = useMemo(
    () => (benutzer.data ?? []).map((b) => ({ value: b.id, label: b.name })),
    [benutzer.data],
  );

  const onSubmit = handleSubmit((werte) => {
    if (!aufgabe) return;
    mutation.mutate(
      {
        id: aufgabe.id,
        payload: {
          hauptverantwortlicherId: werte.hauptverantwortlicherId || null,
          faelligkeit: werte.faelligkeit ? new Date(werte.faelligkeit).toISOString() : null,
          plantermin: werte.plantermin ? new Date(werte.plantermin).toISOString() : null,
        },
      },
      {
        onSuccess: (neu) => {
          onOpenChange(false);
          navigate(`/arbeitsplan/aufgaben/${neu.id}`);
        },
      },
    );
  });

  return (
    <Dialog open={!!aufgabe} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Aufgabe duplizieren</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Kopie als neue Aufgabe (Status „Geplant", ohne alte Rückmeldungen/Zeiten). Zuständigkeit
            und Termine können jetzt angepasst werden.
          </p>
          <div className="space-y-1.5">
            <Label>Hauptverantwortlicher</Label>
            <Controller
              control={control}
              name="hauptverantwortlicherId"
              rules={{ required: "Hauptverantwortlicher ist erforderlich." }}
              render={({ field }) => (
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  options={benutzerOptionen}
                  placeholder="Mitarbeiter…"
                />
              )}
            />
            {errors.hauptverantwortlicherId && (
              <p className="text-sm text-destructive">{errors.hauptverantwortlicherId.message}</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="d-plantermin">Plantermin</Label>
              <Input id="d-plantermin" type="date" {...register("plantermin")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d-faelligkeit">Fälligkeit</Label>
              <Input id="d-faelligkeit" type="date" {...register("faelligkeit")} />
            </div>
          </div>
          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Die Aufgabe konnte nicht dupliziert werden."}
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Duplizieren…" : "Duplizieren"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
