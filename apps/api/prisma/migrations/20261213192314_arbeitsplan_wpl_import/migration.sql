-- WPL-Import (U02, E16/E18): Ereignistypen laut WPL-Legende, Umbau-Status,
-- Ereignistext + „im Plan"-Kennzeichen, eindeutiger Ereignisschlüssel.
ALTER TYPE "WartungsereignisTyp" RENAME VALUE 'REVISION' TO 'REPARATUR';
ALTER TYPE "WartungsereignisTyp" ADD VALUE 'STILLSTAND';
ALTER TYPE "WplStatus" ADD VALUE 'U';

ALTER TABLE "wartungsereignisse" ADD COLUMN "text" TEXT;
ALTER TABLE "wartungsereignisse" ADD COLUMN "aktivImPlan" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX "wartungsereignisse_anlageId_typ_beginn_key" ON "wartungsereignisse"("anlageId", "typ", "beginn");
CREATE INDEX "wpl_zellen_wplImportId_datum_idx" ON "wpl_zellen"("wplImportId", "datum");
