import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateRueckmeldungRequest,
  CreateZeitbuchungRequest,
  KorrekturZeitbuchungRequest,
  UpdateRueckmeldungRequest,
} from "@schichtbuch/shared";
import {
  createRueckmeldung,
  updateRueckmeldung,
  createZeitbuchung,
  fetchAufgabe,
  fetchBenachrichtigungen,
  fetchBenutzer,
  fetchMeineAufgaben,
  fetchSchichten,
  fetchTagesuebersicht,
  korrigiereZeitbuchung,
  markiereAlleGelesen,
  markiereGelesen,
} from "./api";

const ARBEITSPLAN_KEY = ["arbeitsplan"];

export function useMeineAufgaben() {
  return useQuery({
    queryKey: [...ARBEITSPLAN_KEY, "meine-aufgaben"],
    queryFn: fetchMeineAufgaben,
  });
}

export function useAufgabe(id: string | undefined) {
  return useQuery({
    queryKey: [...ARBEITSPLAN_KEY, "aufgabe", id],
    queryFn: () => fetchAufgabe(id as string),
    enabled: !!id,
  });
}

export function useSchichten() {
  return useQuery({ queryKey: ["schicht-definitionen"], queryFn: fetchSchichten });
}

export function useBenutzerAuswahl() {
  return useQuery({ queryKey: ["users-auswahl"], queryFn: fetchBenutzer });
}

function invalidateAufgaben(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ARBEITSPLAN_KEY });
}

export function useCreateRueckmeldung(aufgabeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRueckmeldungRequest) => createRueckmeldung(aufgabeId, payload),
    onSuccess: () => invalidateAufgaben(queryClient),
  });
}

export function useUpdateRueckmeldung() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateRueckmeldungRequest }) =>
      updateRueckmeldung(id, payload),
    onSuccess: () => invalidateAufgaben(queryClient),
  });
}

export function useCreateZeitbuchung() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateZeitbuchungRequest) => createZeitbuchung(payload),
    onSuccess: () => invalidateAufgaben(queryClient),
  });
}

export function useKorrigiereZeitbuchung() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: KorrekturZeitbuchungRequest }) =>
      korrigiereZeitbuchung(id, payload),
    onSuccess: () => invalidateAufgaben(queryClient),
  });
}

export function useTagesuebersicht(datum: string) {
  return useQuery({
    queryKey: [...ARBEITSPLAN_KEY, "tagesuebersicht", datum],
    queryFn: () => fetchTagesuebersicht(datum),
    enabled: !!datum,
  });
}

const BENACHRICHTIGUNGEN_KEY = [...ARBEITSPLAN_KEY, "benachrichtigungen"];

export function useBenachrichtigungen(enabled = true) {
  return useQuery({
    queryKey: BENACHRICHTIGUNGEN_KEY,
    queryFn: fetchBenachrichtigungen,
    enabled,
    // Für die Glocke regelmäßig aktualisieren (In-App, kein Websocket nötig).
    refetchInterval: 60_000,
  });
}

export function useMarkiereGelesen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markiereGelesen(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BENACHRICHTIGUNGEN_KEY }),
  });
}

export function useMarkiereAlleGelesen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markiereAlleGelesen(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BENACHRICHTIGUNGEN_KEY }),
  });
}
