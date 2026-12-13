import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateAufgabeRequest,
  CreateIhAuftragRequest,
  DuplizierenAufgabeRequest,
  IhAuftragFilter,
  RueckmeldungFilter,
} from "@schichtbuch/shared";
import type { UpdateArbeitsplatzZuordnungRequest } from "@schichtbuch/shared";
import {
  aktualisiereEasyFlow,
  createAufgabe,
  createIhAuftrag,
  createZuordnung,
  duplizierenAufgabe,
  fetchFachbereiche,
  fetchGewerke,
  fetchIhAuftrag,
  fetchIhAuftraege,
  fetchImportProtokolle,
  fetchRueckmeldungsUebersicht,
  fetchZuordnungen,
  importSap,
  markiereSapAbgeschlossen,
  updateZuordnung,
} from "./planung-api";

const PLANUNG_KEY = ["arbeitsplan", "planung"];

export function useIhAuftraege(filter: IhAuftragFilter) {
  return useQuery({
    queryKey: [...PLANUNG_KEY, "ih-auftraege", filter],
    queryFn: () => fetchIhAuftraege(filter),
  });
}

export function useIhAuftrag(id: string | undefined) {
  return useQuery({
    queryKey: [...PLANUNG_KEY, "ih-auftrag", id],
    queryFn: () => fetchIhAuftrag(id as string),
    enabled: !!id,
  });
}

export function useFachbereiche() {
  return useQuery({ queryKey: ["fachbereiche"], queryFn: fetchFachbereiche });
}

export function useGewerke() {
  return useQuery({ queryKey: ["gewerke"], queryFn: fetchGewerke });
}

const ZUORDNUNG_KEY = [...PLANUNG_KEY, "arbeitsplatz-zuordnungen"];

export function useZuordnungen() {
  return useQuery({ queryKey: ZUORDNUNG_KEY, queryFn: fetchZuordnungen });
}

export function useCreateZuordnung() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (arbeitsplatz: string) => createZuordnung(arbeitsplatz),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ZUORDNUNG_KEY }),
  });
}

export function useUpdateZuordnung() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateArbeitsplatzZuordnungRequest }) =>
      updateZuordnung(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ZUORDNUNG_KEY }),
  });
}

export function useRueckmeldungsUebersicht(filter: RueckmeldungFilter) {
  return useQuery({
    queryKey: [...PLANUNG_KEY, "rueckmeldungen", filter],
    queryFn: () => fetchRueckmeldungsUebersicht(filter),
  });
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["arbeitsplan"] });
}

export function useCreateIhAuftrag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateIhAuftragRequest) => createIhAuftrag(payload),
    onSuccess: () => invalidate(queryClient),
  });
}

export function useMarkiereSapAbgeschlossen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markiereSapAbgeschlossen(id),
    onSuccess: () => invalidate(queryClient),
  });
}

export function useAktualisiereEasyFlow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => aktualisiereEasyFlow(id),
    onSuccess: () => invalidate(queryClient),
  });
}

export function useCreateAufgabe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAufgabeRequest) => createAufgabe(payload),
    onSuccess: () => invalidate(queryClient),
  });
}

export function useImportProtokolle() {
  return useQuery({
    queryKey: [...PLANUNG_KEY, "import-protokolle"],
    queryFn: fetchImportProtokolle,
  });
}

export function useImportSap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => importSap(file),
    onSuccess: () => invalidate(queryClient),
  });
}

export function useDuplizierenAufgabe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DuplizierenAufgabeRequest }) =>
      duplizierenAufgabe(id, payload),
    onSuccess: () => invalidate(queryClient),
  });
}
