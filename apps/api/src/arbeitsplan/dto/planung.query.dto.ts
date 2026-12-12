import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from "class-validator";
import {
  AufgabeStatus,
  type IhAuftragFilter,
  type RueckmeldungFilter,
  type ZeitbuchungExportFilter,
} from "@schichtbuch/shared";
import { IsEnum } from "class-validator";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const toBool = ({ value }: { value: unknown }) =>
  value === "true" ? true : value === "false" ? false : value;

export class IhAuftragQueryDto implements IhAuftragFilter {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  offen?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  sapAbgeschlossen?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  nurKonflikt?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  fachbereichId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class RueckmeldungQueryDto implements RueckmeldungFilter {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: AufgabeStatus })
  @IsOptional()
  @IsEnum(AufgabeStatus)
  statusEntscheidung?: AufgabeStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  autorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  ihAuftragId?: string;

  @ApiPropertyOptional({ example: "2026-07-01" })
  @IsOptional()
  @Matches(DATE, { message: "von muss YYYY-MM-DD sein" })
  von?: string;

  @ApiPropertyOptional({ example: "2026-07-31" })
  @IsOptional()
  @Matches(DATE, { message: "bis muss YYYY-MM-DD sein" })
  bis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class ZeitbuchungExportQueryDto implements ZeitbuchungExportFilter {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  ihAuftragId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  ausfuehrenderId?: string;

  @ApiPropertyOptional({ example: "2026-07-01" })
  @IsOptional()
  @Matches(DATE, { message: "von muss YYYY-MM-DD sein" })
  von?: string;

  @ApiPropertyOptional({ example: "2026-07-31" })
  @IsOptional()
  @Matches(DATE, { message: "bis muss YYYY-MM-DD sein" })
  bis?: string;
}

export class ExportQueryDto {
  @ApiPropertyOptional({ enum: ["planung", "rueckmeldungen", "zeitbuchungen"] })
  @IsIn(["planung", "rueckmeldungen", "zeitbuchungen"])
  typ!: "planung" | "rueckmeldungen" | "zeitbuchungen";

  @ApiPropertyOptional({ enum: ["xlsx", "pdf"] })
  @IsIn(["xlsx", "pdf"])
  format!: "xlsx" | "pdf";

  // Gemeinsame optionale Filter (je nach typ ausgewertet).
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  ihAuftragId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  fachbereichId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  autorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID("4")
  ausfuehrenderId?: string;

  @ApiPropertyOptional({ enum: AufgabeStatus })
  @IsOptional()
  @IsEnum(AufgabeStatus)
  statusEntscheidung?: AufgabeStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ example: "2026-07-01" })
  @IsOptional()
  @Matches(DATE, { message: "von muss YYYY-MM-DD sein" })
  von?: string;

  @ApiPropertyOptional({ example: "2026-07-31" })
  @IsOptional()
  @Matches(DATE, { message: "bis muss YYYY-MM-DD sein" })
  bis?: string;
}
