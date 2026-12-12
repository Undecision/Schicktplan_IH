import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useCreateZeitbuchung } from "./queries";
import { toDatetimeLocal } from "./format";

const schema = z
  .object({
    beginn: z.string().min(1, "Beginn erforderlich."),
    ende: z.string().min(1, "Ende erforderlich."),
  })
  .refine((v) => new Date(v.ende).getTime() > new Date(v.beginn).getTime(), {
    path: ["ende"],
    message: "Das Ende muss nach dem Beginn liegen.",
  });

type FormWerte = z.infer<typeof schema>;

export function ZeitbuchungDialog({
  aufgabeId,
  open,
  onOpenChange,
}: {
  aufgabeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useCreateZeitbuchung();
  const [warnungen, setWarnungen] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormWerte>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) {
      const jetzt = new Date();
      const vorhin = new Date(jetzt.getTime() - 30 * 60_000);
      reset({ beginn: toDatetimeLocal(vorhin), ende: toDatetimeLocal(jetzt) });
      setWarnungen([]);
    }
  }, [open, reset]);

  const onSubmit = handleSubmit((werte) => {
    mutation.mutate(
      {
        aufgabeId,
        beginn: new Date(werte.beginn).toISOString(),
        ende: new Date(werte.ende).toISOString(),
      },
      {
        onSuccess: (data) => {
          if (data.warnungen.length > 0) {
            // Buchung wurde gespeichert – Warnung anzeigen, Dialog aber schließen.
            setWarnungen(data.warnungen);
          }
          onOpenChange(false);
        },
      },
    );
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Zeit buchen</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="beginn">Beginn</Label>
            <Input id="beginn" type="datetime-local" {...register("beginn")} />
            {errors.beginn && <p className="text-sm text-destructive">{errors.beginn.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ende">Ende</Label>
            <Input id="ende" type="datetime-local" {...register("ende")} />
            {errors.ende && <p className="text-sm text-destructive">{errors.ende.message}</p>}
          </div>

          <p className="text-xs text-muted-foreground">
            Die Dauer wird kaufmännisch auf 5-Minuten-Schritte gerundet (D09).
          </p>

          {warnungen.length > 0 && (
            <Alert variant="warning">
              <AlertDescription>{warnungen.join(" ")}</AlertDescription>
            </Alert>
          )}
          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Die Zeitbuchung konnte nicht gespeichert werden."}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Buchen…" : "Zeit buchen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
