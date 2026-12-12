import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  type CreateZeitbuchungRequest,
  type KorrekturZeitbuchungRequest,
} from "@schichtbuch/shared";
import { IsISO8601, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateIf } from "class-validator";

export class CreateZeitbuchungDto implements CreateZeitbuchungRequest {
  @ApiProperty()
  @IsUUID("4")
  aufgabeId!: string;

  @ApiProperty({ description: "Tatsächlicher Beginn (ISO-8601)." })
  @IsISO8601()
  beginn!: string;

  @ApiProperty({ description: "Tatsächliches Ende (ISO-8601)." })
  @IsISO8601()
  ende!: string;

  @ApiPropertyOptional({ description: "Optionaler Bezug auf eine Rückmeldung." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  rueckmeldungId?: string | null;
}

export class KorrekturZeitbuchungDto implements KorrekturZeitbuchungRequest {
  @ApiProperty({ description: "Korrigierter Beginn (ISO-8601)." })
  @IsISO8601()
  beginn!: string;

  @ApiProperty({ description: "Korrigiertes Ende (ISO-8601)." })
  @IsISO8601()
  ende!: string;

  @ApiProperty({ description: "Begründung der Korrektur (zwingend, E15)." })
  @IsString()
  @IsNotEmpty()
  grund!: string;
}
