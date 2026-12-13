-- CreateEnum
CREATE TYPE "WartungsereignisTyp" AS ENUM ('WARTUNG', 'REVISION');

-- CreateEnum
CREATE TYPE "WplStatus" AS ENUM ('P', 'S', 'W', 'R');

-- CreateEnum
CREATE TYPE "VorlageTyp" AS ENUM ('WARTUNGSUEBERGABE');

-- CreateEnum
CREATE TYPE "WartungsuebergabeStatus" AS ENUM ('ENTWURF', 'VERSENDET', 'ABGESCHLOSSEN');

-- CreateEnum
CREATE TYPE "ImportArt" AS ENUM ('SAP', 'WPL');

-- CreateEnum
CREATE TYPE "ImportAusloeser" AS ENUM ('MANUELL', 'ZEITPLAN');

-- CreateEnum
CREATE TYPE "ImportErgebnis" AS ENUM ('ERFOLG', 'TEILWEISE', 'FEHLER');

-- CreateTable
CREATE TABLE "anlagen" (
    "id" UUID NOT NULL,
    "kennung" TEXT NOT NULL,
    "bezeichnung" TEXT NOT NULL,
    "produktionsbereich" TEXT,
    "wplBezeichnung" TEXT,
    "empfaengerAn" TEXT[],
    "empfaengerCc" TEXT[],
    "protokollVorlageId" UUID,
    "aktiv" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "anlagen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anlage_technische_plaetze" (
    "id" UUID NOT NULL,
    "anlageId" UUID NOT NULL,
    "technischerPlatzId" UUID NOT NULL,
    "gueltigVon" TIMESTAMP(3),
    "gueltigBis" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anlage_technische_plaetze_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wartungsereignisse" (
    "id" UUID NOT NULL,
    "anlageId" UUID NOT NULL,
    "typ" "WartungsereignisTyp" NOT NULL,
    "beginn" TIMESTAMP(3) NOT NULL,
    "ende" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wartungsereignisse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wpl_importe" (
    "id" UUID NOT NULL,
    "istAktuell" BOOLEAN NOT NULL DEFAULT false,
    "importProtokollId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wpl_importe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wpl_zellen" (
    "id" UUID NOT NULL,
    "wplImportId" UUID NOT NULL,
    "anlageId" UUID NOT NULL,
    "datum" DATE NOT NULL,
    "schichtId" UUID NOT NULL,
    "status" "WplStatus" NOT NULL,
    "zelltext" TEXT,
    "wartungsereignisId" UUID,

    CONSTRAINT "wpl_zellen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vorlagen" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "typ" "VorlageTyp" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "objectKey" TEXT NOT NULL,
    "istStandard" BOOLEAN NOT NULL DEFAULT false,
    "anlageId" UUID,
    "platzhalter" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vorlagen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wartungsuebergaben" (
    "id" UUID NOT NULL,
    "wartungsereignisId" UUID NOT NULL,
    "anlageId" UUID NOT NULL,
    "vorlageId" UUID,
    "vorlageVersion" INTEGER,
    "pdfObjectKey" TEXT,
    "signiertesPdfObjectKey" TEXT,
    "status" "WartungsuebergabeStatus" NOT NULL DEFAULT 'ENTWURF',
    "uebergabe" JSONB,
    "rueckgabe" JSONB,
    "empfaengerSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wartungsuebergaben_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_protokolle" (
    "id" UUID NOT NULL,
    "art" "ImportArt" NOT NULL,
    "ausloeser" "ImportAusloeser" NOT NULL,
    "benutzerId" UUID,
    "dateiname" TEXT,
    "gestartetAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "beendetAm" TIMESTAMP(3),
    "anzahlNeu" INTEGER NOT NULL DEFAULT 0,
    "anzahlAktualisiert" INTEGER NOT NULL DEFAULT 0,
    "anzahlFehler" INTEGER NOT NULL DEFAULT 0,
    "fehlerDetails" JSONB,
    "ergebnis" "ImportErgebnis",

    CONSTRAINT "import_protokolle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "benutzer_einstellungen" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "wert" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "benutzer_einstellungen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "anlagen_kennung_key" ON "anlagen"("kennung");

-- CreateIndex
CREATE INDEX "anlagen_produktionsbereich_idx" ON "anlagen"("produktionsbereich");

-- CreateIndex
CREATE INDEX "anlage_technische_plaetze_anlageId_idx" ON "anlage_technische_plaetze"("anlageId");

-- CreateIndex
CREATE INDEX "anlage_technische_plaetze_technischerPlatzId_idx" ON "anlage_technische_plaetze"("technischerPlatzId");

-- CreateIndex
CREATE INDEX "wartungsereignisse_anlageId_idx" ON "wartungsereignisse"("anlageId");

-- CreateIndex
CREATE INDEX "wartungsereignisse_beginn_idx" ON "wartungsereignisse"("beginn");

-- CreateIndex
CREATE INDEX "wpl_importe_istAktuell_idx" ON "wpl_importe"("istAktuell");

-- CreateIndex
CREATE INDEX "wpl_zellen_wplImportId_idx" ON "wpl_zellen"("wplImportId");

-- CreateIndex
CREATE INDEX "wpl_zellen_anlageId_datum_idx" ON "wpl_zellen"("anlageId", "datum");

-- CreateIndex
CREATE INDEX "wpl_zellen_wartungsereignisId_idx" ON "wpl_zellen"("wartungsereignisId");

-- CreateIndex
CREATE INDEX "vorlagen_typ_idx" ON "vorlagen"("typ");

-- CreateIndex
CREATE INDEX "vorlagen_anlageId_idx" ON "vorlagen"("anlageId");

-- CreateIndex
CREATE INDEX "wartungsuebergaben_wartungsereignisId_idx" ON "wartungsuebergaben"("wartungsereignisId");

-- CreateIndex
CREATE INDEX "wartungsuebergaben_anlageId_idx" ON "wartungsuebergaben"("anlageId");

-- CreateIndex
CREATE INDEX "wartungsuebergaben_status_idx" ON "wartungsuebergaben"("status");

-- CreateIndex
CREATE INDEX "import_protokolle_art_idx" ON "import_protokolle"("art");

-- CreateIndex
CREATE INDEX "import_protokolle_gestartetAm_idx" ON "import_protokolle"("gestartetAm");

-- CreateIndex
CREATE UNIQUE INDEX "benutzer_einstellungen_userId_key_key" ON "benutzer_einstellungen"("userId", "key");

-- AddForeignKey
ALTER TABLE "ih_auftraege" ADD CONSTRAINT "ih_auftraege_anlageId_fkey" FOREIGN KEY ("anlageId") REFERENCES "anlagen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anlagen" ADD CONSTRAINT "anlagen_protokollVorlageId_fkey" FOREIGN KEY ("protokollVorlageId") REFERENCES "vorlagen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anlage_technische_plaetze" ADD CONSTRAINT "anlage_technische_plaetze_anlageId_fkey" FOREIGN KEY ("anlageId") REFERENCES "anlagen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anlage_technische_plaetze" ADD CONSTRAINT "anlage_technische_plaetze_technischerPlatzId_fkey" FOREIGN KEY ("technischerPlatzId") REFERENCES "technische_plaetze"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wartungsereignisse" ADD CONSTRAINT "wartungsereignisse_anlageId_fkey" FOREIGN KEY ("anlageId") REFERENCES "anlagen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wpl_importe" ADD CONSTRAINT "wpl_importe_importProtokollId_fkey" FOREIGN KEY ("importProtokollId") REFERENCES "import_protokolle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wpl_zellen" ADD CONSTRAINT "wpl_zellen_wplImportId_fkey" FOREIGN KEY ("wplImportId") REFERENCES "wpl_importe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wpl_zellen" ADD CONSTRAINT "wpl_zellen_anlageId_fkey" FOREIGN KEY ("anlageId") REFERENCES "anlagen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wpl_zellen" ADD CONSTRAINT "wpl_zellen_schichtId_fkey" FOREIGN KEY ("schichtId") REFERENCES "schicht_definitionen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wpl_zellen" ADD CONSTRAINT "wpl_zellen_wartungsereignisId_fkey" FOREIGN KEY ("wartungsereignisId") REFERENCES "wartungsereignisse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vorlagen" ADD CONSTRAINT "vorlagen_anlageId_fkey" FOREIGN KEY ("anlageId") REFERENCES "anlagen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wartungsuebergaben" ADD CONSTRAINT "wartungsuebergaben_wartungsereignisId_fkey" FOREIGN KEY ("wartungsereignisId") REFERENCES "wartungsereignisse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wartungsuebergaben" ADD CONSTRAINT "wartungsuebergaben_anlageId_fkey" FOREIGN KEY ("anlageId") REFERENCES "anlagen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wartungsuebergaben" ADD CONSTRAINT "wartungsuebergaben_vorlageId_fkey" FOREIGN KEY ("vorlageId") REFERENCES "vorlagen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_protokolle" ADD CONSTRAINT "import_protokolle_benutzerId_fkey" FOREIGN KEY ("benutzerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "benutzer_einstellungen" ADD CONSTRAINT "benutzer_einstellungen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
