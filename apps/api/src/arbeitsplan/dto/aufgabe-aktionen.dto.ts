import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsISO8601, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateIf } from "class-validator";

export class StornoAufgabeDto {
  @ApiProperty({ description: "Begründung der Stornierung (zwingend)." })
  @IsString()
  @IsNotEmpty()
  grund!: string;
}

export class WiedereroeffnenAufgabeDto {
  @ApiProperty({ description: "Begründung der Wiedereröffnung (zwingend, E17)." })
  @IsString()
  @IsNotEmpty()
  grund!: string;

  @ApiPropertyOptional({ description: "Neuer Plantermin (ISO-8601)." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  plantermin?: string | null;

  @ApiPropertyOptional({ description: "Neue Schicht." })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID("4")
  schichtId?: string | null;
}

export class FaelligkeitDto {
  @ApiProperty({ description: "Neue verbindliche Fälligkeit (ISO-8601)." })
  @IsISO8601()
  faelligkeit!: string;
}
