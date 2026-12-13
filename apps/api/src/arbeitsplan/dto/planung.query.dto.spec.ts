import { BadRequestException, ValidationPipe, type ArgumentMetadata } from "@nestjs/common";
import { IhAuftragQueryDto } from "./planung.query.dto";

/**
 * Express 5 liefert wiederholte Query-Schlüssel (`ids=a&ids=b`) als Array und
 * einen einzelnen als String; die Klammer-Form `ids[]=a` kommt als Feld „ids[]"
 * an. Der Web-Client sendet deshalb wiederholte Schlüssel (paramsSerializer
 * indexes: null). Dieser Test sichert die Server-Seite dieses Vertrags ab.
 */
describe("IhAuftragQueryDto – Array-Parameter", () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const meta: ArgumentMetadata = { type: "query", metatype: IhAuftragQueryDto };
  const A = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";
  const B = "7a1c2d3e-5f60-4a7b-9c8d-0e1f2a3b4c5d";

  it("macht aus einem einzelnen Wert ein Array", async () => {
    const dto = (await pipe.transform(
      { fachbereichIds: A, ohneGewerk: "true" },
      meta,
    )) as IhAuftragQueryDto;
    expect(dto.fachbereichIds).toEqual([A]);
    expect(dto.ohneGewerk).toBe(true);
  });

  it("übernimmt wiederholte Schlüssel als Array", async () => {
    const dto = (await pipe.transform({ gewerkIds: [A, B] }, meta)) as IhAuftragQueryDto;
    expect(dto.gewerkIds).toEqual([A, B]);
  });

  it("lehnt die Klammer-Form ab (deshalb sendet der Client ohne Klammern)", async () => {
    await expect(pipe.transform({ "gewerkIds[]": [A] }, meta)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
