import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { IhAuftraegeService } from "./ih-auftraege.service";
import { CreateIhAuftragDto } from "./dto/create-ih-auftrag.dto";
import { IhAuftragQueryDto } from "./dto/planung.query.dto";

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/ih-auftraege")
export class IhAuftraegeController {
  constructor(private readonly service: IhAuftraegeService) {}

  @RequirePermissions("arbeitsplan:planung:read")
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: IhAuftragQueryDto) {
    return this.service.list(query, user);
  }

  @RequirePermissions("arbeitsplan:planung:read")
  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.service.findOne(id);
  }

  @Audited("IhAuftrag")
  @RequirePermissions("arbeitsplan:import:sap")
  @Post()
  create(@Body() dto: CreateIhAuftragDto) {
    return this.service.create(dto);
  }

  @Audited("IhAuftrag")
  @RequirePermissions("arbeitsplan:import:sap")
  @Post(":id/sap-abschluss")
  markiereSapAbgeschlossen(@Param("id") id: string) {
    return this.service.markiereSapAbgeschlossen(id);
  }

  @RequirePermissions("arbeitsplan:planung:read")
  @Post(":id/easyflow")
  aktualisiereEasyFlow(@Param("id") id: string) {
    return this.service.aktualisiereEasyFlow(id);
  }
}
