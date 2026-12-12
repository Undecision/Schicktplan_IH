import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsISO8601, IsOptional, IsUUID, ValidateIf } from "class-validator";
import type { DuplizierenAufgabeRequest } from "@schichtbuch/shared";

export class DuplizierenAufgabeDto implements DuplizierenAufgabeRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsISO8601()
  faelligkeit?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsISO8601()
  plantermin?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID("4")
  hauptverantwortlicherId?: string | null;
}
