import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateAufgabeRequest,
  CreateIhAuftragRequest,
  DuplizierenAufgabeRequest,
  IhAuftragFilter,
  RueckmeldungFilter,
} from "@schichtbuch/shared";
import {
  createAufgabe,
  createIhAuftrag,
  duplizierenAufgabe,
  fetchFachbereiche,
  fetchIhAuftrag,
  fetchIhAuftraege,
  fetchImportProtokolle,
  fetchRueckmeldungsUebersicht,
  importSap,
  markiereSapAbgeschlossen,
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
