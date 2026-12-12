import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ArbeitsplanBenachrichtigungTyp,
  AufgabeMitarbeiterRolle,
  AufgabeStatus,
  istOffenerStatus,
  type AuthenticatedUser,
  type CreateAufgabeRequest,
  type DuplizierenAufgabeRequest,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { BenachrichtigungenService } from "./benachrichtigungen.service";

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly benachrichtigungen: BenachrichtigungenService,
  ) {}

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

    const aufgabe = await this.prisma.$transaction(async (tx) => {
      const erstellt = await tx.aufgabe.create({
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

      // D01: In-App-Benachrichtigung an alle zugeordneten Mitarbeiter (außer Ersteller).
      await this.benachrichtigungen.erzeugeInTx(tx, {
        empfaengerIds: [dto.hauptverantwortlicherId, ...beteiligte],
        ausloeserId: user.id,
        typ: ArbeitsplanBenachrichtigungTyp.AUFGABE_ZUGEWIESEN,
        aufgabeId: erstellt.id,
        titel: `Neue Aufgabe ${erstellt.aufgabenNummer}`,
        text: `${user.name} hat Ihnen die Aufgabe „${erstellt.kurztext}" zugewiesen.`,
      });
      return erstellt;
    });

    this.benachrichtigungen.benachrichtigePerEmailFireAndForget(
      `[Arbeitsplan] Neue Aufgabe ${aufgabe.aufgabenNummer}`,
      `${user.name} hat die Aufgabe „${aufgabe.kurztext}" angelegt und zugewiesen.`,
    );
    return aufgabe;
  }

  /**
   * Dupliziert eine Aufgabe (D07): neue ID + neue Aufgabennummer, Status GEPLANT,
   * OHNE Rückmeldungen und OHNE Zeitbuchungen. Der SAP-Bezug (IH-Auftrag) ist
   * verpflichtend und wird vom Original übernommen. Plan-/Fälligkeitstermin und
   * Mitarbeiterzuordnung werden übernommen, können aber überschrieben werden.
   */
  async duplizieren(
    user: AuthenticatedUser,
    quelleId: string,
    dto: DuplizierenAufgabeRequest = {},
  ) {
    const quelle = await this.prisma.aufgabe.findFirst({
      where: { id: quelleId, deletedAt: null },
      include: { mitarbeiter: { where: { gueltigBis: null } } },
    });
    if (!quelle) throw new NotFoundException("Aufgabe nicht gefunden.");

    const auftrag = await this.prisma.ihAuftrag.findFirst({
      where: { id: quelle.ihAuftragId, deletedAt: null },
    });
    if (!auftrag) throw new NotFoundException("IH-Auftrag des Originals nicht gefunden.");
    if (auftrag.sapAbgeschlossen && !this.hat(user, "arbeitsplan:sap-abschluss:ausnahme")) {
      throw new ForbiddenException(
        "Der SAP-Auftrag ist abgeschlossen. Duplizieren nur mit gesonderter Berechtigung.",
      );
    }

    const originalHv = quelle.mitarbeiter.find(
      (m) => m.rolle === AufgabeMitarbeiterRolle.HAUPTVERANTWORTLICH,
    );
    const hauptId = dto.hauptverantwortlicherId ?? originalHv?.userId;
    if (!hauptId) throw new BadRequestException("Hauptverantwortlicher ist erforderlich.");
    const beteiligte = quelle.mitarbeiter
      .filter((m) => m.rolle === AufgabeMitarbeiterRolle.BETEILIGT && m.userId !== hauptId)
      .map((m) => m.userId);

    const plantermin = dto.plantermin
      ? new Date(dto.plantermin)
      : (quelle.aktPlantermin ?? quelle.ursprPlantermin);
    const faelligkeit = dto.faelligkeit ? new Date(dto.faelligkeit) : quelle.faelligkeit;

    const dupliziert = await this.prisma.$transaction(async (tx) => {
      const erstellt = await tx.aufgabe.create({
        data: {
          ihAuftragId: quelle.ihAuftragId,
          kurztext: quelle.kurztext,
          beschreibung: quelle.beschreibung,
          prioritaet: quelle.prioritaet,
          status: AufgabeStatus.GEPLANT,
          ursprPlantermin: plantermin,
          aktPlantermin: plantermin,
          faelligkeit,
          schichtId: quelle.schichtId,
          fachbereichId: quelle.fachbereichId,
          erstellerId: user.id,
          mitarbeiter: {
            create: [
              { userId: hauptId, rolle: AufgabeMitarbeiterRolle.HAUPTVERANTWORTLICH },
              ...beteiligte.map((userId) => ({
                userId,
                rolle: AufgabeMitarbeiterRolle.BETEILIGT,
              })),
            ],
          },
        },
        include: AUFGABE_INCLUDE,
      });
      await this.benachrichtigungen.erzeugeInTx(tx, {
        empfaengerIds: [hauptId, ...beteiligte],
        ausloeserId: user.id,
        typ: ArbeitsplanBenachrichtigungTyp.AUFGABE_ZUGEWIESEN,
        aufgabeId: erstellt.id,
        titel: `Neue Aufgabe ${erstellt.aufgabenNummer}`,
        text: `${user.name} hat Ihnen die Aufgabe „${erstellt.kurztext}" zugewiesen.`,
      });
      return erstellt;
    });

    this.benachrichtigungen.benachrichtigePerEmailFireAndForget(
      `[Arbeitsplan] Neue Aufgabe ${dupliziert.aufgabenNummer}`,
      `${user.name} hat die Aufgabe „${dupliziert.kurztext}" (Duplikat) angelegt und zugewiesen.`,
    );
    return dupliziert;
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
    user: AuthenticatedUser,
    id: string,
    dto: { grund: string; plantermin?: string | null; schichtId?: string | null },
  ) {
    const aufgabe = await this.findOne(id);
    if (aufgabe.status !== AufgabeStatus.ERLEDIGT) {
      throw new BadRequestException("Nur erledigte Aufgaben können wiedereröffnet werden.");
    }
    const aktiveMitarbeiter = aufgabe.mitarbeiter
      .filter((m) => m.gueltigBis === null)
      .map((m) => m.userId);

    return this.prisma.$transaction(async (tx) => {
      const aktualisiert = await tx.aufgabe.update({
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
      await this.benachrichtigungen.erzeugeInTx(tx, {
        empfaengerIds: aktiveMitarbeiter,
        ausloeserId: user.id,
        typ: ArbeitsplanBenachrichtigungTyp.AUFGABE_WIEDEREROEFFNET,
        aufgabeId: id,
        titel: `Aufgabe ${aktualisiert.aufgabenNummer} wiedereröffnet`,
        text: `${user.name} hat die Aufgabe „${aktualisiert.kurztext}" wiedereröffnet.`,
      });
      return aktualisiert;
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
