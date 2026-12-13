import type { AuthenticatedUser } from "@schichtbuch/shared";
import { PrismaService } from "../src/prisma/prisma.service";
import { IhAuftraegeService } from "../src/arbeitsplan/ih-auftraege.service";
import { easyFlowAnreicherungStub } from "./support/easyflow-stub";

/**
 * Auftragsübersicht: Gewerke-Sichtbarkeit (eingeschränkte Nutzer sehen ihre
 * Gewerke + Aufträge ohne Gewerk), Excel-Spaltenfilter und Sortierung.
 * Benötigt eine laufende PostgreSQL (DATABASE_URL).
 */
describe("Arbeitsplan – Auftragsübersicht Filter/Sortierung (e2e)", () => {
  const prisma = new PrismaService();
  const ih = new IhAuftraegeService(prisma, easyFlowAnreicherungStub(prisma));
  const RUN = `${Date.now()}`.slice(-6);
  const TOKEN = `FILT${RUN}`;
  const A1 = `${RUN}001`;
  const A2 = `${RUN}002`;
  const A3 = `${RUN}003`;

  let gewerkA = "";
  let gewerkB = "";
  let gewerkAName = "";
  let gewerkBName = "";

  const user = (
    gewerkeSichtbarkeit: string[],
    permissions: AuthenticatedUser["permissions"] = [],
  ): AuthenticatedUser => ({
    id: "00000000-0000-0000-0000-000000000000",
    username: "test",
    email: "test@example.com",
    name: "Test",
    rollen: [],
    permissions,
    gewerkeSichtbarkeit,
  });

  const nummern = async (filter: Parameters<typeof ih.list>[0], u?: AuthenticatedUser) =>
    (await ih.list({ kurztext: TOKEN, pageSize: 100, ...filter }, u)).items
      .map((i) => i.sapAuftragsnummer)
      .sort();

  beforeAll(async () => {
    await prisma.$connect();
    gewerkAName = `GW-A-${RUN}`;
    gewerkBName = `GW-B-${RUN}`;
    gewerkA = (await prisma.gewerk.create({ data: { name: gewerkAName } })).id;
    gewerkB = (await prisma.gewerk.create({ data: { name: gewerkBName } })).id;
    await prisma.ihAuftrag.create({
      data: { sapAuftragsnummer: A1, kurztext: `${TOKEN} alpha`, gewerkId: gewerkA, offen: true },
    });
    await prisma.ihAuftrag.create({
      data: {
        sapAuftragsnummer: A2,
        kurztext: `${TOKEN} beta`,
        gewerkId: gewerkB,
        sapAbgeschlossen: true,
        offen: false,
      },
    });
    await prisma.ihAuftrag.create({
      data: { sapAuftragsnummer: A3, kurztext: `${TOKEN} gamma`, offen: true },
    });
  });

  afterAll(async () => {
    await prisma.ihAuftrag.deleteMany({ where: { sapAuftragsnummer: { in: [A1, A2, A3] } } });
    await prisma.gewerk.deleteMany({ where: { id: { in: [gewerkA, gewerkB] } } });
    await prisma.$disconnect();
  });

  it("zeigt ohne Einschränkung alle Treffer", async () => {
    expect(await nummern({})).toEqual([A1, A2, A3]);
  });

  it("filtert nach Gewerk (Mehrfachauswahl)", async () => {
    expect(await nummern({ gewerkIds: [gewerkB] })).toEqual([A2]);
  });

  it("filtert „ohne Gewerk“", async () => {
    expect(await nummern({ ohneGewerk: true })).toEqual([A3]);
  });

  it("kombiniert Gewerk + ohne Gewerk", async () => {
    expect(await nummern({ gewerkIds: [gewerkA], ohneGewerk: true })).toEqual([A1, A3]);
  });

  it("filtert nach SAP-Status", async () => {
    expect(await nummern({ sapStatus: "abgeschlossen" })).toEqual([A2]);
    expect(await nummern({ sapStatus: "offen" })).toEqual([A1, A3]);
  });

  it("Gewerke-Sichtbarkeit: eingeschränkter Nutzer sieht sein Gewerk + Aufträge ohne Gewerk", async () => {
    expect(await nummern({}, user([gewerkAName]))).toEqual([A1, A3]);
  });

  it("Gewerke-Sichtbarkeit: leer = alles sichtbar", async () => {
    expect(await nummern({}, user([]))).toEqual([A1, A2, A3]);
  });

  it("alleGewerke hebt die Einschränkung auf – nur mit Permission", async () => {
    const mitRecht = user([gewerkAName], ["arbeitsplan:planung:alle-gewerke"]);
    const ohneRecht = user([gewerkAName]);
    // Mit Permission + alleGewerke -> alles sichtbar.
    expect(await nummern({ alleGewerke: true }, mitRecht)).toEqual([A1, A2, A3]);
    // Ohne Permission bleibt es trotz alleGewerke bei der Einschränkung.
    expect(await nummern({ alleGewerke: true }, ohneRecht)).toEqual([A1, A3]);
    // Mit Permission, aber Schalter aus -> weiterhin eingeschränkt.
    expect(await nummern({}, mitRecht)).toEqual([A1, A3]);
  });

  it("sortiert nach SAP-Auftragsnummer aufsteigend", async () => {
    const items = (
      await ih.list({ kurztext: TOKEN, pageSize: 100, sortBy: "sapAuftragsnummer", sortDir: "asc" })
    ).items.map((i) => i.sapAuftragsnummer);
    const nurUnsere = items.filter((n) => [A1, A2, A3].includes(n));
    expect(nurUnsere).toEqual([A1, A2, A3]);
  });
});
