import type { Readable } from "node:stream";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from "class-validator";
import type { Response } from "express";
import type {
  AuthenticatedUser,
  CreateVorlageRequest,
  SpeichereRueckgabeRequest,
  SpeichereUebergabeRequest,
  WartungsrueckgabeDaten,
  WartungsuebergabeDaten,
} from "@schichtbuch/shared";
import {
  RequireAnyPermission,
  RequirePermissions,
} from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import type { UploadedFileLike } from "../anhaenge/anhaenge.service";
import { WartungsuebergabenService } from "./wartungsuebergaben.service";
import { VorlagenService } from "./vorlagen.service";

class UebergabeDatenDto implements WartungsuebergabeDaten {
  @IsISO8601()
  zeitpunkt!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  uebergebenVon!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  uebernommenVon!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  sicherheit!: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bemerkung!: string | null;
}

class RueckgabeDatenDto implements WartungsrueckgabeDaten {
  @IsISO8601()
  zeitpunkt!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  zurueckgegebenVon!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  uebernommenVon!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  durchgefuehrteArbeiten!: string | null;

  @IsBoolean()
  anlageFreigegeben!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bemerkung!: string | null;
}

class SpeichereUebergabeDto implements SpeichereUebergabeRequest {
  @ValidateNested()
  @Type(() => UebergabeDatenDto)
  uebergabe!: UebergabeDatenDto;
}

class SpeichereRueckgabeDto implements SpeichereRueckgabeRequest {
  @ValidateNested()
  @Type(() => RueckgabeDatenDto)
  rueckgabe!: RueckgabeDatenDto;
}

class CreateVorlageDto implements CreateVorlageRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @IsNotEmpty()
  html!: string;

  @IsOptional()
  @IsBoolean()
  istStandard?: boolean;
}

class VorschauDto {
  @IsString()
  @IsNotEmpty()
  html!: string;
}

const SIGNIERT_MAX_BYTES = 50 * 1024 * 1024;
const kopfName = (name: string) => name.replace(/["\r\n]/g, "_");

/** Wartungsübergabe: Protokoll, E-Mail-Entwurf, Rückgabe, Rückläufer (AP-WR-005…007). */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan")
export class WartungsuebergabenController {
  constructor(private readonly service: WartungsuebergabenService) {}

  @RequireAnyPermission(
    "arbeitsplan:planung:read",
    "arbeitsplan:aufgaben:read:eigene",
    "arbeitsplan:wartungsuebergabe",
  )
  @Get("wartung/ereignisse/:id/uebergaben")
  liste(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.fuerEreignis(id);
  }

  @Audited("Wartungsuebergabe")
  @RequirePermissions("arbeitsplan:wartungsuebergabe")
  @Post("wartung/ereignisse/:id/uebergaben")
  erstelle(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SpeichereUebergabeDto,
  ) {
    return this.service.erstelle(user, id, dto.uebergabe);
  }

  @Audited("Wartungsuebergabe")
  @RequirePermissions("arbeitsplan:wartungsuebergabe")
  @Patch("wartungsuebergaben/:id")
  aktualisiere(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SpeichereUebergabeDto,
  ) {
    return this.service.aktualisiere(user, id, dto.uebergabe);
  }

  @RequireAnyPermission(
    "arbeitsplan:planung:read",
    "arbeitsplan:aufgaben:read:eigene",
    "arbeitsplan:wartungsuebergabe",
  )
  @Get("wartungsuebergaben/:id/pdf")
  async pdf(
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { stream, dateiname } = await this.service.pdfDatei(id);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${kopfName(dateiname)}"`,
    });
    return new StreamableFile(stream as Readable);
  }

  @Audited("Wartungsuebergabe")
  @RequirePermissions("arbeitsplan:wartungsuebergabe")
  @Get("wartungsuebergaben/:id/mail-entwurf")
  async mailEntwurf(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { dateiname, inhalt } = await this.service.mailEntwurf(user, id);
    res.set({
      "Content-Type": "message/rfc822",
      "Content-Disposition": `attachment; filename="${kopfName(dateiname)}"`,
    });
    return new StreamableFile(inhalt);
  }

  @Audited("Wartungsuebergabe")
  @RequirePermissions("arbeitsplan:wartungsuebergabe")
  @Post("wartungsuebergaben/:id/rueckgabe")
  rueckgabe(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SpeichereRueckgabeDto) {
    return this.service.rueckgabe(id, dto.rueckgabe);
  }

  @Audited("Wartungsuebergabe")
  @RequirePermissions("arbeitsplan:wartungsuebergabe")
  @ApiConsumes("multipart/form-data")
  @Post("wartungsuebergaben/:id/signiert")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: SIGNIERT_MAX_BYTES } }))
  signiertHochladen(
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    if (!file) throw new BadRequestException("Keine Datei übermittelt (Feld 'file').");
    return this.service.signiertHochladen(id, file);
  }

  @RequireAnyPermission(
    "arbeitsplan:planung:read",
    "arbeitsplan:aufgaben:read:eigene",
    "arbeitsplan:wartungsuebergabe",
  )
  @Get("wartungsuebergaben/:id/signiert")
  async signiert(
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { stream, dateiname, mime } = await this.service.signiertDatei(id);
    res.set({
      "Content-Type": mime,
      "Content-Disposition": `inline; filename="${kopfName(dateiname)}"`,
    });
    return new StreamableFile(stream as Readable);
  }
}

/** Übergabe-Vorlagen (versioniert, AP-AD-004). */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan/vorlagen")
export class VorlagenController {
  constructor(
    private readonly vorlagen: VorlagenService,
    private readonly uebergaben: WartungsuebergabenService,
  ) {}

  @RequireAnyPermission("arbeitsplan:admin", "arbeitsplan:wartungsuebergabe")
  @Get()
  liste() {
    return this.vorlagen.liste();
  }

  @RequirePermissions("arbeitsplan:admin")
  @Get("system")
  system() {
    return { html: this.vorlagen.systemHtml() };
  }

  @RequirePermissions("arbeitsplan:admin")
  @Get(":id/html")
  async html(@Param("id", ParseUUIDPipe) id: string) {
    return { html: await this.vorlagen.html(id) };
  }

  @Audited("Vorlage")
  @RequirePermissions("arbeitsplan:admin")
  @Post()
  erstelle(@Body() dto: CreateVorlageDto) {
    return this.vorlagen.erstelle(dto);
  }

  @Audited("Vorlage")
  @RequirePermissions("arbeitsplan:admin")
  @Put(":id/standard")
  standard(@Param("id", ParseUUIDPipe) id: string) {
    return this.vorlagen.setzeStandard(id);
  }

  @RequirePermissions("arbeitsplan:admin")
  @Post("vorschau")
  async vorschau(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VorschauDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const pdf = await this.uebergaben.vorschau(dto.html, user);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="vorschau.pdf"',
    });
    return new StreamableFile(pdf);
  }
}
