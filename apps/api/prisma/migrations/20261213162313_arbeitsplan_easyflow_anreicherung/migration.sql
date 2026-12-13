-- EasyFlow-Anreicherung (U-EF): eigene Felder, SAP bleibt führend.
ALTER TABLE "ih_auftraege" ADD COLUMN "efStoerung" TEXT;
ALTER TABLE "ih_auftraege" ADD COLUMN "efUrsache" TEXT;
ALTER TABLE "ih_auftraege" ADD COLUMN "efKorrektur" TEXT;
ALTER TABLE "ih_auftraege" ADD COLUMN "efSynchronisiertAm" TIMESTAMP(3);
