import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { WartungsereignisFilter } from "@schichtbuch/shared";
import {
  fetchEreignis,
  fetchEreignisse,
  fetchMatrix,
  fetchWplVersionen,
  importWpl,
} from "./wartung-api";

export const WARTUNG_KEY = ["arbeitsplan", "wartung"];

export function useWochenplanMatrix(datum: string) {
  return useQuery({
    queryKey: [...WARTUNG_KEY, "matrix", datum],
    queryFn: () => fetchMatrix(datum),
    placeholderData: keepPreviousData,
  });
}

export function useWartungsereignisse(filter: WartungsereignisFilter) {
  return useQuery({
    queryKey: [...WARTUNG_KEY, "ereignisse", filter],
    queryFn: () => fetchEreignisse(filter),
    placeholderData: keepPreviousData,
  });
}

export function useWartungsereignis(id: string | undefined) {
  return useQuery({
    queryKey: [...WARTUNG_KEY, "ereignis", id],
    queryFn: () => fetchEreignis(id as string),
    enabled: !!id,
  });
}

export function useWplVersionen() {
  return useQuery({ queryKey: [...WARTUNG_KEY, "versionen"], queryFn: fetchWplVersionen });
}

export function useImportWpl() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => importWpl(file),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WARTUNG_KEY });
      void queryClient.invalidateQueries({ queryKey: ["arbeitsplan", "planung"] });
    },
  });
}
