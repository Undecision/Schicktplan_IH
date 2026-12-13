import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  type AuthenticatedUser,
  type CreateZeitbuchungRequest,
  type KorrekturZeitbuchungRequest,
  type ZeitbuchungExportFilter,
  type ZeitbuchungExportItem,
  type ZeitbuchungTagesuebersicht,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { dauerMinutenRoh, intervalleUeberschneidenSich, runde5 } from "./zeit.util";

/**
 * Zeitbuchungen (Modul „Arbeitsplan", Kernobjekt 4). Eigenständige Zeitdatensätze,
 * dem tatsächlich ausführenden Mitarbeiter zugeordnet (AT-34). Rohwerte bleiben
 * unverändert; die gerundete Dauer (D09) ist die Summenbasis. Korrekturen (E15)
 * erzeugen einen neuen Datensatz und entwerten die Altversion.
 */
@Injectable()
export class ZeitbuchungenService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthenticatedUser, dto: CreateZeitbuchungRequest) {
    const aufgabe = await this.prisma.aufgabe.findFirst({
      where: { id: dto.aufgabeId, deletedAt: null },
    });
    if (!aufgabe) throw new NotFoundException("Aufgabe nicht gefunden.");

    const beginn = new Date(dto.beginn);
    const ende = new Date(dto.ende);
    if (ende.getTime() <= beginn.getTime()) {
      throw new BadRequestException("Das Ende muss nach dem Beginn liegen.");
    }

    const roh = dauerMinutenRoh(beginn, ende);
    const warnungen = await this.pruefeUeberschneidung(user.id, beginn, ende);

