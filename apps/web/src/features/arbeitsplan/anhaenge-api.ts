import type { ArbeitsplanAnhang } from "@schichtbuch/shared";
import { apiClient } from "@/lib/api-client";

/** Ziel-Ressource eines Anhangs im Arbeitsplan. */
export type AnhangZielTyp = "aufgaben" | "rueckmeldungen";

function basePath(ziel: AnhangZielTyp, zielId: string): string {
  return `/arbeitsplan/${ziel}/${zielId}/anhaenge`;
}

export async function fetchAnhaenge(
  ziel: AnhangZielTyp,
  zielId: string,
): Promise<ArbeitsplanAnhang[]> {
  const { data } = await apiClient.get<ArbeitsplanAnhang[]>(basePath(ziel, zielId));
  return data;
}

export async function uploadAnhang(
  ziel: AnhangZielTyp,
  zielId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<ArbeitsplanAnhang> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await apiClient.post<ArbeitsplanAnhang>(basePath(ziel, zielId), form, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });
  return data;
}

export async function deleteAnhang(
  ziel: AnhangZielTyp,
  zielId: string,
  anhangId: string,
): Promise<void> {
  await apiClient.delete(`${basePath(ziel, zielId)}/${anhangId}`);
}

export async function fetchAnhangBlob(
  ziel: AnhangZielTyp,
  zielId: string,
  anhangId: string,
): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`${basePath(ziel, zielId)}/${anhangId}`, {
    responseType: "blob",
  });
  return data;
}
