import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import {
  useCreateZuordnung,
  useFachbereiche,
  useGewerke,
  useUpdateZuordnung,
  useZuordnungen,
} from "./planung-queries";

/**
 * Pflege der Zuordnung SAP-Arbeitsplatz (VerArbPl) → Fachbereich/Gewerk.
 * Die Tabelle füllt sich beim Import automatisch mit den vorkommenden
 * Arbeitsplätzen; Codes können hier auch manuell ergänzt werden.
 */
export function ArbeitsplatzZuordnungDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const zuordnungen = useZuordnungen();
  const fachbereiche = useFachbereiche();
  const gewerke = useGewerke();
  const update = useUpdateZuordnung();
  const create = useCreateZuordnung();
  const [neuerCode, setNeuerCode] = useState("");

  const fbOptionen = useMemo(
    () => (fachbereiche.data ?? []).map((f) => ({ value: f.id, label: f.name })),
    [fachbereiche.data],
  );
  const gwOptionen = useMemo(
    () => (gewerke.data ?? []).map((g) => ({ value: g.id, label: g.name })),
    [gewerke.data],
  );

  const addCode = () => {
    const code = neuerCode.trim();
    if (!code) return;
    create.mutate(code, { onSuccess: () => setNeuerCode("") });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Arbeitsplatz-Zuordnung (SAP → Fachbereich / Gewerk)</DialogTitle>
        </DialogHeader>

        <p className="text-sm text-muted-foreground">
          Jedem SAP-Arbeitsplatz (VerArbPl) kann ein Fachbereich und ein Gewerk zugeordnet werden.
          Beim Import gewinnt die spezifischste (längste) Übereinstimmung – z. B. deckt „TS-EL" alle
          „TS-EL-…" ab.
        </p>

        <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
          <div className="grid grid-cols-[8rem_1fr_1fr] gap-2 text-xs font-semibold text-muted-foreground">
            <span>Arbeitsplatz</span>
            <span>Fachbereich</span>
            <span>Gewerk</span>
          </div>
          {zuordnungen.isLoading && <p className="text-sm text-muted-foreground">Lädt…</p>}
          {(zuordnungen.data ?? []).map((z) => (
            <div key={z.id} className="grid grid-cols-[8rem_1fr_1fr] items-center gap-2">
              <span className="truncate font-mono text-sm" title={z.arbeitsplatz}>
                {z.arbeitsplatz}
              </span>
              <Combobox
                value={z.fachbereichId ?? ""}
                onChange={(fachbereichId) =>
                  update.mutate({ id: z.id, payload: { fachbereichId: fachbereichId || null } })
                }
                options={fbOptionen}
                placeholder="–"
                emptyOption="– kein –"
              />
              <Combobox
                value={z.gewerkId ?? ""}
                onChange={(gewerkId) =>
                  update.mutate({ id: z.id, payload: { gewerkId: gewerkId || null } })
                }
                options={gwOptionen}
                placeholder="–"
                emptyOption="– kein –"
              />
            </div>
          ))}
          {zuordnungen.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Noch keine Einträge – beim ersten SAP-Import werden die Arbeitsplätze automatisch
              angelegt, oder unten manuell ergänzen.
            </p>
          )}
        </div>

        <div className="flex items-end gap-2 border-t border-border pt-3">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium">Arbeitsplatz-Code ergänzen</label>
            <Input
              value={neuerCode}
              onChange={(e) => setNeuerCode(e.target.value)}
              placeholder="z. B. PRO oder TWI5"
              onKeyDown={(e) => e.key === "Enter" && addCode()}
            />
          </div>
          <Button
            variant="outline"
            onClick={addCode}
            disabled={create.isPending || !neuerCode.trim()}
          >
            <Plus className="mr-2 h-4 w-4" /> Hinzufügen
          </Button>
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Fertig</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
