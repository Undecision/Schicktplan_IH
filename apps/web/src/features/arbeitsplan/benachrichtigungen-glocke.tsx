import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { useBenachrichtigungen, useMarkiereAlleGelesen, useMarkiereGelesen } from "./queries";
import { formatDatumZeit } from "./format";

/**
 * In-App-Benachrichtigungs-Glocke (D01). Nur sichtbar für Nutzer mit Zugriff
 * auf das Modul „Arbeitsplan". Pollt im Hintergrund und verlinkt auf die Aufgabe.
 */
export function BenachrichtigungenGlocke() {
  const { hasPermission } = useAuth();
  const aktiv = hasPermission("arbeitsplan:aufgaben:read:eigene");
  const navigate = useNavigate();
  const { data } = useBenachrichtigungen(aktiv);
  const markGelesen = useMarkiereGelesen();
  const markAlle = useMarkiereAlleGelesen();

  if (!aktiv) return null;

  const ungelesen = data?.ungelesen ?? 0;
  const eintraege = data?.eintraege ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Benachrichtigungen">
          <Bell className="h-5 w-5" />
          {ungelesen > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {ungelesen > 9 ? "9+" : ungelesen}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-semibold">Benachrichtigungen</span>
          {ungelesen > 0 && (
            <button
              type="button"
              onClick={() => markAlle.mutate()}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Alle gelesen
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {eintraege.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Keine Benachrichtigungen.
            </p>
          ) : (
            eintraege.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  if (!b.gelesenAm) markGelesen.mutate(b.id);
                  if (b.aufgabeId) navigate(`/arbeitsplan/aufgaben/${b.aufgabeId}`);
                }}
                className={`block w-full border-b border-border px-3 py-2 text-left last:border-0 hover:bg-muted ${
                  b.gelesenAm ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-start gap-2">
                  {!b.gelesenAm && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{b.titel}</p>
                    <p className="text-xs text-muted-foreground">{b.text}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDatumZeit(b.createdAt)}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
