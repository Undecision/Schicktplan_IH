import type {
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
