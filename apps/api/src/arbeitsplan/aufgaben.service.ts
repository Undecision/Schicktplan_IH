import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AufgabeMitarbeiterRolle,
  AufgabeStatus,
  istOffenerStatus,
  type AuthenticatedUser,
  type CreateAufgabeRequest,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";

const AUFGABE_INCLUDE = {
  ihAuftrag: true,
  fachbereich: true,
  schicht: true,
  mitarbeiter: { include: { user: { select: { id: true, name: true } } } },
  rueckmeldungen: { orderBy: { createdAt: "asc" } },
  zeitbuchungen: { where: { gueltig: true } },
} as const;

/**
 * Aufgaben (Modul „Arbeitsplan", Kernobjekt 2). Eigenständige Arbeitsaufträge zu
 * genau einem SAP-IH-Auftrag (D10) mit unveränderlicher ID + Nummer (E1),
 * getrennten Terminfeldern (E4) und Mehrfachzuordnung (D04).
 */
@Injectable()
export class AufgabenService {
  constructor(private readonly prisma: PrismaService) {}

  /** Aufgaben des angemeldeten Mitarbeiters (Haupt- oder Beteiligtenrolle, aktiv). */
  async findMeine(user: AuthenticatedUser) {
    const aufgaben = await this.prisma.aufgabe.findMany({
      where: {
        deletedAt: null,
        mitarbeiter: { some: { userId: user.id, gueltigBis: null } },
      },
      include: AUFGABE_INCLUDE,
      orderBy: [{ faelligkeit: "asc" }],
    });
    const jetzt = Date.now();
    return {
      offen: aufgaben
        .filter((a) => istOffenerStatus(a.status))
        .map((a) => ({ ...a, ueberfaellig: a.faelligkeit.getTime() < jetzt })),
      erledigt: aufgaben.filter((a) => !istOffenerStatus(a.status)),
    };
  }

  async findOne(id: string) {
    const aufgabe = await this.prisma.aufgabe.findFirst({
      where: { id, deletedAt: null },
      include: AUFGABE_INCLUDE,
    });
    if (!aufgabe) throw new NotFoundException("Aufgabe nicht gefunden.");
    return aufgabe;
  }

  async create(user: AuthenticatedUser, dto: CreateAufgabeRequest) {
    const auftrag = await this.prisma.ihAuftrag.findFirst({
      where: { id: dto.ihAuftragId, deletedAt: null },
    });
    if (!auftrag) throw new NotFoundException("IH-Auftrag nicht gefunden.");

    // E14: Neuanlage bei abgeschlossenem SAP-Auftrag nur mit Ausnahme-Berechtigung.
    if (auftrag.sapAbgeschlossen && !this.hat(user, "arbeitsplan:sap-abschluss:ausnahme")) {
      throw new ForbiddenException(
        "Der SAP-Auftrag ist abgeschlossen. Neuanlage nur mit gesonderter Berechtigung.",
      );
    }

    const beteiligte = (dto.beteiligteIds ?? []).filter((id) => id !== dto.hauptverantwortlicherId);

    return this.prisma.aufgabe.create({
      data: {
        ihAuftragId: dto.ihAuftragId,
        kurztext: dto.kurztext,
        beschreibung: dto.beschreibung,
        prioritaet: dto.prioritaet,
        status: AufgabeStatus.GEPLANT,
        ursprPlantermin: dto.plantermin ? new Date(dto.plantermin) : null,
        aktPlantermin: dto.plantermin ? new Date(dto.plantermin) : null,
        faelligkeit: new Date(dto.faelligkeit),
        schichtId: dto.schichtId ?? null,
        fachbereichId: dto.fachbereichId,
        erstellerId: user.id,
        mitarbeiter: {
          create: [
            {
              userId: dto.hauptverantwortlicherId,
              rolle: AufgabeMitarbeiterRolle.HAUPTVERANTWORTLICH,
            },
            ...beteiligte.map((userId) => ({
              userId,
              rolle: AufgabeMitarbeiterRolle.BETEILIGT,
            })),
          ],
        },
      },
      include: AUFGABE_INCLUDE,
    });
  }

  /** Storniert eine Aufgabe (Grund zwingend). Historie bleibt erhalten (AP-AU-003). */
  async storno(id: string, grund: string) {
    const aufgabe = await this.findOne(id);
    if (!istOffenerStatus(aufgabe.status)) {
      throw new BadRequestException("Nur offene Aufgaben können storniert werden.");
    }
    return this.prisma.aufgabe.update({
      where: { id },
      data: { status: AufgabeStatus.STORNIERT, stornoGrund: grund },
      include: AUFGABE_INCLUDE,
    });
  }

  /**
   * Wiedereröffnung einer erledigten Aufgabe (E17): nur mit Grund und erneuter
   * Festlegung von Termin/Schicht/Mitarbeiter. ID, Nummer, Rückmeldungen, Zeiten
   * und Anhänge bleiben erhalten.
   */
  async wiedereroeffnen(
    id: string,
    dto: { grund: string; plantermin?: string | null; schichtId?: string | null },
  ) {
    const aufgabe = await this.findOne(id);
    if (aufgabe.status !== AufgabeStatus.ERLEDIGT) {
      throw new BadRequestException("Nur erledigte Aufgaben können wiedereröffnet werden.");
    }
    return this.prisma.aufgabe.update({
      where: { id },
      data: {
        status: AufgabeStatus.GEPLANT,
        tatsAbschluss: null,
        wiedereroeffnetGrund: dto.grund,
        aktPlantermin: dto.plantermin ? new Date(dto.plantermin) : aufgabe.aktPlantermin,
        schichtId: dto.schichtId ?? aufgabe.schichtId,
      },
      include: AUFGABE_INCLUDE,
    });
  }

  /** Ändert die verbindliche Fälligkeit (E4) – nur mit gesonderter Berechtigung. */
  async aktualisiereFaelligkeit(id: string, faelligkeit: string) {
    await this.findOne(id);
    return this.prisma.aufgabe.update({
      where: { id },
      data: { faelligkeit: new Date(faelligkeit) },
      include: AUFGABE_INCLUDE,
    });
  }

  private hat(user: AuthenticatedUser, key: string): boolean {
    return user.permissions.includes(key as never);
  }
}
