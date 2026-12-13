import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "@schichtbuch/shared";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import type { UploadedFileLike } from "../anhaenge/anhaenge.service";
import { WplImportService } from "./wpl-import.service";

const MAX_WPL_BYTES = 30 * 1024 * 1024; // 30 MB (Original-WPL ≈ 10 MB)
const ERLAUBT = /\.(xlsx|xlsm)$/i;

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/wochenplan")
export class WochenplanController {
  constructor(private readonly importService: WplImportService) {}

  @Audited("ImportProtokoll")
  @RequirePermissions("arbeitsplan:import:wpl")
  @ApiConsumes("multipart/form-data")
  @Post("import")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_WPL_BYTES } }))
  importiere(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    if (!file) throw new BadRequestException("Keine Datei übermittelt (Feld 'file').");
    if (file.originalname && !ERLAUBT.test(file.originalname)) {
      throw new BadRequestException("Bitte die Wochenplan-Excel-Datei (.xlsx/.xlsm) hochladen.");
    }
    return this.importService.importiere(user, file.buffer, file.originalname ?? null);
  }

  @RequirePermissions("arbeitsplan:planung:read")
  @Get("versionen")
  versionen(@Query("limit") limit?: string) {
    return this.importService.versionen(limit ? Number(limit) : undefined);
  }
}
