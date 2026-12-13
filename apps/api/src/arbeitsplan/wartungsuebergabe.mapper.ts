import type { Prisma } from "@prisma/client";
import type {
  WartungsrueckgabeDaten,
  WartungsuebergabeDaten,
  WartungsuebergabeStatusCode,
  WartungsuebergabeView,
} from "@schichtbuch/shared";

export const UEBERGABE_INCLUDE = {
  vorlage: { select: { name: true } },
} satisfies Prisma.WartungsuebergabeInclude;

type UebergabeMitVorlage = Prisma.WartungsuebergabeGetPayload<{
  include: typeof UEBERGABE_INCLUDE;
}>;

export function alsUebergabeView(u: UebergabeMitVorlage): WartungsuebergabeView {
  const snapshot = (u.empfaengerSnapshot ?? {}) as { an?: string[]; cc?: string[] };
  return {
    id: u.id,
    wartungsereignisId: u.wartungsereignisId,
    anlageId: u.anlageId,
    status: u.status as WartungsuebergabeStatusCode,
    vorlageName: u.vorlage?.name ?? "Systemvorlage",
    vorlageVersion: u.vorlageVersion,
    uebergabe: (u.uebergabe as unknown as WartungsuebergabeDaten | null) ?? null,
    rueckgabe: (u.rueckgabe as unknown as WartungsrueckgabeDaten | null) ?? null,
    empfaenger: { an: snapshot.an ?? [], cc: snapshot.cc ?? [] },
    hatPdf: !!u.pdfObjectKey,
    hatSigniertesDokument: !!u.signiertesPdfObjectKey,
    erstelltAm: u.createdAt.toISOString(),
    aktualisiertAm: u.updatedAt.toISOString(),
  };
}
