import { Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { BenachrichtigungenService } from "./benachrichtigungen.service";

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/benachrichtigungen")
export class BenachrichtigungenController {
  constructor(private readonly service: BenachrichtigungenService) {}

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Get()
  liste(@CurrentUser() user: AuthenticatedUser, @Query("nurUngelesen") nurUngelesen?: string) {
    return this.service.listeFuer(user, nurUngelesen === "true");
  }

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Post(":id/gelesen")
  gelesen(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.service.markiereGelesen(user, id);
  }

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Post("alle-gelesen")
  alleGelesen(@CurrentUser() user: AuthenticatedUser) {
    return this.service.markiereAlleGelesen(user);
  }
}
