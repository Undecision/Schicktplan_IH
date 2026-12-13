import { EasyFlowAnreicherungService } from "../../src/arbeitsplan/easyflow-anreicherung.service";
import type { EasyFlowService } from "../../src/integration/easyflow.service";
import type { PrismaService } from "../../src/prisma/prisma.service";

/**
 * EasyFlow-Anreicherung mit nicht konfiguriertem EasyFlow (echte Klasse, aber
 * No-Op) für e2e-Tests: `istKonfiguriert()` → false, daher kein Netzzugriff.
 */
export function easyFlowAnreicherungStub(prisma: PrismaService): EasyFlowAnreicherungService {
  return new EasyFlowAnreicherungService(prisma, {
    istKonfiguriert: () => false,
  } as unknown as EasyFlowService);
}
