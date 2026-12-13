import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateVorlageRequest,
  WartungsrueckgabeDaten,
  WartungsuebergabeDaten,
  CreateAnlageRequest,
  UpdateAnlageRequest,
  WartungsereignisFilter,
} from "@schichtbuch/shared";
import {
  aktualisiereUebergabe,
  erstelleUebergabe,
  erstelleVorlage,
  fetchVorlagen,
  ladeSigniertHoch,
  setzeStandardVorlage,
  speichereRueckgabe,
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

// --- Wartungsübergabe -------------------------------------------------------------

function useWartungMutation<TVars, TResult>(fn: (v: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: WARTUNG_KEY }),
  });
}

export const useErstelleUebergabe = () =>
  useWartungMutation((v: { ereignisId: string; uebergabe: WartungsuebergabeDaten }) =>
    erstelleUebergabe(v.ereignisId, v.uebergabe),
  );

export const useAktualisiereUebergabe = () =>
  useWartungMutation((v: { id: string; uebergabe: WartungsuebergabeDaten }) =>
    aktualisiereUebergabe(v.id, v.uebergabe),
  );

export const useSpeichereRueckgabe = () =>
  useWartungMutation((v: { id: string; rueckgabe: WartungsrueckgabeDaten }) =>
    speichereRueckgabe(v.id, v.rueckgabe),
  );

export const useLadeSigniertHoch = () =>
  useWartungMutation((v: { id: string; file: File }) => ladeSigniertHoch(v.id, v.file));

// --- Vorlagen ---------------------------------------------------------------------

export function useVorlagen(aktiv = true) {
  return useQuery({
    queryKey: [...WARTUNG_KEY, "vorlagen"],
    queryFn: fetchVorlagen,
    enabled: aktiv,
  });
}

export const useErstelleVorlage = () =>
  useWartungMutation((v: CreateVorlageRequest) => erstelleVorlage(v));

export const useSetzeStandardVorlage = () =>
  useWartungMutation((id: string) => setzeStandardVorlage(id));
