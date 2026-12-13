import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { IhAuftraegeController } from "./ih-auftraege.controller";
import { IhAuftraegeService } from "./ih-auftraege.service";
import { AufgabenController } from "./aufgaben.controller";
import { AufgabenService } from "./aufgaben.service";
import { RueckmeldungenService } from "./rueckmeldungen.service";
import { ZeitbuchungenController } from "./zeitbuchungen.controller";
import { ZeitbuchungenService } from "./zeitbuchungen.service";
import { BenachrichtigungenController } from "./benachrichtigungen.controller";
import { BenachrichtigungenService } from "./benachrichtigungen.service";
import { RueckmeldungenController } from "./rueckmeldungen.controller";
import { ExportController } from "./export.controller";
import { ArbeitsplanExportService } from "./arbeitsplan-export.service";
import { ArbeitsplanAnhaengeController } from "./arbeitsplan-anhaenge.controller";
import { ArbeitsplanAnhaengeService } from "./arbeitsplan-anhaenge.service";
import { VirusScanService } from "../anhaenge/virus-scan.service";
import { SapImportController } from "./sap-import.controller";
import { SapImportService } from "./sap-import.service";
import { ArbeitsplatzZuordnungController } from "./arbeitsplatz-zuordnung.controller";
import { ArbeitsplatzZuordnungService } from "./arbeitsplatz-zuordnung.service";
import { EasyFlowAnreicherungService } from "./easyflow-anreicherung.service";
import { IntegrationModule } from "../integration/integration.module";
import { WochenplanController } from "./wochenplan.controller";
import { WplImportService } from "./wpl-import.service";
import { WartungController } from "./wartung.controller";
import { WartungService } from "./wartung.service";
import { AnlagenController } from "./anlagen.controller";
import { AnlagenService } from "./anlagen.service";
import { VorlagenController, WartungsuebergabenController } from "./wartungsuebergaben.controller";
import { WartungsuebergabenService } from "./wartungsuebergaben.service";
import { VorlagenService } from "./vorlagen.service";

/**
 * Modul „Arbeitsplan" – Phase 1 (Fundament) + Phase 2 (Meine Aufgaben):
 * die vier Kernobjekte IH-Auftrag, Aufgabe, Rückmeldung, Zeitbuchung mit
 * ihrer Integritätslogik sowie In-App-Benachrichtigungen (D01) und die
 * Zeitbuchungs-Tagesübersicht. Weitere Submodule (Import, Wochenplan,
 * Wartungsübergabe, Export) folgen in den Phasen 3–5.
 */
@Module({
  imports: [AuthModule, IntegrationModule],
  controllers: [
    IhAuftraegeController,
    AufgabenController,
    ZeitbuchungenController,
    BenachrichtigungenController,
    RueckmeldungenController,
    ExportController,
    ArbeitsplanAnhaengeController,
    SapImportController,
    ArbeitsplatzZuordnungController,
    WochenplanController,
    WartungController,
    AnlagenController,
    WartungsuebergabenController,
    VorlagenController,
  ],
  providers: [
    IhAuftraegeService,
    AufgabenService,
    RueckmeldungenService,
    ZeitbuchungenService,
    BenachrichtigungenService,
    ArbeitsplanExportService,
    ArbeitsplanAnhaengeService,
    VirusScanService,
    SapImportService,
    ArbeitsplatzZuordnungService,
    EasyFlowAnreicherungService,
    WplImportService,
    WartungService,
    AnlagenService,
    WartungsuebergabenService,
    VorlagenService,
  ],
  exports: [IhAuftraegeService, AufgabenService, RueckmeldungenService, ZeitbuchungenService],
})
export class ArbeitsplanModule {}
