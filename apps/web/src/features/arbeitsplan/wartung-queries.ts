import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateAnlageRequest,
  UpdateAnlageRequest,
  WartungsereignisFilter,
} from "@schichtbuch/shared";
import {
  createAnlage,
  fetchAnlagen,
  fetchTechnischePlaetze,
  setzeAnlagePlaetze,
  updateAnlage,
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

export function useAnlagen() {
  return useQuery({ queryKey: [...WARTUNG_KEY, "anlagen"], queryFn: fetchAnlagen });
}

export function useTechnischePlaetzeAuswahl() {
  return useQuery({ queryKey: ["technische-plaetze", "auswahl"], queryFn: fetchTechnischePlaetze });
}

/** Anlage anlegen/ändern inkl. Plätze in einem Schritt. */
export function useSpeichereAnlage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      id?: string;
      neu?: CreateAnlageRequest;
      aenderung?: UpdateAnlageRequest;
      platzIds?: string[];
    }) => {
      let anlage = v.id ? null : await createAnlage(v.neu!);
      const id = v.id ?? anlage!.id;
      if (v.id && v.aenderung) anlage = await updateAnlage(id, v.aenderung);
      if (v.platzIds) anlage = await setzeAnlagePlaetze(id, v.platzIds);
      return anlage;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: WARTUNG_KEY }),
  });
}
