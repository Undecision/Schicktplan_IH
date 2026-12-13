import { useEffect } from "react";
import { useForm } from "react-hook-form";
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
import { useUpdateRueckmeldung } from "./queries";
import type { RueckmeldungView } from "./types";

type FormWerte = { text: string; grund: string };

/** Nachträgliche Korrektur von Text/Begründung einer Rückmeldung (Status bleibt). */
export function RueckmeldungEditDialog({
  rueckmeldung,
  onOpenChange,
}: {
  rueckmeldung: RueckmeldungView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useUpdateRueckmeldung();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormWerte>();

  useEffect(() => {
    if (rueckmeldung) reset({ text: rueckmeldung.text, grund: rueckmeldung.grund ?? "" });
  }, [rueckmeldung, reset]);

  const onSubmit = handleSubmit((werte) => {
    if (!rueckmeldung) return;
    mutation.mutate(
      { id: rueckmeldung.id, payload: { text: werte.text, grund: werte.grund || null } },
      { onSuccess: () => onOpenChange(false) },
    );
  });

  return (
    <Dialog open={!!rueckmeldung} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rückmeldung ändern</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="r-text">Rückmeldetext</Label>
            <Textarea
              id="r-text"
              rows={4}
              {...register("text", { required: "Text ist erforderlich." })}
            />
            {errors.text && <p className="text-sm text-destructive">{errors.text.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-grund">Begründung (optional)</Label>
            <Input id="r-grund" {...register("grund")} />
          </div>
          <p className="text-xs text-muted-foreground">
            Die Statusentscheidung bleibt unverändert – nur Text/Begründung werden korrigiert.
          </p>
          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Die Änderung konnte nicht gespeichert werden."}
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Speichern…" : "Speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
