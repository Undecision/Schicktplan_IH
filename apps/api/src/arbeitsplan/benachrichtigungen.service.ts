import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ArbeitsplanBenachrichtigungTyp,
  type AuthenticatedUser,
  type BenachrichtigungenResponse,
} from "@schichtbuch/shared";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";

/**
 * In-App-Benachrichtigungen des Moduls „Arbeitsplan" (D01). Pro Ereignis entsteht
 * ein Datensatz je Empfänger; gelesen/ungelesen wird über `gelesenAm` abgebildet.
 * Der optionale E-Mail-Versand läuft entkoppelt (fire-and-forget) über den
 * bestehenden NotificationsService und blockiert die auslösende Operation nie.
 */
@Injectable()
export class BenachrichtigungenService {
  private readonly logger = new Logger(BenachrichtigungenService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Erzeugt Benachrichtigungen für eine Menge Empfänger innerhalb einer
   * laufenden Transaktion (z. B. Aufgabenanlage/Übergabe). Der Auslöser wird
   * nicht benachrichtigt. Reiner DB-Teil – ohne E-Mail, damit die Transaktion
   * schlank bleibt.
   */
  async erzeugeInTx(
    tx: Prisma.TransactionClient,
    input: {
      empfaengerIds: string[];
      ausloeserId: string;
      typ: ArbeitsplanBenachrichtigungTyp;
      aufgabeId: string;
      titel: string;
      text: string;
    },
  ): Promise<void> {
    const empfaenger = [...new Set(input.empfaengerIds)].filter((id) => id !== input.ausloeserId);
    if (empfaenger.length === 0) return;
    await tx.arbeitsplanBenachrichtigung.createMany({
      data: empfaenger.map((empfaengerId) => ({
        empfaengerId,
        typ: input.typ,
        aufgabeId: input.aufgabeId,
        titel: input.titel,
        text: input.text,
      })),
    });
  }

  /** Optionaler E-Mail-Hinweis (entkoppelt). Fehler werden nur geloggt. */
  benachrichtigePerEmailFireAndForget(betreff: string, text: string): void {
    void this.notifications.dispatch({ betreff, text }).catch((error: unknown) => {
      this.logger.warn(`E-Mail-Benachrichtigung fehlgeschlagen: ${(error as Error).message}`);
    });
  }

  /** Liste (neueste zuerst) inkl. Zähler ungelesener Benachrichtigungen. */
  async listeFuer(
    user: AuthenticatedUser,
    nurUngelesen = false,
  ): Promise<BenachrichtigungenResponse> {
    const [eintraege, ungelesen] = await Promise.all([
      this.prisma.arbeitsplanBenachrichtigung.findMany({
        where: { empfaengerId: user.id, ...(nurUngelesen ? { gelesenAm: null } : {}) },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      this.prisma.arbeitsplanBenachrichtigung.count({
        where: { empfaengerId: user.id, gelesenAm: null },
      }),
    ]);
    return {
      eintraege: eintraege.map((b) => ({
        id: b.id,
        typ: b.typ as ArbeitsplanBenachrichtigungTyp,
        aufgabeId: b.aufgabeId,
        titel: b.titel,
        text: b.text,
        gelesenAm: b.gelesenAm ? b.gelesenAm.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
      })),
      ungelesen,
    };
  }

  async markiereGelesen(user: AuthenticatedUser, id: string): Promise<{ ungelesen: number }> {
    await this.prisma.arbeitsplanBenachrichtigung.updateMany({
      where: { id, empfaengerId: user.id, gelesenAm: null },
      data: { gelesenAm: new Date() },
    });
    return { ungelesen: await this.zaehleUngelesen(user) };
  }

  async markiereAlleGelesen(user: AuthenticatedUser): Promise<{ ungelesen: number }> {
    await this.prisma.arbeitsplanBenachrichtigung.updateMany({
      where: { empfaengerId: user.id, gelesenAm: null },
      data: { gelesenAm: new Date() },
    });
    return { ungelesen: 0 };
  }

  private zaehleUngelesen(user: AuthenticatedUser): Promise<number> {
    return this.prisma.arbeitsplanBenachrichtigung.count({
      where: { empfaengerId: user.id, gelesenAm: null },
    });
  }
}
