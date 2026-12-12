import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Prioritaet, type CreateAufgabeRequest } from "@schichtbuch/shared";
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from "class-validator";

export class CreateAufgabeDto implements CreateAufgabeRequest {
  @ApiProperty()
  @IsUUID("4")
  ihAuftragId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kurztext!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  beschreibung!: string;

  @ApiProperty({ enum: Prioritaet })
  @IsEnum(Prioritaet)
  prioritaet!: Prioritaet;

  @ApiProperty()
  @IsUUID("4")
  hauptverantwortlicherId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID("4", { each: true })
  beteiligteIds?: string[];

  @ApiProperty()
  @IsUUID("4")
  fachbereichId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  schichtId?: string | null;

  @ApiPropertyOptional({ description: "Geplanter Bearbeitungstermin (ISO-8601)." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  plantermin?: string | null;

  @ApiProperty({ description: "Verbindliche Fälligkeit (ISO-8601)." })
  @IsISO8601()
  faelligkeit!: string;
}
