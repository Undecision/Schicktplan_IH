import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { ZeitbuchungenService } from "./zeitbuchungen.service";
import { CreateZeitbuchungDto, KorrekturZeitbuchungDto } from "./dto/zeitbuchung.dto";

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/zeitbuchungen")
export class ZeitbuchungenController {
  constructor(private readonly service: ZeitbuchungenService) {}

  @Audited("Zeitbuchung")
  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateZeitbuchungDto) {
    return this.service.create(user, dto);
  }

  @Audited("Zeitbuchung")
  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Post(":id/korrektur")
  korrigieren(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: KorrekturZeitbuchungDto,
  ) {
    return this.service.korrigieren(user, id, dto);
  }

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Get("tag")
  tag(@CurrentUser() user: AuthenticatedUser, @Query("datum") datum: string) {
    return this.service.tagesuebersicht(user, datum);
  }

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Get("summe")
  summe(@Query("aufgabeId") aufgabeId?: string, @Query("ihAuftragId") ihAuftragId?: string) {
    if (ihAuftragId)
      return this.service.summeFuerAuftrag(ihAuftragId).then((m) => ({ minuten: m }));
    return this.service.summeFuerAufgabe(aufgabeId ?? "").then((m) => ({ minuten: m }));
  }
}
