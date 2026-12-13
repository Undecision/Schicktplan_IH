import type {
  ArbeitsplatzZuordnung,
  ArbeitsplanExportFormat,
  ArbeitsplanExportTyp,
  CreateAufgabeRequest,
  CreateIhAuftragRequest,
  DuplizierenAufgabeRequest,
  IhAuftragFilter,
  IhAuftragListItem,
  ImportProtokollListItem,
  Paginated,
  RueckmeldungFilter,
  RueckmeldungUebersichtItem,
  SapImportErgebnis,
  UpdateArbeitsplatzZuordnungRequest,
} from "@schichtbuch/shared";
import { apiClient } from "@/lib/api-client";
import type { AufgabeView, IhAuftragDetail, Referenz } from "./types";

export async function fetchIhAuftraege(
  filter: IhAuftragFilter,
): Promise<Paginated<IhAuftragListItem>> {
  const { data } = await apiClient.get<Paginated<IhAuftragListItem>>("/arbeitsplan/ih-auftraege", {
    params: filter,
  });
  return data;
}

export async function fetchIhAuftrag(id: string): Promise<IhAuftragDetail> {
  const { data } = await apiClient.get<IhAuftragDetail>(`/arbeitsplan/ih-auftraege/${id}`);
  return data;
}

export async function createIhAuftrag(payload: CreateIhAuftragRequest): Promise<IhAuftragDetail> {
  const { data } = await apiClient.post<IhAuftragDetail>("/arbeitsplan/ih-auftraege", payload);
  return data;
}

export async function markiereSapAbgeschlossen(id: string): Promise<void> {
  await apiClient.post(`/arbeitsplan/ih-auftraege/${id}/sap-abschluss`);
}

export async function aktualisiereEasyFlow(id: string): Promise<IhAuftragDetail> {
  const { data } = await apiClient.post<IhAuftragDetail>(
    `/arbeitsplan/ih-auftraege/${id}/easyflow`,
  );
  return data;
}

export async function createAufgabe(payload: CreateAufgabeRequest): Promise<AufgabeView> {
  const { data } = await apiClient.post<AufgabeView>("/arbeitsplan/aufgaben", payload);
  return data;
}

export async function duplizierenAufgabe(
  aufgabeId: string,
  payload: DuplizierenAufgabeRequest,
): Promise<AufgabeView> {
  const { data } = await apiClient.post<AufgabeView>(
    `/arbeitsplan/aufgaben/${aufgabeId}/duplizieren`,
    payload,
  );
  return data;
}

export async function fetchRueckmeldungsUebersicht(
  filter: RueckmeldungFilter,
): Promise<Paginated<RueckmeldungUebersichtItem>> {
  const { data } = await apiClient.get<Paginated<RueckmeldungUebersichtItem>>(
    "/arbeitsplan/rueckmeldungen",
    { params: filter },
  );
  return data;
}

export async function importSap(file: File): Promise<SapImportErgebnis> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await apiClient.post<SapImportErgebnis>("/arbeitsplan/import/sap", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function fetchImportProtokolle(): Promise<ImportProtokollListItem[]> {
  const { data } = await apiClient.get<ImportProtokollListItem[]>("/arbeitsplan/import/protokolle");
  return data;
}

export async function fetchFachbereiche(): Promise<Referenz[]> {
  const { data } = await apiClient.get<{ id: string; name: string }[]>("/fachbereiche");
  return data.map((f) => ({ id: f.id, name: f.name }));
}

export async function fetchGewerke(): Promise<Referenz[]> {
  const { data } = await apiClient.get<{ id: string; name: string }[]>("/gewerke");
  return data.map((g) => ({ id: g.id, name: g.name }));
}

// --- Arbeitsplatz-Zuordnung (SAP VerArbPl → Fachbereich/Gewerk) -------------

export async function fetchZuordnungen(): Promise<ArbeitsplatzZuordnung[]> {
  const { data } = await apiClient.get<ArbeitsplatzZuordnung[]>(
    "/arbeitsplan/arbeitsplatz-zuordnungen",
  );
  return data;
}

export async function createZuordnung(arbeitsplatz: string): Promise<ArbeitsplatzZuordnung> {
  const { data } = await apiClient.post<ArbeitsplatzZuordnung>(
    "/arbeitsplan/arbeitsplatz-zuordnungen",
    { arbeitsplatz },
  );
  return data;
}

export async function updateZuordnung(
  id: string,
  payload: UpdateArbeitsplatzZuordnungRequest,
): Promise<ArbeitsplatzZuordnung> {
  const { data } = await apiClient.patch<ArbeitsplatzZuordnung>(
    `/arbeitsplan/arbeitsplatz-zuordnungen/${id}`,
    payload,
  );
  return data;
}

/** Lädt eine Export-Datei (D08) mit Auth-Header und stößt den Browser-Download an. */
export async function exportHerunterladen(
  typ: ArbeitsplanExportTyp,
  format: ArbeitsplanExportFormat,
  filter: Record<string, string | undefined> = {},
): Promise<void> {
  const response = await apiClient.get("/arbeitsplan/export", {
    params: { typ, format, ...filter },
    responseType: "blob",
  });
  const blob = response.data as Blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `arbeitsplan_${typ}_${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
