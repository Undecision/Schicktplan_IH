import { Controller, Get, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from "class-validator";
import type { WartungsereignisFilter, WartungsereignisTypCode } from "@schichtbuch/shared";
import { RequireAnyPermission } from "../auth/decorators/require-permissions.decorator";
import { WartungService } from "./wartung.service";

const TYPEN: WartungsereignisTypCode[] = ["WARTUNG", "REPARATUR", "STILLSTAND"];

class WartungsereignisQueryDto implements WartungsereignisFilter {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  ab?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  bis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  anlageId?: string;

  @ApiPropertyOptional({ enum: TYPEN, isArray: true })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? value : Array.isArray(value) ? value : [value]))
  @IsArray()
  @IsIn(TYPEN, { each: true })
  typen?: WartungsereignisTypCode[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value))
  @IsBoolean()
  mitEntfallenen?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

class MatrixQueryDto {
  @ApiPropertyOptional({ example: "2026-12-15", description: "Beliebiger Tag der gewünschten KW" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  datum?: string;
}

/** Lesezugriff für Planer und Instandhalter (Wochenplan + Wartungen). */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan")
export class WartungController {
  constructor(private readonly service: WartungService) {}

  @RequireAnyPermission("arbeitsplan:planung:read", "arbeitsplan:aufgaben:read:eigene")
  @Get("wochenplan/matrix")
  matrix(@Query() q: MatrixQueryDto) {
    return this.service.matrix(q.datum);
  }

  @RequireAnyPermission("arbeitsplan:planung:read", "arbeitsplan:aufgaben:read:eigene")
  @Get("wartung/ereignisse")
  ereignisse(@Query() q: WartungsereignisQueryDto) {
    return this.service.ereignisse(q);
  }

  @RequireAnyPermission("arbeitsplan:planung:read", "arbeitsplan:aufgaben:read:eigene")
  @Get("wartung/ereignisse/:id")
  ereignis(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.ereignis(id);
  }
}
