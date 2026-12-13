import type {
  AnlageListItem,
  CreateAnlageRequest,
  CreateVorlageRequest,
  VorlageListItem,
  WartungsrueckgabeDaten,
  WartungsuebergabeDaten,
  WartungsuebergabeView,
  UpdateAnlageRequest,
  WartungsereignisDetail,
  WartungsereignisFilter,
  WartungsereignisListItem,
  WochenplanMatrix,
  WplImportErgebnis,
  WplVersion,
} from "@schichtbuch/shared";
import { apiClient } from "@/lib/api-client";

export async function importWpl(file: File): Promise<WplImportErgebnis> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await apiClient.post<WplImportErgebnis>("/arbeitsplan/wochenplan/import", form, {
    headers: { "Content-Type": "multipart/form-data" },
    // Original-WPL ist ~10 MB groß; Import dauert einige Sekunden.
    timeout: 180_000,
  });
  return data;
}

export async function fetchWplVersionen(): Promise<WplVersion[]> {
  const { data } = await apiClient.get<WplVersion[]>("/arbeitsplan/wochenplan/versionen");
  return data;
}

export async function fetchMatrix(datum: string): Promise<WochenplanMatrix> {
  const { data } = await apiClient.get<WochenplanMatrix>("/arbeitsplan/wochenplan/matrix", {
    params: { datum },
  });
  return data;
}

export async function fetchEreignisse(
  filter: WartungsereignisFilter,
): Promise<WartungsereignisListItem[]> {
  const { data } = await apiClient.get<WartungsereignisListItem[]>(
    "/arbeitsplan/wartung/ereignisse",
    {
      params: filter,
    },
  );
  return data;
}

export async function fetchEreignis(id: string): Promise<WartungsereignisDetail> {
  const { data } = await apiClient.get<WartungsereignisDetail>(
    `/arbeitsplan/wartung/ereignisse/${id}`,
  );
  return data;
}

// --- Anlagen ------------------------------------------------------------------

export async function fetchAnlagen(): Promise<AnlageListItem[]> {
  const { data } = await apiClient.get<AnlageListItem[]>("/arbeitsplan/anlagen");
  return data;
}

export async function createAnlage(payload: CreateAnlageRequest): Promise<AnlageListItem> {
  const { data } = await apiClient.post<AnlageListItem>("/arbeitsplan/anlagen", payload);
  return data;
}

export async function updateAnlage(
  id: string,
  payload: UpdateAnlageRequest,
): Promise<AnlageListItem> {
  const { data } = await apiClient.patch<AnlageListItem>(`/arbeitsplan/anlagen/${id}`, payload);
  return data;
}

export async function setzeAnlagePlaetze(
  id: string,
  technischerPlatzIds: string[],
): Promise<AnlageListItem> {
  const { data } = await apiClient.put<AnlageListItem>(`/arbeitsplan/anlagen/${id}/plaetze`, {
    technischerPlatzIds,
  });
  return data;
}

export async function fetchTechnischePlaetze(): Promise<
  { id: string; code: string; bezeichnung: string }[]
> {
  const { data } =
    await apiClient.get<{ id: string; code: string; bezeichnung: string }[]>("/technische-plaetze");
  return data;
}

// --- Wartungsübergabe -----------------------------------------------------------

export async function erstelleUebergabe(
  ereignisId: string,
  uebergabe: WartungsuebergabeDaten,
): Promise<WartungsuebergabeView> {
  const { data } = await apiClient.post<WartungsuebergabeView>(
    `/arbeitsplan/wartung/ereignisse/${ereignisId}/uebergaben`,
    { uebergabe },
  );
  return data;
}

export async function aktualisiereUebergabe(
  id: string,
  uebergabe: WartungsuebergabeDaten,
): Promise<WartungsuebergabeView> {
  const { data } = await apiClient.patch<WartungsuebergabeView>(
    `/arbeitsplan/wartungsuebergaben/${id}`,
    {
      uebergabe,
    },
  );
  return data;
}

export async function speichereRueckgabe(
  id: string,
  rueckgabe: WartungsrueckgabeDaten,
): Promise<WartungsuebergabeView> {
  const { data } = await apiClient.post<WartungsuebergabeView>(
    `/arbeitsplan/wartungsuebergaben/${id}/rueckgabe`,
    { rueckgabe },
  );
  return data;
}

export async function ladeSigniertHoch(id: string, file: File): Promise<WartungsuebergabeView> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await apiClient.post<WartungsuebergabeView>(
    `/arbeitsplan/wartungsuebergaben/${id}/signiert`,
    form,
    { headers: { "Content-Type": "multipart/form-data" }, timeout: 180_000 },
  );
  return data;
}

/** Dateiname aus Content-Disposition (falls vorhanden). */
function dateinameAus(header: unknown, ersatz: string): string {
  const m = /filename="?([^";]+)"?/i.exec(String(header ?? ""));
  return m?.[1] ?? ersatz;
}

/** Datei über die API (mit Anmeldung) laden und speichern. */
export async function ladeDateiHerunter(
  pfad: string,
  ersatzName: string,
  post?: unknown,
): Promise<void> {
  const response = post
    ? await apiClient.post(pfad, post, { responseType: "blob" })
    : await apiClient.get(pfad, { responseType: "blob" });
  const url = URL.createObjectURL(response.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dateinameAus(response.headers["content-disposition"], ersatzName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// --- Vorlagen ---------------------------------------------------------------------

export async function fetchVorlagen(): Promise<VorlageListItem[]> {
  const { data } = await apiClient.get<VorlageListItem[]>("/arbeitsplan/vorlagen");
  return data;
}

export async function fetchVorlageHtml(id: string | null): Promise<string> {
  const { data } = await apiClient.get<{ html: string }>(
    id ? `/arbeitsplan/vorlagen/${id}/html` : "/arbeitsplan/vorlagen/system",
  );
  return data.html;
}

export async function erstelleVorlage(payload: CreateVorlageRequest): Promise<VorlageListItem> {
  const { data } = await apiClient.post<VorlageListItem>("/arbeitsplan/vorlagen", payload);
  return data;
}

export async function setzeStandardVorlage(id: string): Promise<VorlageListItem[]> {
  const { data } = await apiClient.put<VorlageListItem[]>(`/arbeitsplan/vorlagen/${id}/standard`);
  return data;
}
