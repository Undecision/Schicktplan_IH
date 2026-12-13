import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteAnhang, fetchAnhaenge, uploadAnhang, type AnhangZielTyp } from "./anhaenge-api";

const key = (ziel: AnhangZielTyp, zielId: string) => ["arbeitsplan", "anhaenge", ziel, zielId];

export function useAnhaenge(ziel: AnhangZielTyp, zielId: string | undefined) {
  return useQuery({
    queryKey: key(ziel, zielId ?? ""),
    queryFn: () => fetchAnhaenge(ziel, zielId as string),
    enabled: !!zielId,
  });
}

export function useUploadAnhang(ziel: AnhangZielTyp, zielId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: File; onProgress?: (percent: number) => void }) =>
      uploadAnhang(ziel, zielId, file, onProgress),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(ziel, zielId) }),
  });
}

export function useDeleteAnhang(ziel: AnhangZielTyp, zielId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (anhangId: string) => deleteAnhang(ziel, zielId, anhangId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(ziel, zielId) }),
  });
}
