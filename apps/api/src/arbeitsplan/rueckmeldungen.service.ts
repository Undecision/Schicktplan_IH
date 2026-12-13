import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ForbiddenException } from "@nestjs/common";
import {
  ArbeitsplanBenachrichtigungTyp,
  AufgabeMitarbeiterRolle,
  AufgabeStatus,
  istOffenerStatus,
  type AuthenticatedUser,
  type CreateRueckmeldungRequest,
  type Paginated,
  type RueckmeldungFilter,
  type RueckmeldungUebersichtItem,
  type UpdateRueckmeldungRequest,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { BenachrichtigungenService } from "./benachrichtigungen.service";

/**
 * Rückmeldungen (Modul „Arbeitsplan", Kernobjekt 3). Jede Rückmeldung ist ein
 * eigenständiges, unveränderliches Ereignis zur Aufgabe und trägt die
 * Statusentscheidung. Eine Rückmeldung erzeugt NIE automatisch eine Zeitbuchung
 * (AP-DM-002, AT-35). Die Statuslogik (D02/D03) wird hier durchgesetzt.
 */
@Injectable()
export class RueckmeldungenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly benachrichtigungen: BenachrichtigungenService,
  ) {}

  async create(user: AuthenticatedUser, aufgabeId: string, dto: CreateRueckmeldungRequest) {
    const aufgabe = await this.prisma.aufgabe.findFirst({
      where: { id: aufgabeId, deletedAt: null },
    });
    if (!aufgabe) throw new NotFoundException("Aufgabe nicht gefunden.");
    if (!istOffenerStatus(aufgabe.status)) {
      throw new BadRequestException(
        "Zu einer abgeschlossenen Aufgabe sind keine Rückmeldungen möglich.",
      );
    }
    if (!dto.text?.trim()) {
      throw new BadRequestException("Rückmeldetext ist erforderlich.");
    }
    this.pruefePflichtfelder(dto);

    return this.prisma.$transaction(async (tx) => {
      const rueckmeldung = await tx.rueckmeldung.create({
        data: {
          aufgabeId,
          text: dto.text,
          statusEntscheidung: dto.statusEntscheidung,
          autorId: user.id,
          zieltermin: dto.zieltermin ? new Date(dto.zieltermin) : null,
          zielschichtId: dto.zielschichtId ?? null,
          zielMitarbeiterId: dto.zielMitarbeiterId ?? null,
          grund: dto.grund ?? null,
        },
      });
      await this.wendeStatusAn(tx, user, aufgabe, dto);
      return rueckmeldung;
    });
  }

  /**
   * Werksweite Rückmeldungsübersicht (E21) mit Filtern und Paginierung. Jede
   * Zeile ist ein unveränderliches Rückmeldeereignis inkl. Aufgaben-/SAP-Bezug.
   */
  async uebersicht(
    filter: RueckmeldungFilter = {},
  ): Promise<Paginated<RueckmeldungUebersichtItem>> {
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 25));

    const where: Prisma.RueckmeldungWhereInput = {};
    if (filter.q?.trim()) {
      const q = filter.q.trim();
      where.OR = [
        { text: { contains: q, mode: "insensitive" } },
        { grund: { contains: q, mode: "insensitive" } },
        { aufgabe: { kurztext: { contains: q, mode: "insensitive" } } },
        { aufgabe: { aufgabenNummer: { contains: q, mode: "insensitive" } } },
      ];
    }
    if (filter.statusEntscheidung) where.statusEntscheidung = filter.statusEntscheidung;
    if (filter.autorId) where.autorId = filter.autorId;
    if (filter.ihAuftragId) where.aufgabe = { ihAuftragId: filter.ihAuftragId };
    if (filter.von || filter.bis) {
      where.createdAt = {};
      if (filter.von) where.createdAt.gte = new Date(`${filter.von}T00:00:00`);
      if (filter.bis) {
        const bis = new Date(`${filter.bis}T00:00:00`);
        bis.setDate(bis.getDate() + 1);
        where.createdAt.lt = bis;
      }
    }

    const [rows, total] = await Promise.all([
      this.prisma.rueckmeldung.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          aufgabe: {
            select: {
              id: true,
              aufgabenNummer: true,
              kurztext: true,
              ihAuftrag: { select: { sapAuftragsnummer: true } },
            },
          },
          autor: { select: { name: true } },
          zielschicht: { select: { name: true } },
          zielMitarbeiter: { select: { name: true } },
        },
      }),
      this.prisma.rueckmeldung.count({ where }),
    ]);

    const items: RueckmeldungUebersichtItem[] = rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      aufgabeId: r.aufgabe.id,
      aufgabenNummer: r.aufgabe.aufgabenNummer,
      aufgabeKurztext: r.aufgabe.kurztext,
      sapAuftragsnummer: r.aufgabe.ihAuftrag.sapAuftragsnummer,
      statusEntscheidung: r.statusEntscheidung as AufgabeStatus,
      text: r.text,
      grund: r.grund,
      autorName: r.autor.name,
      zielschichtName: r.zielschicht?.name ?? null,
      zielMitarbeiterName: r.zielMitarbeiter?.name ?? null,
    }));
    return { items, total, page, pageSize };
  }

  /**
   * Nachträgliche Korrektur von Text/Begründung einer Rückmeldung (z. B. nach
   * Abschluss). Die Statusentscheidung bleibt unverändert; ändern darf der Autor
   * oder wer Aufgaben verwaltet.
   */
  async aktualisiere(user: AuthenticatedUser, id: string, dto: UpdateRueckmeldungRequest) {
    const vorhanden = await this.prisma.rueckmeldung.findUnique({
      where: { id },
      select: { id: true, autorId: true },
    });
    if (!vorhanden) throw new NotFoundException("Rückmeldung nicht gefunden.");
    const darfVerwalten = user.permissions.includes("arbeitsplan:aufgaben:manage" as never);
    if (vorhanden.autorId !== user.id && !darfVerwalten) {
      throw new ForbiddenException("Nur der Autor oder die Planung darf die Rückmeldung ändern.");
    }
    if (dto.text !== undefined && !dto.text.trim()) {
      throw new BadRequestException("Rückmeldetext darf nicht leer sein.");
    }
    return this.prisma.rueckmeldung.update({
      where: { id },
      data: {
        ...(dto.text !== undefined ? { text: dto.text } : {}),
        ...(dto.grund !== undefined ? { grund: dto.grund } : {}),
      },
    });
  }

  private pruefePflichtfelder(dto: CreateRueckmeldungRequest) {
    switch (dto.statusEntscheidung) {
      case AufgabeStatus.GESCHOBEN:
        // D02: neues Datum + Schicht + Begründung zwingend.
        if (!dto.zieltermin) throw new BadRequestException("Neuer Plantermin ist erforderlich.");
        if (!dto.zielschichtId) throw new BadRequestException("Neue Schicht ist erforderlich.");
        break;
      case AufgabeStatus.AN_FOLGESCHICHT:
        // D03: Zielschicht, Zielmitarbeiter und Rückmeldetext zwingend.
        if (!dto.zielschichtId) throw new BadRequestException("Zielschicht ist erforderlich.");
        if (!dto.zielMitarbeiterId)
          throw new BadRequestException("Zielmitarbeiter ist erforderlich.");
        break;
      case AufgabeStatus.NICHT_MOEGLICH:
        if (!dto.grund?.trim()) throw new BadRequestException("Begründung ist erforderlich.");
        break;
      default:
        break;
    }
  }

  /**
   * Wendet die Statusentscheidung auf die Aufgabe an. Wichtig (E4): die
   * verbindliche Fälligkeit wird NICHT automatisch geändert. Bei Übergabe (D03)
   * wechselt der Hauptverantwortliche; bestehende Zeitbuchungen bleiben beim
   * tatsächlichen Mitarbeiter (AT-34).
   */
  private async wendeStatusAn(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUser,
    aufgabe: { id: string; aufgabenNummer: string; kurztext: string },
    dto: CreateRueckmeldungRequest,
  ) {
    const daten: Prisma.AufgabeUpdateInput = { status: dto.statusEntscheidung };

    switch (dto.statusEntscheidung) {
      case AufgabeStatus.ERLEDIGT:
        daten.tatsAbschluss = new Date();
        break;
      case AufgabeStatus.GESCHOBEN:
        daten.aktPlantermin = dto.zieltermin ? new Date(dto.zieltermin) : undefined;
        if (dto.zielschichtId) daten.schicht = { connect: { id: dto.zielschichtId } };
        break;
      case AufgabeStatus.AN_FOLGESCHICHT:
        if (dto.zielschichtId) daten.schicht = { connect: { id: dto.zielschichtId } };
        await this.uebergebeHauptverantwortung(tx, aufgabe.id, dto.zielMitarbeiterId!);
        // D01/D03: der neue Hauptverantwortliche wird über die Übergabe informiert.
        await this.benachrichtigungen.erzeugeInTx(tx, {
          empfaengerIds: [dto.zielMitarbeiterId!],
          ausloeserId: user.id,
          typ: ArbeitsplanBenachrichtigungTyp.AUFGABE_UEBERGABE,
          aufgabeId: aufgabe.id,
          titel: `Aufgabe ${aufgabe.aufgabenNummer} an Sie übergeben`,
          text: `${user.name} hat Ihnen die Aufgabe „${aufgabe.kurztext}" übergeben.`,
        });
        break;
      default:
        break;
    }

    await tx.aufgabe.update({ where: { id: aufgabe.id }, data: daten });
  }

  /** Setzt den bisherigen Hauptverantwortlichen inaktiv und bestimmt einen neuen. */
  private async uebergebeHauptverantwortung(
    tx: Prisma.TransactionClient,
    aufgabeId: string,
    neuerUserId: string,
  ) {
    await tx.aufgabeMitarbeiter.updateMany({
      where: {
        aufgabeId,
        rolle: AufgabeMitarbeiterRolle.HAUPTVERANTWORTLICH,
        gueltigBis: null,
      },
      data: { gueltigBis: new Date() },
    });
    await tx.aufgabeMitarbeiter.create({
      data: {
        aufgabeId,
        userId: neuerUserId,
        rolle: AufgabeMitarbeiterRolle.HAUPTVERANTWORTLICH,
      },
    });
  }
}
