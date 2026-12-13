-- CreateTable
CREATE TABLE "arbeitsplan_anhaenge" (
    "id" UUID NOT NULL,
    "aufgabeId" UUID,
    "rueckmeldungId" UUID,
    "hochgeladenVonId" UUID NOT NULL,
    "dateiname" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "objectKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "arbeitsplan_anhaenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "arbeitsplan_anhaenge_objectKey_key" ON "arbeitsplan_anhaenge"("objectKey");

-- CreateIndex
CREATE INDEX "arbeitsplan_anhaenge_aufgabeId_idx" ON "arbeitsplan_anhaenge"("aufgabeId");

-- CreateIndex
CREATE INDEX "arbeitsplan_anhaenge_rueckmeldungId_idx" ON "arbeitsplan_anhaenge"("rueckmeldungId");

-- Genau ein Ziel (Aufgabe ODER Rückmeldung) muss gesetzt sein.
ALTER TABLE "arbeitsplan_anhaenge"
  ADD CONSTRAINT "arbeitsplan_anhaenge_ziel_check"
  CHECK (("aufgabeId" IS NOT NULL) <> ("rueckmeldungId" IS NOT NULL));

-- AddForeignKey
ALTER TABLE "arbeitsplan_anhaenge" ADD CONSTRAINT "arbeitsplan_anhaenge_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "aufgaben"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbeitsplan_anhaenge" ADD CONSTRAINT "arbeitsplan_anhaenge_rueckmeldungId_fkey" FOREIGN KEY ("rueckmeldungId") REFERENCES "rueckmeldungen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbeitsplan_anhaenge" ADD CONSTRAINT "arbeitsplan_anhaenge_hochgeladenVonId_fkey" FOREIGN KEY ("hochgeladenVonId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
