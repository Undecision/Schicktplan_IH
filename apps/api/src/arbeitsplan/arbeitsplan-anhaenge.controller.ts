import type { Readable } from "node:stream";
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { ANHANG_MAX_GROESSE_BYTES, type AuthenticatedUser } from "@schichtbuch/shared";
import { RequireAnyPermission } from "../auth/decorators/require-permissions.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Audited } from "../audit/decorators/audited.decorator";
import { ArbeitsplanAnhaengeService } from "./arbeitsplan-anhaenge.service";
import type { UploadedFileLike } from "../anhaenge/anhaenge.service";

/**
 * Dateianhänge an Aufgaben und Rückmeldungen (U14). Lesen/Hochladen ist für
 * Mitarbeiter (eigene Aufgaben) wie für die Planung erlaubt; Löschen prüft der
 * Service (Hochladender oder Planung).
 */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan")
export class ArbeitsplanAnhaengeController {
  constructor(private readonly service: ArbeitsplanAnhaengeService) {}

  // --- Aufgaben-Anhänge -----------------------------------------------------

  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @Get("aufgaben/:aufgabeId/anhaenge")
  listAufgabe(@Param("aufgabeId") aufgabeId: string) {
    return this.service.list({ aufgabeId });
  }

  @Audited("ArbeitsplanAnhang")
  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @ApiConsumes("multipart/form-data")
  @Post("aufgaben/:aufgabeId/anhaenge")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: ANHANG_MAX_GROESSE_BYTES } }))
  uploadAufgabe(
    @CurrentUser() user: AuthenticatedUser,
    @Param("aufgabeId") aufgabeId: string,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    return this.service.upload(user, { aufgabeId }, file);
  }

  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @Get("aufgaben/:aufgabeId/anhaenge/:anhangId")
  downloadAufgabe(
    @Param("aufgabeId") aufgabeId: string,
    @Param("anhangId") anhangId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.stream(res, { aufgabeId }, anhangId);
  }

  @Audited("ArbeitsplanAnhang")
  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @Delete("aufgaben/:aufgabeId/anhaenge/:anhangId")
  @HttpCode(204)
  removeAufgabe(
    @CurrentUser() user: AuthenticatedUser,
    @Param("aufgabeId") aufgabeId: string,
    @Param("anhangId") anhangId: string,
  ) {
    return this.service.remove(user, { aufgabeId }, anhangId);
  }

  // --- Rückmeldungs-Anhänge -------------------------------------------------

  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @Get("rueckmeldungen/:rueckmeldungId/anhaenge")
  listRueckmeldung(@Param("rueckmeldungId") rueckmeldungId: string) {
    return this.service.list({ rueckmeldungId });
  }

  @Audited("ArbeitsplanAnhang")
  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @ApiConsumes("multipart/form-data")
  @Post("rueckmeldungen/:rueckmeldungId/anhaenge")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: ANHANG_MAX_GROESSE_BYTES } }))
  uploadRueckmeldung(
    @CurrentUser() user: AuthenticatedUser,
    @Param("rueckmeldungId") rueckmeldungId: string,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    return this.service.upload(user, { rueckmeldungId }, file);
  }

  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @Get("rueckmeldungen/:rueckmeldungId/anhaenge/:anhangId")
  downloadRueckmeldung(
    @Param("rueckmeldungId") rueckmeldungId: string,
    @Param("anhangId") anhangId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.stream(res, { rueckmeldungId }, anhangId);
  }

  @Audited("ArbeitsplanAnhang")
  @RequireAnyPermission("arbeitsplan:aufgaben:read:eigene", "arbeitsplan:planung:read")
  @Delete("rueckmeldungen/:rueckmeldungId/anhaenge/:anhangId")
  @HttpCode(204)
  removeRueckmeldung(
    @CurrentUser() user: AuthenticatedUser,
    @Param("rueckmeldungId") rueckmeldungId: string,
    @Param("anhangId") anhangId: string,
  ) {
    return this.service.remove(user, { rueckmeldungId }, anhangId);
  }

  // Keine Permission-Metadaten – nur interner Helfer, von den Routen aufgerufen.
  private async stream(
    res: Response,
    ziel: { aufgabeId: string } | { rueckmeldungId: string },
    anhangId: string,
  ): Promise<StreamableFile> {
    const { anhang, stream } = await this.service.getDownload(ziel, anhangId);
    res.set({
      "Content-Type": anhang.mime,
      "Content-Length": String(anhang.groesse),
      "Content-Disposition": `inline; filename="${sanitizeFilename(anhang.dateiname)}"`,
    });
    return new StreamableFile(stream as Readable);
  }
}

/** Entfernt Zeichen, die den Content-Disposition-Header aufbrechen könnten. */
function sanitizeFilename(name: string): string {
  return name.replace(/["\r\n]/g, "_");
}
