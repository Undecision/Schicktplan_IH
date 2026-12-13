import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { Prioritaet, type AuthenticatedUser } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { IhAuftraegeService } from "../src/arbeitsplan/ih-auftraege.service";
import { easyFlowAnreicherungStub } from "./support/easyflow-stub";
import { AufgabenService } from "../src/arbeitsplan/aufgaben.service";
import { BenachrichtigungenService } from "../src/arbeitsplan/benachrichtigungen.service";
import { ArbeitsplanAnhaengeService } from "../src/arbeitsplan/arbeitsplan-anhaenge.service";
import type { NotificationsService } from "../src/notifications/notifications.service";
import type { StorageService } from "../src/storage/storage.service";
import type { VirusScanService } from "../src/anhaenge/virus-scan.service";
import type { UploadedFileLike } from "../src/anhaenge/anhaenge.service";

/**
 * Anhänge an Aufgaben/Rückmeldungen (U14). DB-Logik gegen echte PostgreSQL;
 * MinIO ist durch einen Storage-Stub ersetzt (kein Objekt-Upload im Test).
 */
describe("Arbeitsplan – Anhänge an Aufgaben/Rückmeldungen (e2e)", () => {
  const prisma = new PrismaService();
  const notificationsStub = { dispatch: async () => undefined } as unknown as NotificationsService;
  const benachrichtigungen = new BenachrichtigungenService(prisma, notificationsStub);
  const ih = new IhAuftraegeService(prisma, easyFlowAnreicherungStub(prisma));
  const aufgaben = new AufgabenService(prisma, benachrichtigungen);

  const gespeicherteObjekte: string[] = [];
  const entfernteObjekte: string[] = [];
  const storageStub = {
    putObject: async (key: string) => {
      gespeicherteObjekte.push(key);
    },
    removeObject: async (key: string) => {
      entfernteObjekte.push(key);
    },
    getObjectStream: async () => ({}) as NodeJS.ReadableStream,
  } as unknown as StorageService;
  const virusStub = { scan: async () => undefined } as unknown as VirusScanService;
  const anhaenge = new ArbeitsplanAnhaengeService(prisma, storageStub, virusStub);

  const RUN = Date.now();
  let fachbereichId: string;
  let planer: AuthenticatedUser;
  let maA: AuthenticatedUser;
  const auftragsIds: string[] = [];

  const user = (id: string, perms: string[] = []): AuthenticatedUser => ({
    id,
    username: id,
    email: `${id}@test.local`,
    name: id,
    rollen: [],
    permissions: perms as AuthenticatedUser["permissions"],
    gewerkeSichtbarkeit: [],
  });

  const datei = (name: string): UploadedFileLike => ({
    originalname: name,
    mimetype: "image/png",
    size: 12,
    buffer: Buffer.from("test-content"),
  });

  beforeAll(async () => {
    await prisma.$connect();
    const fb = await prisma.fachbereich.create({ data: { name: `AN-FB-${RUN}` } });
    fachbereichId = fb.id;
    const uP = await prisma.user.create({
      data: { username: `an-p-${RUN}`, email: `an-p-${RUN}@t.local`, name: "Planer" },
    });
    const uA = await prisma.user.create({
      data: { username: `an-a-${RUN}`, email: `an-a-${RUN}@t.local`, name: "MA A" },
    });
    planer = user(uP.id);
    maA = user(uA.id);
  });

  afterAll(async () => {
    await prisma.arbeitsplanAnhang.deleteMany({
      where: { aufgabe: { ihAuftragId: { in: auftragsIds } } },
    });
    await prisma.aufgabe.deleteMany({ where: { ihAuftragId: { in: auftragsIds } } });
    await prisma.ihAuftrag.deleteMany({ where: { id: { in: auftragsIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [planer.id, maA.id] } } });
    await prisma.fachbereich.delete({ where: { id: fachbereichId } });
    await prisma.$disconnect();
  });

  async function neueAufgabe() {
    const nr = `${RUN}${auftragsIds.length}`.slice(-9);
    const auftrag = await ih.create({ sapAuftragsnummer: nr, kurztext: "AN" });
    auftragsIds.push(auftrag.id);
    return aufgaben.create(planer, {
      ihAuftragId: auftrag.id,
      kurztext: "Aufgabe mit Anhang",
      beschreibung: "...",
      prioritaet: Prioritaet.NORMAL,
      hauptverantwortlicherId: maA.id,
      fachbereichId,
      faelligkeit: new Date().toISOString(),
    });
  }

  it("lädt einen Anhang zur Aufgabe hoch und listet ihn", async () => {
    const aufgabe = await neueAufgabe();
    const hoch = await anhaenge.upload(maA, { aufgabeId: aufgabe.id }, datei("foto.png"));
    expect(hoch.aufgabeId).toBe(aufgabe.id);
    expect(hoch.rueckmeldungId).toBeNull();
    expect(
      gespeicherteObjekte.some((k) => k.startsWith(`arbeitsplan/aufgaben/${aufgabe.id}/`)),
    ).toBe(true);

    const liste = await anhaenge.list({ aufgabeId: aufgabe.id });
    expect(liste).toHaveLength(1);
    expect(liste[0].dateiname).toBe("foto.png");
  });

  it("verweigert Upload auf nicht existierende Aufgabe (404)", async () => {
    await expect(
      anhaenge.upload(maA, { aufgabeId: "00000000-0000-0000-0000-000000000000" }, datei("x.png")),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("CHECK-Constraint: genau ein Ziel – weder-noch wird abgelehnt", async () => {
    await expect(
      prisma.arbeitsplanAnhang.create({
        data: {
          dateiname: "k.png",
          mime: "image/png",
          groesse: 1,
          objectKey: `arbeitsplan/invalid/${RUN}-none`,
          hochgeladenVonId: maA.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("Löschen: Fremder ohne manage verboten, Hochladender erlaubt", async () => {
    const aufgabe = await neueAufgabe();
    const hoch = await anhaenge.upload(maA, { aufgabeId: aufgabe.id }, datei("beleg.png"));

    await expect(
      anhaenge.remove(planer, { aufgabeId: aufgabe.id }, hoch.id),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const vorher = entfernteObjekte.length;
    await anhaenge.remove(maA, { aufgabeId: aufgabe.id }, hoch.id);
    const liste = await anhaenge.list({ aufgabeId: aufgabe.id });
    expect(liste.find((a) => a.id === hoch.id)).toBeUndefined();
    expect(entfernteObjekte.length).toBe(vorher + 1); // MinIO-Objekt wurde aufgeräumt
  });

  it("Planung (manage) darf fremden Anhang löschen", async () => {
    const aufgabe = await neueAufgabe();
    const hoch = await anhaenge.upload(maA, { aufgabeId: aufgabe.id }, datei("plan.png"));
    const planerMitManage = user(planer.id, ["arbeitsplan:aufgaben:manage"]);
    await anhaenge.remove(planerMitManage, { aufgabeId: aufgabe.id }, hoch.id);
    const liste = await anhaenge.list({ aufgabeId: aufgabe.id });
    expect(liste.find((a) => a.id === hoch.id)).toBeUndefined();
  });
});
