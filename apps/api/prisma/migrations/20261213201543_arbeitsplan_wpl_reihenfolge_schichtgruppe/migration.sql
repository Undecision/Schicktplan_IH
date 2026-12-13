-- WPL: Anlagenreihenfolge + anwesende Schichtgruppe je Datum/Schicht.
ALTER TABLE "anlagen" ADD COLUMN "sortierung" INTEGER;

CREATE TABLE "wpl_schichtbesetzungen" (
    "id" UUID NOT NULL,
    "wplImportId" UUID NOT NULL,
    "datum" DATE NOT NULL,
    "schichtId" UUID NOT NULL,
    "gruppe" TEXT NOT NULL,

    CONSTRAINT "wpl_schichtbesetzungen_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "wpl_schichtbesetzungen_wplImportId_datum_schichtId_key" ON "wpl_schichtbesetzungen"("wplImportId", "datum", "schichtId");

ALTER TABLE "wpl_schichtbesetzungen" ADD CONSTRAINT "wpl_schichtbesetzungen_wplImportId_fkey" FOREIGN KEY ("wplImportId") REFERENCES "wpl_importe"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wpl_schichtbesetzungen" ADD CONSTRAINT "wpl_schichtbesetzungen_schichtId_fkey" FOREIGN KEY ("schichtId") REFERENCES "schicht_definitionen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
