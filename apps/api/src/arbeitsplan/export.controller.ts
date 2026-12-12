import { Controller, Get, Query, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { PdfService } from "../pdf/pdf.service";
import { IhAuftraegeService } from "./ih-auftraege.service";
import { RueckmeldungenService } from "./rueckmeldungen.service";
import { ZeitbuchungenService } from "./zeitbuchungen.service";
import { ArbeitsplanExportService } from "./arbeitsplan-export.service";
import { ExportQueryDto } from "./dto/planung.query.dto";

/** Exporte (D08) für Planung, Rückmeldungen und Zeitbuchungen als XLSX/PDF. */
@ApiTags("arbeitsplan")
@Controller("arbeitsplan/export")
export class ExportController {
  constructor(
    private readonly ihAuftraege: IhAuftraegeService,
    private readonly rueckmeldungen: RueckmeldungenService,
    private readonly zeitbuchungen: ZeitbuchungenService,
    private readonly exportService: ArbeitsplanExportService,
    private readonly pdf: PdfService,
  ) {}

  @RequirePermissions("arbeitsplan:export")
  @Get()
  async export(@Query() query: ExportQueryDto, @Res() res: Response): Promise<void> {
    const tabelle = await this.baueTabelle(query);
    const basis = `arbeitsplan_${query.typ}_${new Date().toISOString().slice(0, 10)}`;

    if (query.format === "xlsx") {
      const xlsx = await this.exportService.toXlsx(tabelle);
      res.set({
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${basis}.xlsx"`,
        "Content-Length": String(xlsx.length),
      });
      res.end(xlsx);
      return;
    }

    const pdf = await this.pdf.renderPdf(this.exportService.toHtml(tabelle));
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${basis}.pdf"`,
      "Content-Length": String(pdf.length),
    });
    res.end(pdf);
  }

  private async baueTabelle(query: ExportQueryDto) {
    if (query.typ === "planung") {
      const { items } = await this.ihAuftraege.list({
        q: query.q,
        fachbereichId: query.fachbereichId,
        page: 1,
        pageSize: 100,
      });
      return this.exportService.planungTabelle(items);
    }
    if (query.typ === "rueckmeldungen") {
      const { items } = await this.rueckmeldungen.uebersicht({
        q: query.q,
        statusEntscheidung: query.statusEntscheidung,
        autorId: query.autorId,
        ihAuftragId: query.ihAuftragId,
        von: query.von,
        bis: query.bis,
        page: 1,
        pageSize: 100,
      });
      return this.exportService.rueckmeldungenTabelle(items);
    }
    const items = await this.zeitbuchungen.exportListe({
      ihAuftragId: query.ihAuftragId,
      ausfuehrenderId: query.ausfuehrenderId,
      von: query.von,
      bis: query.bis,
    });
    return this.exportService.zeitbuchungenTabelle(items);
  }
}
