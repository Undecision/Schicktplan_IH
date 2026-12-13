import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { EasyFlowService } from "../integration/easyflow.service";

/** Die aus EasyFlow übernommenen Felder (getrennt von den SAP-Feldern). */
export interface EasyFlowAnreicherung {
  efStoerung: string | null;
  efUrsache: string | null;
  efKorrektur: string | null;
  efSynchronisiertAm: Date;
}

/**
 * Reichert IH-Aufträge mit einem EasyFlow-TAG um die EasyFlow-Diagnosedaten an
 * (Störung/Ursache/Korrektur). SAP bleibt führend – es werden ausschließlich
 * die eigenen `ef*`-Felder beschrieben. Auslöser: Hintergrund-Lauf nach dem
 * SAP-Import (Grundbefüllung) und Lazy-Abruf beim Öffnen eines Auftrags.
 */
@Injectable()
export class EasyFlowAnreicherungService {
  private readonly logger = new Logger(EasyFlowAnreicherungService.name);
  /** Verhindert parallele Hintergrundläufe (eine EasyFlow-Session). */
  private hintergrundLaeuft = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly easyflow: EasyFlowService,
  ) {}

  /**
   * Holt EasyFlow-Daten für einen Auftrag und speichert sie best-effort.
   * Gibt die neuen Felder zurück (für die Direktanzeige) oder null, wenn kein
   * Abruf stattfand bzw. fehlschlug. Wirft nie – der Aufrufer bleibt robust.
   */
  async reichereAuftragAn(
    id: string,
    optionen: { erzwingen?: boolean } = {},
  ): Promise<EasyFlowAnreicherung | null> {
    if (!this.easyflow.istKonfiguriert()) return null;
    const auftrag = await this.prisma.ihAuftrag.findUnique({
      where: { id },
      select: { easyFlowTag: true, efSynchronisiertAm: true },
    });
    if (!auftrag?.easyFlowTag) return null;
    if (auftrag.efSynchronisiertAm && !optionen.erzwingen) return null;

    try {
      const vorschlag = await this.easyflow.holeTag(auftrag.easyFlowTag);
      return await this.speichere(id, {
        efStoerung: vorschlag.stoerung,
        efUrsache: vorschlag.ursache,
        efKorrektur: vorschlag.korrekturmassnahme,
      });
    } catch (fehler) {
      // Ungültiger/nicht ladbarer TAG (fachlicher Fehler) -> als „abgefragt"
      // markieren, damit wir ihn nicht bei jedem Lauf erneut versuchen.
      if (fehler instanceof BadRequestException) {
        this.logger.warn(
          `EasyFlow-TAG ${auftrag.easyFlowTag} nicht ladbar – wird nicht erneut versucht.`,
        );
        return this.speichere(id, {
          efStoerung: null,
          efUrsache: null,
          efKorrektur: null,
        });
      }
      // Technischer Fehler (EasyFlow nicht erreichbar) -> NICHT markieren,
      // damit der nächste Lauf es erneut versucht.
      this.logger.warn(
        `EasyFlow-Anreicherung für ${id} fehlgeschlagen: ${(fehler as Error).message}`,
      );
      return null;
    }
  }

  private async speichere(
    id: string,
    felder: { efStoerung: string | null; efUrsache: string | null; efKorrektur: string | null },
  ): Promise<EasyFlowAnreicherung> {
    const efSynchronisiertAm = new Date();
    await this.prisma.ihAuftrag.update({
      where: { id },
      data: { ...felder, efSynchronisiertAm },
    });
    return { ...felder, efSynchronisiertAm };
  }

  /**
   * Hintergrund-Grundbefüllung: reichert alle noch nie abgefragten
   * TAG-Aufträge gedrosselt an. Läuft nach dem SAP-Import als „fire and
   * forget". Mehrfachstart wird unterbunden.
   */
  async reichereOffeneImHintergrund(): Promise<void> {
    if (this.hintergrundLaeuft) return;
    if (!this.easyflow.istKonfiguriert()) return;
    this.hintergrundLaeuft = true;
    try {
      const offene = await this.prisma.ihAuftrag.findMany({
        where: { deletedAt: null, easyFlowTag: { not: null }, efSynchronisiertAm: null },
        select: { id: true },
        take: 1000,
      });
      if (offene.length === 0) return;
      this.logger.log(`EasyFlow-Anreicherung: ${offene.length} Aufträge im Hintergrund.`);
      let erfolg = 0;
      for (const { id } of offene) {
        const r = await this.reichereAuftragAn(id);
        if (r) erfolg++;
        await new Promise((aufloesen) => setTimeout(aufloesen, 300));
      }
      this.logger.log(`EasyFlow-Anreicherung abgeschlossen: ${erfolg}/${offene.length}.`);
    } catch (fehler) {
      this.logger.error(`EasyFlow-Hintergrundlauf abgebrochen: ${(fehler as Error).message}`);
    } finally {
      this.hintergrundLaeuft = false;
    }
  }
}
