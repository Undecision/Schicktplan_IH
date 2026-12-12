import { Injectable, NotFoundException } from "@nestjs/common";
import { LangtextQuelle } from "@prisma/client";
import type { CreateIhAuftragRequest } from "@schichtbuch/shared";
import { istOffenerStatus } from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";

/**
 * SAP-IH-Aufträge (Modul „Arbeitsplan", Kernobjekt 1). In Phase 1 wird das
 * Anlegen/Upsert und die SAP-Abschluss-Markierung bereitgestellt; der
 * dateibasierte Import (E7) folgt in Phase 3.
 */
@Injectable()
export class IhAuftraegeService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.ihAuftrag.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string) {
    const auftrag = await this.prisma.ihAuftrag.findFirst({
      where: { id, deletedAt: null },
      include: {
        aufgaben: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } },
        technischerPlatz: true,
        fachbereich: true,
      },
    });
    if (!auftrag) throw new NotFoundException("IH-Auftrag nicht gefunden.");
    // Konflikt (E14): SAP-Auftrag ist abgeschlossen, hat aber noch offene Aufgaben.
    const hatOffeneAufgaben = auftrag.aufgaben.some((a) => istOffenerStatus(a.status));
    return { ...auftrag, hatKonflikt: auftrag.sapAbgeschlossen && hatOffeneAufgaben };
  }

  create(dto: CreateIhAuftragRequest) {
    return this.prisma.ihAuftrag.create({
      data: {
        sapAuftragsnummer: dto.sapAuftragsnummer,
        easyFlowTag: dto.easyFlowTag ?? null,
        kurztext: dto.kurztext,
        langtextLokal: dto.kurztext,
        langtextQuelle: LangtextQuelle.SAP_KURZTEXT,
        sapStatus: dto.sapStatus ?? null,
        technischerPlatzId: dto.technischerPlatzId ?? null,
        fachbereichId: dto.fachbereichId ?? null,
        produktionsbereich: dto.produktionsbereich ?? null,
      },
    });
  }

  /**
   * Upsert über die SAP-Auftragsnummer (Import-Grundregel E7): vorhandene
   * SAP-Felder aktualisieren, lokalen Langtext NIE überschreiben.
   */
  upsert(dto: CreateIhAuftragRequest) {
    return this.prisma.ihAuftrag.upsert({
      where: { sapAuftragsnummer: dto.sapAuftragsnummer },
      create: {
        sapAuftragsnummer: dto.sapAuftragsnummer,
        easyFlowTag: dto.easyFlowTag ?? null,
        kurztext: dto.kurztext,
        langtextLokal: dto.kurztext,
        langtextQuelle: LangtextQuelle.SAP_KURZTEXT,
        sapStatus: dto.sapStatus ?? null,
        technischerPlatzId: dto.technischerPlatzId ?? null,
        fachbereichId: dto.fachbereichId ?? null,
        produktionsbereich: dto.produktionsbereich ?? null,
      },
      // langtextLokal/langtextQuelle bewusst NICHT im Update (AP-IH-002).
      update: {
        easyFlowTag: dto.easyFlowTag ?? null,
        kurztext: dto.kurztext,
        sapStatus: dto.sapStatus ?? null,
        technischerPlatzId: dto.technischerPlatzId ?? null,
        fachbereichId: dto.fachbereichId ?? null,
        produktionsbereich: dto.produktionsbereich ?? null,
      },
    });
  }

  /**
   * Markiert einen SAP-Auftrag als abgeschlossen (E14). Ändert KEINE Aufgaben,
   * Rückmeldungen oder Zeiten; offene Aufgaben werden lediglich als Konflikt
   * erkennbar (siehe findOne) und bleiben bearbeitbar.
   */
  async markiereSapAbgeschlossen(id: string) {
    await this.findOne(id);
    return this.prisma.ihAuftrag.update({
      where: { id },
      data: { sapAbgeschlossen: true, offen: false },
    });
  }
}
