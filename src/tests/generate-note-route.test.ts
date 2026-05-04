import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  scopedConsultationWhere: vi.fn(),
  consultationFindFirst: vi.fn(),
  writeAuditLog: vi.fn(),
  generateStructuredClinicalNote: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/authorization", () => ({
  scopedConsultationWhere: mocks.scopedConsultationWhere
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    consultation: {
      findFirst: mocks.consultationFindFirst
    }
  }
}));

vi.mock("@/services/audit.service", () => ({
  writeAuditLog: mocks.writeAuditLog
}));

vi.mock("@/services/ai.service", () => ({
  generateStructuredClinicalNote: mocks.generateStructuredClinicalNote
}));

import { POST } from "@/app/api/generate-note/route";

const session = {
  user: {
    id: "doctor-1",
    organizationId: "org-1",
    role: "DOCTOR"
  }
};

function generateRequest(body: unknown) {
  return new Request("http://localhost/api/generate-note", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

function validPayload() {
  return {
    consultationId: "consultation-1",
    transcript: "Paciente relata dor.",
    specialty: "clinica_medica"
  };
}

describe("POST /api/generate-note", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.scopedConsultationWhere.mockImplementation((_session, where) => where);
    mocks.consultationFindFirst.mockResolvedValue({
      id: "consultation-1",
      consent: { accepted: true },
      patientConsent: null
    });
  });

  it("exige consultationId para qualquer geracao", async () => {
    const response = await POST(generateRequest({ transcript: "Paciente relata dor." }));
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(400);
    expect(body.message).toContain("consultationId");
    expect(mocks.generateStructuredClinicalNote).not.toHaveBeenCalled();
  });

  it("exige consentimento aceito antes de qualquer uso de IA", async () => {
    mocks.consultationFindFirst.mockResolvedValueOnce({
      id: "consultation-1",
      consent: { accepted: false },
      patientConsent: null
    });

    const response = await POST(generateRequest(validPayload()));
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(409);
    expect(body.message).toContain("Consentimento");
    expect(mocks.generateStructuredClinicalNote).not.toHaveBeenCalled();
  });

  it("desativa a geracao legada no piloto documental", async () => {
    const response = await POST(generateRequest(validPayload()));
    const body = (await response.json()) as { code: string; message: string };

    expect(response.status).toBe(410);
    expect(body.code).toBe("legacy_generation_disabled");
    expect(body.message).toContain("Geracao legada desativada");
    expect(mocks.generateStructuredClinicalNote).not.toHaveBeenCalled();
  });

  it("registra auditoria sanitizada quando bloqueia a geracao legada", async () => {
    await POST(generateRequest(validPayload()));

    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "NOTE_GENERATED",
        consultationId: "consultation-1",
        metadata: expect.objectContaining({
          status: "BLOCKED",
          errorCode: "LEGACY_GENERATION_DISABLED",
          legacyGenerationDisabled: true
        })
      })
    );

    const serializedAudit = JSON.stringify(mocks.writeAuditLog.mock.calls);

    expect(serializedAudit).not.toContain("Paciente relata dor");
    expect(serializedAudit).not.toContain("SOAP");
    expect(serializedAudit).not.toContain("transcript");
  });
});
