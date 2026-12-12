-- CreateEnum
CREATE TYPE "ArbeitsplanBenachrichtigungTyp" AS ENUM ('AUFGABE_ZUGEWIESEN', 'AUFGABE_UEBERGABE', 'AUFGABE_WIEDEREROEFFNET');

-- CreateTable
CREATE TABLE "arbeitsplan_benachrichtigungen" (
    "id" UUID NOT NULL,
    "empfaengerId" UUID NOT NULL,
    "typ" "ArbeitsplanBenachrichtigungTyp" NOT NULL,
    "aufgabeId" UUID,
    "titel" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "gelesenAm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "arbeitsplan_benachrichtigungen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "arbeitsplan_benachrichtigungen_empfaengerId_gelesenAm_idx" ON "arbeitsplan_benachrichtigungen"("empfaengerId", "gelesenAm");

-- CreateIndex
CREATE INDEX "arbeitsplan_benachrichtigungen_createdAt_idx" ON "arbeitsplan_benachrichtigungen"("createdAt");

-- AddForeignKey
ALTER TABLE "arbeitsplan_benachrichtigungen" ADD CONSTRAINT "arbeitsplan_benachrichtigungen_empfaengerId_fkey" FOREIGN KEY ("empfaengerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbeitsplan_benachrichtigungen" ADD CONSTRAINT "arbeitsplan_benachrichtigungen_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "aufgaben"("id") ON DELETE SET NULL ON UPDATE CASCADE;
