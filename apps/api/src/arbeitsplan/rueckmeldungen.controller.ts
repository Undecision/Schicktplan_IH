import { Body, Controller, Get, Param, Patch, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { RueckmeldungenService } from "./rueckmeldungen.service";
import { RueckmeldungQueryDto } from "./dto/planung.query.dto";
import { UpdateRueckmeldungDto } from "./dto/create-rueckmeldung.dto";

/** Werksweite Rückmeldungsübersicht (E21) – Planungssicht + Korrektur. */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan/rueckmeldungen")
export class RueckmeldungenController {
  constructor(private readonly service: RueckmeldungenService) {}

  @RequirePermissions("arbeitsplan:planung:read")
  @Get()
  uebersicht(@Query() query: RueckmeldungQueryDto) {
    return this.service.uebersicht(query);
  }

  @Audited("Rueckmeldung")
  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Patch(":id")
  aktualisiere(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateRueckmeldungDto,
  ) {
    return this.service.aktualisiere(user, id, dto);
  }
}
