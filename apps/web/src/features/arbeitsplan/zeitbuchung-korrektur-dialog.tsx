import { useEffect } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useKorrigiereZeitbuchung } from "./queries";
import { toDatetimeLocal } from "./format";
import type { ZeitbuchungView } from "./types";

const schema = z
  .object({
    beginn: z.string().min(1, "Beginn erforderlich."),
    ende: z.string().min(1, "Ende erforderlich."),
    grund: z.string().trim().min(1, "Begründung ist erforderlich."),
  })
  .refine((v) => new Date(v.ende).getTime() > new Date(v.beginn).getTime(), {
    path: ["ende"],
    message: "Das Ende muss nach dem Beginn liegen.",
  });

type FormWerte = z.infer<typeof schema>;

/** Korrektur einer Zeitbuchung (E15): neue Version, Altwert bleibt entwertet erhalten. */
export function ZeitbuchungKorrekturDialog({
  buchung,
  onOpenChange,
}: {
  buchung: ZeitbuchungView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useKorrigiereZeitbuchung();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormWerte>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (buchung) {
      reset({
        beginn: toDatetimeLocal(new Date(buchung.beginn)),
        ende: toDatetimeLocal(new Date(buchung.ende)),
        grund: "",
      });
    }
  }, [buchung, reset]);

  const onSubmit = handleSubmit((werte) => {
    if (!buchung) return;
    mutation.mutate(
      {
        id: buchung.id,
        payload: {
          beginn: new Date(werte.beginn).toISOString(),
          ende: new Date(werte.ende).toISOString(),
          grund: werte.grund,
        },
      },
      { onSuccess: () => onOpenChange(false) },
    );
  });

  return (
    <Dialog open={!!buchung} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Zeitbuchung korrigieren</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="k-beginn">Beginn</Label>
            <Input id="k-beginn" type="datetime-local" {...register("beginn")} />
            {errors.beginn && <p className="text-sm text-destructive">{errors.beginn.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="k-ende">Ende</Label>
            <Input id="k-ende" type="datetime-local" {...register("ende")} />
            {errors.ende && <p className="text-sm text-destructive">{errors.ende.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="k-grund">Begründung der Korrektur</Label>
            <Textarea id="k-grund" rows={2} {...register("grund")} />
            {errors.grund && <p className="text-sm text-destructive">{errors.grund.message}</p>}
          </div>
          <p className="text-xs text-muted-foreground">
            Die alte Buchung bleibt als entwertete Version erhalten (Historie).
          </p>
          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Die Korrektur konnte nicht gespeichert werden."}
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Speichern…" : "Korrektur speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
