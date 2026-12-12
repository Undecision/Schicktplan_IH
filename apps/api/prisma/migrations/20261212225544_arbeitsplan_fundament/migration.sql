-- CreateSequence: werksweit fortlaufende Aufgabennummer (E1), nie wiederverwendet.
-- Speist den DEFAULT der Spalte aufgaben.aufgabenNummer ("AP-000001").
CREATE SEQUENCE "aufgabe_nummer_seq" START 1;

-- CreateEnum
CREATE TYPE "LangtextQuelle" AS ENUM ('EASYFLOW', 'SAP_KURZTEXT', 'MANUELL');

-- CreateEnum
CREATE TYPE "AufgabeStatus" AS ENUM ('GEPLANT', 'GESCHOBEN', 'AN_FOLGESCHICHT', 'NICHT_ERLEDIGT', 'NICHT_MOEGLICH', 'ERLEDIGT', 'STORNIERT');

-- CreateEnum
CREATE TYPE "AufgabeMitarbeiterRolle" AS ENUM ('HAUPTVERANTWORTLICH', 'BETEILIGT');

-- CreateTable
CREATE TABLE "ih_auftraege" (
    "id" UUID NOT NULL,
    "sapAuftragsnummer" TEXT NOT NULL,
    "easyFlowTag" TEXT,
    "kurztext" TEXT NOT NULL,
    "langtextLokal" TEXT,
    "langtextQuelle" "LangtextQuelle",
    "sapStatus" TEXT,
    "sapAbgeschlossen" BOOLEAN NOT NULL DEFAULT false,
    "offen" BOOLEAN NOT NULL DEFAULT true,
    "kostenGesamt" DECIMAL(12,2),
    "sapErstellungsdatum" TIMESTAMP(3),
    "technischerPlatzId" UUID,
    "technischerPlatzCodeRoh" TEXT,
    "fachbereichId" UUID,
    "anlageId" UUID,
    "produktionsbereich" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ih_auftraege_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aufgaben" (
    "id" UUID NOT NULL,
    "aufgabenNummer" TEXT NOT NULL DEFAULT ('AP-' || lpad(nextval('aufgabe_nummer_seq')::text, 6, '0')),
    "ihAuftragId" UUID NOT NULL,
    "kurztext" TEXT NOT NULL,
    "beschreibung" TEXT NOT NULL,
    "prioritaet" "Prioritaet" NOT NULL DEFAULT 'NORMAL',
    "status" "AufgabeStatus" NOT NULL DEFAULT 'GEPLANT',
    "ursprPlantermin" TIMESTAMP(3),
    "aktPlantermin" TIMESTAMP(3),
    "faelligkeit" TIMESTAMP(3) NOT NULL,
    "tatsAbschluss" TIMESTAMP(3),
    "schichtId" UUID,
    "fachbereichId" UUID NOT NULL,
    "erstellerId" UUID NOT NULL,
    "stornoGrund" TEXT,
    "wiedereroeffnetGrund" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "aufgaben_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aufgabe_mitarbeiter" (
    "id" UUID NOT NULL,
    "aufgabeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "rolle" "AufgabeMitarbeiterRolle" NOT NULL,
    "gueltigVon" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gueltigBis" TIMESTAMP(3),

    CONSTRAINT "aufgabe_mitarbeiter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rueckmeldungen" (
    "id" UUID NOT NULL,
    "aufgabeId" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "statusEntscheidung" "AufgabeStatus" NOT NULL,
    "autorId" UUID NOT NULL,
    "zieltermin" TIMESTAMP(3),
    "zielschichtId" UUID,
    "zielMitarbeiterId" UUID,
    "grund" TEXT,
    "korrigiertRueckmeldungId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rueckmeldungen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zeitbuchungen" (
    "id" UUID NOT NULL,
    "aufgabeId" UUID NOT NULL,
    "ausfuehrenderId" UUID NOT NULL,
    "beginn" TIMESTAMP(3) NOT NULL,
    "ende" TIMESTAMP(3) NOT NULL,
    "dauerMinutenRoh" INTEGER NOT NULL,
    "dauerMinuten5" INTEGER NOT NULL,
    "rueckmeldungId" UUID,
    "korrekturVonId" UUID,
    "korrekturGrund" TEXT,
    "gueltig" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zeitbuchungen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ih_auftraege_sapAuftragsnummer_key" ON "ih_auftraege"("sapAuftragsnummer");

-- CreateIndex
CREATE INDEX "ih_auftraege_technischerPlatzId_idx" ON "ih_auftraege"("technischerPlatzId");

-- CreateIndex
CREATE INDEX "ih_auftraege_fachbereichId_idx" ON "ih_auftraege"("fachbereichId");

-- CreateIndex
CREATE INDEX "ih_auftraege_anlageId_idx" ON "ih_auftraege"("anlageId");

-- CreateIndex
CREATE INDEX "ih_auftraege_offen_idx" ON "ih_auftraege"("offen");

-- CreateIndex
CREATE INDEX "ih_auftraege_sapAbgeschlossen_idx" ON "ih_auftraege"("sapAbgeschlossen");

-- CreateIndex
CREATE INDEX "ih_auftraege_createdAt_idx" ON "ih_auftraege"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "aufgaben_aufgabenNummer_key" ON "aufgaben"("aufgabenNummer");

-- CreateIndex
CREATE INDEX "aufgaben_ihAuftragId_idx" ON "aufgaben"("ihAuftragId");

-- CreateIndex
CREATE INDEX "aufgaben_status_idx" ON "aufgaben"("status");

-- CreateIndex
CREATE INDEX "aufgaben_prioritaet_idx" ON "aufgaben"("prioritaet");

-- CreateIndex
CREATE INDEX "aufgaben_aktPlantermin_idx" ON "aufgaben"("aktPlantermin");

-- CreateIndex
CREATE INDEX "aufgaben_faelligkeit_idx" ON "aufgaben"("faelligkeit");

-- CreateIndex
CREATE INDEX "aufgaben_fachbereichId_idx" ON "aufgaben"("fachbereichId");

-- CreateIndex
CREATE INDEX "aufgaben_erstellerId_idx" ON "aufgaben"("erstellerId");

-- CreateIndex
CREATE INDEX "aufgabe_mitarbeiter_aufgabeId_idx" ON "aufgabe_mitarbeiter"("aufgabeId");

-- CreateIndex
CREATE INDEX "aufgabe_mitarbeiter_userId_idx" ON "aufgabe_mitarbeiter"("userId");

-- CreateIndex
CREATE INDEX "rueckmeldungen_aufgabeId_idx" ON "rueckmeldungen"("aufgabeId");

-- CreateIndex
CREATE INDEX "rueckmeldungen_autorId_idx" ON "rueckmeldungen"("autorId");

-- CreateIndex
CREATE INDEX "rueckmeldungen_createdAt_idx" ON "rueckmeldungen"("createdAt");

-- CreateIndex
CREATE INDEX "zeitbuchungen_aufgabeId_idx" ON "zeitbuchungen"("aufgabeId");

-- CreateIndex
CREATE INDEX "zeitbuchungen_ausfuehrenderId_idx" ON "zeitbuchungen"("ausfuehrenderId");

-- CreateIndex
CREATE INDEX "zeitbuchungen_beginn_idx" ON "zeitbuchungen"("beginn");

-- CreateIndex
CREATE INDEX "zeitbuchungen_gueltig_idx" ON "zeitbuchungen"("gueltig");

-- AddForeignKey
ALTER TABLE "ih_auftraege" ADD CONSTRAINT "ih_auftraege_technischerPlatzId_fkey" FOREIGN KEY ("technischerPlatzId") REFERENCES "technische_plaetze"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ih_auftraege" ADD CONSTRAINT "ih_auftraege_fachbereichId_fkey" FOREIGN KEY ("fachbereichId") REFERENCES "fachbereiche"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aufgaben" ADD CONSTRAINT "aufgaben_ihAuftragId_fkey" FOREIGN KEY ("ihAuftragId") REFERENCES "ih_auftraege"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aufgaben" ADD CONSTRAINT "aufgaben_schichtId_fkey" FOREIGN KEY ("schichtId") REFERENCES "schicht_definitionen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aufgaben" ADD CONSTRAINT "aufgaben_fachbereichId_fkey" FOREIGN KEY ("fachbereichId") REFERENCES "fachbereiche"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aufgaben" ADD CONSTRAINT "aufgaben_erstellerId_fkey" FOREIGN KEY ("erstellerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aufgabe_mitarbeiter" ADD CONSTRAINT "aufgabe_mitarbeiter_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "aufgaben"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aufgabe_mitarbeiter" ADD CONSTRAINT "aufgabe_mitarbeiter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rueckmeldungen" ADD CONSTRAINT "rueckmeldungen_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "aufgaben"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rueckmeldungen" ADD CONSTRAINT "rueckmeldungen_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rueckmeldungen" ADD CONSTRAINT "rueckmeldungen_zielschichtId_fkey" FOREIGN KEY ("zielschichtId") REFERENCES "schicht_definitionen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rueckmeldungen" ADD CONSTRAINT "rueckmeldungen_zielMitarbeiterId_fkey" FOREIGN KEY ("zielMitarbeiterId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rueckmeldungen" ADD CONSTRAINT "rueckmeldungen_korrigiertRueckmeldungId_fkey" FOREIGN KEY ("korrigiertRueckmeldungId") REFERENCES "rueckmeldungen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zeitbuchungen" ADD CONSTRAINT "zeitbuchungen_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "aufgaben"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zeitbuchungen" ADD CONSTRAINT "zeitbuchungen_ausfuehrenderId_fkey" FOREIGN KEY ("ausfuehrenderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zeitbuchungen" ADD CONSTRAINT "zeitbuchungen_korrekturVonId_fkey" FOREIGN KEY ("korrekturVonId") REFERENCES "zeitbuchungen"("id") ON DELETE SET NULL ON UPDATE CASCADE;
