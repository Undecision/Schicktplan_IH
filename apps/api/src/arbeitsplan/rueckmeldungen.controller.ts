import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { RueckmeldungenService } from "./rueckmeldungen.service";
import { RueckmeldungQueryDto } from "./dto/planung.query.dto";

/** Werksweite Rückmeldungsübersicht (E21) – Planungssicht. */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan/rueckmeldungen")
export class RueckmeldungenController {
  constructor(private readonly service: RueckmeldungenService) {}

  @RequirePermissions("arbeitsplan:planung:read")
  @Get()
  uebersicht(@Query() query: RueckmeldungQueryDto) {
    return this.service.uebersicht(query);
  }
}
