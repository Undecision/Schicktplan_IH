import { ArrowDown, ArrowUp, ChevronsUpDown, Filter } from "lucide-react";
import type { IhAuftragSortFeld } from "@schichtbuch/shared";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Klickbarer Spaltenkopf mit Dreiklang-Sortierung (keine → auf → ab → keine). */
export function SortKopf({
  label,
  feld,
  sortBy,
  sortDir,
  onSort,
  className,
}: {
  label: string;
  feld: IhAuftragSortFeld;
  sortBy: IhAuftragSortFeld | undefined;
  sortDir: "asc" | "desc";
  onSort: (feld: IhAuftragSortFeld | undefined, dir: "asc" | "desc") => void;
  className?: string;
}) {
  const aktiv = sortBy === feld;
  const weiter = () => {
    if (!aktiv) onSort(feld, "asc");
    else if (sortDir === "asc") onSort(feld, "desc");
    else onSort(undefined, "asc");
  };
  return (
    <button
      type="button"
      onClick={weiter}
      className={cn(
        "flex items-center gap-1 hover:text-foreground",
        aktiv && "text-foreground",
        className,
      )}
    >
      {label}
      {aktiv ? (
        sortDir === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5" />
        ) : (
          <ArrowDown className="h-3.5 w-3.5" />
        )
      ) : (
        <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" />
      )}
    </button>
  );
}

/** Mehrfachauswahl-Spaltenfilter (Werte + Option „(Ohne)"). */
export function MehrfachFilter({
  optionen,
  auswahl,
  onAuswahl,
  ohne,
  onOhne,
}: {
  optionen: { id: string; name: string }[];
  auswahl: string[];
  onAuswahl: (ids: string[]) => void;
  ohne: boolean;
  onOhne: (v: boolean) => void;
}) {
  const anzahl = auswahl.length + (ohne ? 1 : 0);
  const aktiv = anzahl > 0;
  const umschalten = (id: string) =>
    onAuswahl(auswahl.includes(id) ? auswahl.filter((x) => x !== id) : [...auswahl, id]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 w-full justify-between font-normal",
            aktiv && "border-primary text-primary",
          )}
        >
          <span className="truncate">{aktiv ? `${anzahl} gewählt` : "Alle"}</span>
          <Filter className="ml-1 h-3.5 w-3.5 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-72 w-56 overflow-auto">
        {optionen.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.id}
            checked={auswahl.includes(o.id)}
            onCheckedChange={() => umschalten(o.id)}
            onSelect={(e) => e.preventDefault()}
          >
            {o.name}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={ohne}
          onCheckedChange={() => onOhne(!ohne)}
          onSelect={(e) => e.preventDefault()}
        >
          (Ohne)
        </DropdownMenuCheckboxItem>
        {aktiv && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                onAuswahl([]);
                onOhne(false);
              }}
            >
              Zurücksetzen
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Einfachauswahl-Spaltenfilter für den SAP-Status. */
export function StatusFilter({
  value,
  onChange,
}: {
  value: "offen" | "abgeschlossen" | undefined;
  onChange: (v: "offen" | "abgeschlossen" | undefined) => void;
}) {
  const label = value === "offen" ? "offen" : value === "abgeschlossen" ? "abgeschl." : "Alle";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-8 w-full justify-between font-normal",
            value && "border-primary text-primary",
          )}
        >
          <span className="truncate">{label}</span>
          <Filter className="ml-1 h-3.5 w-3.5 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-40">
        <DropdownMenuRadioGroup
          value={value ?? "alle"}
          onValueChange={(v) =>
            onChange(v === "alle" ? undefined : (v as "offen" | "abgeschlossen"))
          }
        >
          <DropdownMenuRadioItem value="alle">Alle</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="offen">offen</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="abgeschlossen">abgeschlossen</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