    const zeitbuchung = await this.prisma.zeitbuchung.create({
      data: {
        aufgabeId: dto.aufgabeId,
        ausfuehrenderId: user.id,
        beginn,
        ende,
        dauerMinutenRoh: roh,
        dauerMinuten5: runde5(roh),
        rueckmeldungId: dto.rueckmeldungId ?? null,
      },
    });
    // E2: Überschneidung nur als Warnung – Buchung wird dennoch gespeichert.
    return { zeitbuchung, warnungen };
  }

  /**
   * Korrektur (E15): eigene Buchungen jederzeit, fremde nur mit Berechtigung.
   * Grund zwingend; Altwert bleibt als entwertete Version erhalten, nur die
   * gültige Version wird summiert.
   */
  async korrigieren(user: AuthenticatedUser, id: string, dto: KorrekturZeitbuchungRequest) {
    const original = await this.prisma.zeitbuchung.findFirst({ where: { id, gueltig: true } });
    if (!original) throw new NotFoundException("Zeitbuchung nicht gefunden.");

    if (
      original.ausfuehrenderId !== user.id &&
      !user.permissions.includes("arbeitsplan:zeit:korrigieren:fremde" as never)
    ) {
      throw new ForbiddenException("Keine Berechtigung, fremde Zeitbuchungen zu korrigieren.");
    }
    if (!dto.grund?.trim()) throw new BadRequestException("Begründung ist erforderlich.");

    const beginn = new Date(dto.beginn);
    const ende = new Date(dto.ende);
    if (ende.getTime() <= beginn.getTime()) {
      throw new BadRequestException("Das Ende muss nach dem Beginn liegen.");
    }
    const roh = dauerMinutenRoh(beginn, ende);

    return this.prisma.$transaction(async (tx) => {
      await tx.zeitbuchung.update({ where: { id }, data: { gueltig: false } });
      return tx.zeitbuchung.create({
        data: {
          aufgabeId: original.aufgabeId,
          // Zeit bleibt beim tatsächlich ausführenden Mitarbeiter (AT-34).
          ausfuehrenderId: original.ausfuehrenderId,
          beginn,
          ende,
          dauerMinutenRoh: roh,
          dauerMinuten5: runde5(roh),
          rueckmeldungId: original.rueckmeldungId,
          korrekturVonId: id,
          korrekturGrund: dto.grund,
        },
      });
    });
  }

  /**
   * Tagesübersicht der eigenen gültigen Zeitbuchungen (nach Beginn-Datum).
   * `datum` als YYYY-MM-DD; der Tag wird in lokaler Serverzeit abgegrenzt.
   */
  async tagesuebersicht(
    user: AuthenticatedUser,
    datum: string,
  ): Promise<ZeitbuchungTagesuebersicht> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) {
      throw new BadRequestException("Datum im Format YYYY-MM-DD erforderlich.");
    }
    const tagStart = new Date(`${datum}T00:00:00`);
    const tagEnde = new Date(`${datum}T00:00:00`);
    tagEnde.setDate(tagEnde.getDate() + 1);

    const buchungen = await this.prisma.zeitbuchung.findMany({
      where: {
        ausfuehrenderId: user.id,
        gueltig: true,
        beginn: { gte: tagStart, lt: tagEnde },
      },
      orderBy: { beginn: "asc" },
      include: {
        aufgabe: {
          select: {
            id: true,
            aufgabenNummer: true,
            kurztext: true,
            ihAuftrag: { select: { sapAuftragsnummer: true } },
          },
        },
      },
    });

    const positionen = buchungen.map((b) => ({
      id: b.id,
      aufgabeId: b.aufgabeId,
      aufgabenNummer: b.aufgabe.aufgabenNummer,
      kurztext: b.aufgabe.kurztext,
      sapAuftragsnummer: b.aufgabe.ihAuftrag.sapAuftragsnummer,
      beginn: b.beginn.toISOString(),
      ende: b.ende.toISOString(),
      dauerMinuten5: b.dauerMinuten5,
    }));
    return {
      datum,
      positionen,
      summeMinuten: positionen.reduce((s, p) => s + p.dauerMinuten5, 0),
    };
  }

  /** Gültige Zeitbuchungen für den Export (D08), gefiltert, ohne Paginierung. */
  async exportListe(filter: ZeitbuchungExportFilter = {}): Promise<ZeitbuchungExportItem[]> {
    const where: Prisma.ZeitbuchungWhereInput = { gueltig: true };
    if (filter.ausfuehrenderId) where.ausfuehrenderId = filter.ausfuehrenderId;
    if (filter.ihAuftragId) where.aufgabe = { ihAuftragId: filter.ihAuftragId };
    if (filter.von || filter.bis) {
      where.beginn = {};
      if (filter.von) where.beginn.gte = new Date(`${filter.von}T00:00:00`);
      if (filter.bis) {
        const bis = new Date(`${filter.bis}T00:00:00`);
        bis.setDate(bis.getDate() + 1);
        where.beginn.lt = bis;
      }
    }
    const rows = await this.prisma.zeitbuchung.findMany({
      where,
      orderBy: { beginn: "desc" },
      take: 5000,
      include: {
        ausfuehrender: { select: { name: true } },
        aufgabe: {
          select: {
            aufgabenNummer: true,
            kurztext: true,
            ihAuftrag: { select: { sapAuftragsnummer: true } },
          },
        },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      aufgabenNummer: r.aufgabe.aufgabenNummer,
      aufgabeKurztext: r.aufgabe.kurztext,
      sapAuftragsnummer: r.aufgabe.ihAuftrag.sapAuftragsnummer,
      ausfuehrenderName: r.ausfuehrender.name,
      beginn: r.beginn.toISOString(),
      ende: r.ende.toISOString(),
      dauerMinuten5: r.dauerMinuten5,
    }));
  }

  /** Summe der gültigen, gerundeten Dauer je Aufgabe (D09). */
  async summeFuerAufgabe(aufgabeId: string): Promise<number> {
    const agg = await this.prisma.zeitbuchung.aggregate({
      where: { aufgabeId, gueltig: true },
      _sum: { dauerMinuten5: true },
    });
    return agg._sum.dauerMinuten5 ?? 0;
  }

  /** Summe der gültigen, gerundeten Dauer über alle Aufgaben eines IH-Auftrags. */
  async summeFuerAuftrag(ihAuftragId: string): Promise<number> {
    const agg = await this.prisma.zeitbuchung.aggregate({
      where: { gueltig: true, aufgabe: { ihAuftragId } },
      _sum: { dauerMinuten5: true },
    });
    return agg._sum.dauerMinuten5 ?? 0;
  }

  private async pruefeUeberschneidung(
    ausfuehrenderId: string,
    beginn: Date,
    ende: Date,
  ): Promise<string[]> {
    const kandidaten = await this.prisma.zeitbuchung.findMany({
      where: {
        ausfuehrenderId,
        gueltig: true,
        beginn: { lt: ende },
        ende: { gt: beginn },
      },
      select: { beginn: true, ende: true },
    });
    const ueberschneidung = kandidaten.some((k) =>
      intervalleUeberschneidenSich(beginn, ende, k.beginn, k.ende),
    );
    return ueberschneidung
      ? ["Die Buchung überschneidet sich mit einer vorhandenen Zeitbuchung."]
      : [];
  }
}
