import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import { ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  Max,
  Min,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from "class-validator";
import type {
  CreateAnlageRequest,
  SetzeAnlagePlaetzeRequest,
  UpdateAnlageRequest,
} from "@schichtbuch/shared";
import {
  RequireAnyPermission,
  RequirePermissions,
} from "../auth/decorators/require-permissions.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { AnlagenService } from "./anlagen.service";

class CreateAnlageDto implements CreateAnlageRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  kennung!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  bezeichnung!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  produktionsbereich?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  wplBezeichnung?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true, message: "Ungültige E-Mail-Adresse im Verteiler (An)." })
  empfaengerAn?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true, message: "Ungültige E-Mail-Adresse im Verteiler (CC)." })
  empfaengerCc?: string[];
}

class UpdateAnlageDto implements UpdateAnlageRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  sortierung?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  bezeichnung?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  produktionsbereich?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  wplBezeichnung?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true, message: "Ungültige E-Mail-Adresse im Verteiler (An)." })
  empfaengerAn?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true, message: "Ungültige E-Mail-Adresse im Verteiler (CC)." })
  empfaengerCc?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aktiv?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  protokollVorlageId?: string | null;
}

class SetzePlaetzeDto implements SetzeAnlagePlaetzeRequest {
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("4", { each: true })
  technischerPlatzIds!: string[];
}

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/anlagen")
export class AnlagenController {
  constructor(private readonly service: AnlagenService) {}

  @RequireAnyPermission(
    "arbeitsplan:planung:read",
    "arbeitsplan:aufgaben:read:eigene",
    "arbeitsplan:admin",
  )
  @Get()
  liste() {
    return this.service.liste();
  }

  @Audited("Anlage")
  @RequirePermissions("arbeitsplan:admin")
  @Post()
  erstelle(@Body() dto: CreateAnlageDto) {
    return this.service.erstelle(dto);
  }

  @Audited("Anlage")
  @RequirePermissions("arbeitsplan:admin")
  @Patch(":id")
  aktualisiere(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateAnlageDto) {
    return this.service.aktualisiere(id, dto);
  }

  @Audited("Anlage")
  @RequirePermissions("arbeitsplan:admin")
  @Put(":id/plaetze")
  setzePlaetze(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SetzePlaetzeDto) {
    return this.service.setzePlaetze(id, dto.technischerPlatzIds);
  }
}
