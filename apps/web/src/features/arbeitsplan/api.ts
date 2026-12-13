import type {
  BenachrichtigungenResponse,
  CreateRueckmeldungRequest,
  CreateZeitbuchungRequest,
  KorrekturZeitbuchungRequest,
  UpdateRueckmeldungRequest,
  ZeitbuchungTagesuebersicht,
} from "@schichtbuch/shared";
import { apiClient } from "@/lib/api-client";
import type { AufgabeView, MeineAufgabenResponse, Referenz, ZeitbuchungView } from "./types";

export async function fetchMeineAufgaben(): Promise<MeineAufgabenResponse> {
  const { data } = await apiClient.get<MeineAufgabenResponse>("/arbeitsplan/aufgaben/meine");
  return data;
}

export async function fetchAufgabe(id: string): Promise<AufgabeView> {
  const { data } = await apiClient.get<AufgabeView>(`/arbeitsplan/aufgaben/${id}`);
  return data;
}

export async function createRueckmeldung(
  aufgabeId: string,
  payload: CreateRueckmeldungRequest,
): Promise<void> {
  await apiClient.post(`/arbeitsplan/aufgaben/${aufgabeId}/rueckmeldungen`, payload);
}

export async function updateRueckmeldung(
  rueckmeldungId: string,
  payload: UpdateRueckmeldungRequest,
): Promise<void> {
  await apiClient.patch(`/arbeitsplan/rueckmeldungen/${rueckmeldungId}`, payload);
}

export async function createZeitbuchung(
  payload: CreateZeitbuchungRequest,
): Promise<{ zeitbuchung: ZeitbuchungView; warnungen: string[] }> {
  const { data } = await apiClient.post<{ zeitbuchung: ZeitbuchungView; warnungen: string[] }>(
    "/arbeitsplan/zeitbuchungen",
    payload,
  );
  return data;
}

export async function korrigiereZeitbuchung(
  id: string,
  payload: KorrekturZeitbuchungRequest,
): Promise<ZeitbuchungView> {
  const { data } = await apiClient.post<ZeitbuchungView>(
    `/arbeitsplan/zeitbuchungen/${id}/korrektur`,
    payload,
  );
  return data;
}

export async function fetchTagesuebersicht(datum: string): Promise<ZeitbuchungTagesuebersicht> {
  const { data } = await apiClient.get<ZeitbuchungTagesuebersicht>(
    "/arbeitsplan/zeitbuchungen/tag",
    {
      params: { datum },
    },
  );
  return data;
}

export async function fetchBenachrichtigungen(): Promise<BenachrichtigungenResponse> {
  const { data } = await apiClient.get<BenachrichtigungenResponse>(
    "/arbeitsplan/benachrichtigungen",
  );
  return data;
}

export async function markiereGelesen(id: string): Promise<{ ungelesen: number }> {
  const { data } = await apiClient.post<{ ungelesen: number }>(
    `/arbeitsplan/benachrichtigungen/${id}/gelesen`,
  );
  return data;
}

export async function markiereAlleGelesen(): Promise<{ ungelesen: number }> {
  const { data } = await apiClient.post<{ ungelesen: number }>(
    "/arbeitsplan/benachrichtigungen/alle-gelesen",
  );
  return data;
}

// --- Auswahllisten (für Rückmelde-Zielschicht/-mitarbeiter) ----------------

export async function fetchSchichten(): Promise<
  (Referenz & { startzeit: string; endzeit: string })[]
> {
  const { data } =
    await apiClient.get<{ id: string; name: string; startzeit: string; endzeit: string }[]>(
      "/schicht-definitionen",
    );
  return data;
}

export async function fetchBenutzer(): Promise<Referenz[]> {
  const { data } = await apiClient.get<{ id: string; name: string }[]>("/users/auswahl");
  return data.map((u) => ({ id: u.id, name: u.name }));
}
