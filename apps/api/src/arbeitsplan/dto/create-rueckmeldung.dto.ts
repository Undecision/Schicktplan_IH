import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  AufgabeStatus,
  type CreateRueckmeldungRequest,
  type UpdateRueckmeldungRequest,
} from "@schichtbuch/shared";
import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from "class-validator";

export class CreateRueckmeldungDto implements CreateRueckmeldungRequest {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  text!: string;

  @ApiProperty({ enum: AufgabeStatus })
  @IsEnum(AufgabeStatus)
  statusEntscheidung!: AufgabeStatus;

  @ApiPropertyOptional({ description: "Pflicht bei GESCHOBEN (neuer Plantermin)." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  zieltermin?: string | null;

  @ApiPropertyOptional({ description: "Pflicht bei GESCHOBEN/AN_FOLGESCHICHT." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  zielschichtId?: string | null;

  @ApiPropertyOptional({ description: "Pflicht bei AN_FOLGESCHICHT." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  zielMitarbeiterId?: string | null;

  @ApiPropertyOptional({ description: "Pflicht bei NICHT_MOEGLICH." })
  @IsOptional()
  @IsString()
  grund?: string | null;
}

export class UpdateRueckmeldungDto implements UpdateRueckmeldungRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  text?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  grund?: string | null;
}
