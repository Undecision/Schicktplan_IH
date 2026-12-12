import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { IhAuftraegeController } from "./ih-auftraege.controller";
import { IhAuftraegeService } from "./ih-auftraege.service";
import { AufgabenController } from "./aufgaben.controller";
import { AufgabenService } from "./aufgaben.service";
import { RueckmeldungenService } from "./rueckmeldungen.service";
import { ZeitbuchungenController } from "./zeitbuchungen.controller";
import { ZeitbuchungenService } from "./zeitbuchungen.service";

/**
 * Modul „Arbeitsplan" – Phase 1 (Fundament): die vier Kernobjekte
 * IH-Auftrag, Aufgabe, Rückmeldung, Zeitbuchung mit ihrer Integritätslogik.
 * Weitere Submodule (Import, Wochenplan, Wartungsübergabe, Export,
 * Benachrichtigungen) folgen in den Phasen 2–5.
 */
@Module({
  imports: [AuthModule],
  controllers: [IhAuftraegeController, AufgabenController, ZeitbuchungenController],
  providers: [IhAuftraegeService, AufgabenService, RueckmeldungenService, ZeitbuchungenService],
  exports: [IhAuftraegeService, AufgabenService, RueckmeldungenService, ZeitbuchungenService],
})
export class ArbeitsplanModule {}
