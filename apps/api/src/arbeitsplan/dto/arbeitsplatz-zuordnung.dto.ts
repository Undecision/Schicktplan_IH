import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateIf } from "class-validator";
import type { UpdateArbeitsplatzZuordnungRequest } from "@schichtbuch/shared";

export class CreateArbeitsplatzZuordnungDto {
  @ApiProperty({ example: "TS-EL" })
  @IsString()
  @IsNotEmpty()
  arbeitsplatz!: string;
}

export class UpdateArbeitsplatzZuordnungDto implements UpdateArbeitsplatzZuordnungRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID("4")
  fachbereichId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID("4")
  gewerkId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aktiv?: boolean;
}
