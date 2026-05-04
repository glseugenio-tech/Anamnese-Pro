import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  requirePilotOnboardingForApi: vi.fn(),
  consultationExistsForExportAttempt: vi.fn(),
  registerStructuredClinicalExport: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/pilot", () => ({
  requirePilotOnboardingForApi: mocks.requirePilotOnboardingForApi
}));

vi.mock("@/services/structured-clinical-export.service", () => ({
  consultationExistsForExportAttempt: mocks.consultationExistsForExportAttempt,
  registerStructuredClinicalExport: mocks.registerStructuredClinicalExport
}));

import { POST } from "@/app/api/consultations/[id]/export/route";

const session = {
  user: {
    id: "doctor-1",
    organizationId: "org-1",
    role: "DOCTOR"
  }
};

const routeContext = { params: Promise.resolve({ id: "consultation-1" }) };

function exportRequest(format: string) {
  return new Request("http://localhost/api/consultations/consultation-1/export", {
    method: "POST",
    body: JSON.stringify({ format }),
    headers: { "Content-Type": "application/json" }
  });
}

describe("POST /api/consultations/:id/export legado", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.requirePilotOnboardingForApi.mockResolvedValue(null);
    mocks.consultationExistsForExportAttempt.mockResolvedValue(true);
  });

  it("bloqueia usuario nao autenticado", async () => {
    mocks.getCurrentDoctorSession.mockResolvedValueOnce(null);

    const response = await POST(exportRequest("txt"), routeContext);

    expect(response.status).toBe(401);
    expect(mocks.registerStructuredClinicalExport).not.toHaveBeenCalled();
  });

  it("nao exporta conteudo e registra falha auditavel quando autenticado", async () => {
    const response = await POST(exportRequest("txt"), routeContext);
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(410);
    expect(body.message).toContain("Exportação legada desativada");
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        consultationId: "consultation-1",
        structuredDataId: null,
        exportType: "TXT",
        status: "FAILED",
        isDraft: true,
        errorCode: "LEGACY_EXPORT_DISABLED"
      })
    );
  });

  it("nao registra conteudo quando a consulta nao pertence ao usuario", async () => {
    mocks.consultationExistsForExportAttempt.mockResolvedValueOnce(false);

    const response = await POST(exportRequest("pdf"), routeContext);

    expect(response.status).toBe(404);
    expect(mocks.registerStructuredClinicalExport).not.toHaveBeenCalled();
  });
});
