import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import {
  EASYFLOW_TAG_HINT,
  EASYFLOW_TAG_REGEX,
  SAP_AUFTRAG_HINT,
  SAP_AUFTRAG_REGEX,
} from "@schichtbuch/shared";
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
import { useCreateIhAuftrag, useFachbereiche } from "./planung-queries";

const schema = z.object({
  sapAuftragsnummer: z.string().regex(SAP_AUFTRAG_REGEX, SAP_AUFTRAG_HINT),
  kurztext: z.string().trim().min(1, "Kurztext ist erforderlich."),
  easyFlowTag: z
    .string()
    .optional()
    .refine((v) => !v || EASYFLOW_TAG_REGEX.test(v), EASYFLOW_TAG_HINT),
  fachbereichId: z.string().optional(),
  produktionsbereich: z.string().optional(),
});

type FormWerte = z.infer<typeof schema>;

export function IhAuftragFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const fachbereiche = useFachbereiche();
  const mutation = useCreateIhAuftrag();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<FormWerte>({ resolver: zodResolver(schema) });

  const fachbereichOptionen = useMemo(
    () => (fachbereiche.data ?? []).map((f) => ({ value: f.id, label: f.name })),
    [fachbereiche.data],
  );

  const onSubmit = handleSubmit((werte) => {
    mutation.mutate(
      {
        sapAuftragsnummer: werte.sapAuftragsnummer,
        kurztext: werte.kurztext,
        easyFlowTag: werte.easyFlowTag || null,
        fachbereichId: werte.fachbereichId || null,
        produktionsbereich: werte.produktionsbereich || null,
      },
      {
        onSuccess: (auftrag) => {
          reset();
          onOpenChange(false);
          navigate(`/arbeitsplan/planung/${auftrag.id}`);
        },
      },
    );
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Neuen IH-Auftrag anlegen</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sap">SAP-Auftragsnummer</Label>
            <Input id="sap" {...register("sapAuftragsnummer")} placeholder="z. B. 123456789" />
            {errors.sapAuftragsnummer && (
              <p className="text-sm text-destructive">{errors.sapAuftragsnummer.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="kurztext">Kurztext</Label>
            <Input id="kurztext" {...register("kurztext")} />
            {errors.kurztext && (
              <p className="text-sm text-destructive">{errors.kurztext.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tag">EasyFlow-TAG (optional)</Label>
            <Input id="tag" {...register("easyFlowTag")} />
            {errors.easyFlowTag && (
              <p className="text-sm text-destructive">{errors.easyFlowTag.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Fachbereich (optional)</Label>
            <Controller
              control={control}
              name="fachbereichId"
              render={({ field }) => (
                <Combobox
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  options={fachbereichOptionen}
                  placeholder="Fachbereich wählen…"
                  emptyOption="– kein –"
                />
              )}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pb">Produktionsbereich (optional)</Label>
            <Input id="pb" {...register("produktionsbereich")} />
          </div>

          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {(mutation.error as { response?: { data?: { message?: string } } })?.response?.data
                  ?.message ?? "Der Auftrag konnte nicht angelegt werden."}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Anlegen…" : "Anlegen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
