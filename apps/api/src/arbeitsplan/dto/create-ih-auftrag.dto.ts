import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  EASYFLOW_TAG_HINT,
  EASYFLOW_TAG_REGEX,
  SAP_AUFTRAG_HINT,
  SAP_AUFTRAG_REGEX,
  type CreateIhAuftragRequest,
} from "@schichtbuch/shared";
import { IsNotEmpty, IsOptional, IsString, IsUUID, Matches, ValidateIf } from "class-validator";

export class CreateIhAuftragDto implements CreateIhAuftragRequest {
  @ApiProperty({ description: SAP_AUFTRAG_HINT })
  @Matches(SAP_AUFTRAG_REGEX, { message: SAP_AUFTRAG_HINT })
  sapAuftragsnummer!: string;

  @ApiPropertyOptional({ description: EASYFLOW_TAG_HINT })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== "")
  @Matches(EASYFLOW_TAG_REGEX, { message: EASYFLOW_TAG_HINT })
  easyFlowTag?: string | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kurztext!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sapStatus?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  technischerPlatzId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  fachbereichId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  produktionsbereich?: string | null;
}
