import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { ArbeitsplatzZuordnungService } from "./arbeitsplatz-zuordnung.service";
import {
  CreateArbeitsplatzZuordnungDto,
  UpdateArbeitsplatzZuordnungDto,
} from "./dto/arbeitsplatz-zuordnung.dto";

/** Pflege der SAP-Arbeitsplatz-Zuordnung (E20/U09). */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan/arbeitsplatz-zuordnungen")
export class ArbeitsplatzZuordnungController {
  constructor(private readonly service: ArbeitsplatzZuordnungService) {}

  @RequirePermissions("arbeitsplan:planung:read")
  @Get()
  liste() {
    return this.service.liste();
  }

  @Audited("SapArbeitsplatzZuordnung")
  @RequirePermissions("arbeitsplan:import:sap")
  @Post()
  erstelle(@Body() dto: CreateArbeitsplatzZuordnungDto) {
    return this.service.erstelle(dto.arbeitsplatz);
  }

  @Audited("SapArbeitsplatzZuordnung")
  @RequirePermissions("arbeitsplan:import:sap")
  @Patch(":id")
  aktualisiere(@Param("id") id: string, @Body() dto: UpdateArbeitsplatzZuordnungDto) {
    return this.service.aktualisiere(id, dto);
  }
}
