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
import { SapImportService } from "./sap-import.service";
import type { UploadedFileLike } from "../anhaenge/anhaenge.service";

const MAX_IMPORT_BYTES = 20 * 1024 * 1024; // 20 MB

@ApiTags("arbeitsplan")
@Controller("arbeitsplan/import")
export class SapImportController {
  constructor(private readonly service: SapImportService) {}

  @Audited("ImportProtokoll")
  @RequirePermissions("arbeitsplan:import:sap")
  @ApiConsumes("multipart/form-data")
  @Post("sap")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_IMPORT_BYTES } }))
  importSap(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    if (!file) {
      throw new BadRequestException("Keine Datei übermittelt (Feld 'file').");
    }
    const inhalt = dekodiere(file.buffer);
    return this.service.importiere(user, inhalt, file.originalname ?? null);
  }

  @RequirePermissions("arbeitsplan:planung:read")
  @Get("protokolle")
  protokolle(@Query("limit") limit?: string) {
    return this.service.protokolle(limit ? Number(limit) : undefined);
  }
}

/**
 * Dekodiert den Datei-Inhalt. Bevorzugt UTF-8; enthält das Ergebnis das
 * Ersatzzeichen (ungültiges UTF-8, typisch bei SAP-CP1252-Exporten), wird auf
 * latin1 zurückgefallen, damit Umlaute erhalten bleiben.
 */
function dekodiere(buffer: Buffer): string {
  const utf8 = buffer.toString("utf8");
  return utf8.includes("�") ? buffer.toString("latin1") : utf8;
}
