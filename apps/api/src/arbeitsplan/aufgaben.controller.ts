import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { AufgabenService } from "./aufgaben.service";
import { RueckmeldungenService } from "./rueckmeldungen.service";
import { CreateAufgabeDto } from "./dto/create-aufgabe.dto";
import { CreateRueckmeldungDto } from "./dto/create-rueckmeldung.dto";
import { DuplizierenAufgabeDto } from "./dto/duplizieren.dto";
import {
  FaelligkeitDto,
  StornoAufgabeDto,
  WiedereroeffnenAufgabeDto,
} from "./dto/aufgabe-aktionen.dto";

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/aufgaben")
export class AufgabenController {
  constructor(
    private readonly service: AufgabenService,
    private readonly rueckmeldungen: RueckmeldungenService,
  ) {}

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Get("meine")
  meine(@CurrentUser() user: AuthenticatedUser) {
    return this.service.findMeine(user);
  }

  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.service.findOne(id);
  }

  @Audited("Aufgabe")
  @RequirePermissions("arbeitsplan:aufgaben:manage")
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAufgabeDto) {
    return this.service.create(user, dto);
  }

  @Audited("Aufgabe")
  @RequirePermissions("arbeitsplan:aufgaben:manage")
  @Post(":id/duplizieren")
  duplizieren(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: DuplizierenAufgabeDto,
  ) {
    return this.service.duplizieren(user, id, dto);
  }

  @Audited("Rueckmeldung")
  @RequirePermissions("arbeitsplan:aufgaben:read:eigene")
  @Post(":id/rueckmeldungen")
  rueckmelden(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: CreateRueckmeldungDto,
  ) {
    return this.rueckmeldungen.create(user, id, dto);
  }

  @Audited("Aufgabe")
  @RequirePermissions("arbeitsplan:storno")
  @Post(":id/storno")
  storno(@Param("id") id: string, @Body() dto: StornoAufgabeDto) {
    return this.service.storno(id, dto.grund);
  }

  @Audited("Aufgabe")
  @RequirePermissions("arbeitsplan:aufgaben:wiedereroeffnen")
  @Post(":id/wiedereroeffnen")
  wiedereroeffnen(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: WiedereroeffnenAufgabeDto,
  ) {
    return this.service.wiedereroeffnen(user, id, dto);
  }

  @Audited("Aufgabe")
  @RequirePermissions("arbeitsplan:aufgaben:faelligkeit")
  @Post(":id/faelligkeit")
  faelligkeit(@Param("id") id: string, @Body() dto: FaelligkeitDto) {
    return this.service.aktualisiereFaelligkeit(id, dto.faelligkeit);
  }
}
