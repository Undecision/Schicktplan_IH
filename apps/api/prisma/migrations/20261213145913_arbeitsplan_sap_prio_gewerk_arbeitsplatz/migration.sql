-- AlterTable
ALTER TABLE "ih_auftraege" ADD COLUMN     "gewerkId" UUID,
ADD COLUMN     "sapPrioritaet" "Prioritaet",
ADD COLUMN     "verantwArbeitsplatz" TEXT;

-- CreateTable
CREATE TABLE "sap_arbeitsplatz_zuordnungen" (
    "id" UUID NOT NULL,
    "arbeitsplatz" TEXT NOT NULL,
    "fachbereichId" UUID,
    "gewerkId" UUID,
    "aktiv" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sap_arbeitsplatz_zuordnungen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sap_arbeitsplatz_zuordnungen_arbeitsplatz_key" ON "sap_arbeitsplatz_zuordnungen"("arbeitsplatz");

-- CreateIndex
CREATE INDEX "ih_auftraege_gewerkId_idx" ON "ih_auftraege"("gewerkId");

-- AddForeignKey
ALTER TABLE "ih_auftraege" ADD CONSTRAINT "ih_auftraege_gewerkId_fkey" FOREIGN KEY ("gewerkId") REFERENCES "gewerke"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sap_arbeitsplatz_zuordnungen" ADD CONSTRAINT "sap_arbeitsplatz_zuordnungen_fachbereichId_fkey" FOREIGN KEY ("fachbereichId") REFERENCES "fachbereiche"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sap_arbeitsplatz_zuordnungen" ADD CONSTRAINT "sap_arbeitsplatz_zuordnungen_gewerkId_fkey" FOREIGN KEY ("gewerkId") REFERENCES "gewerke"("id") ON DELETE SET NULL ON UPDATE CASCADE;
