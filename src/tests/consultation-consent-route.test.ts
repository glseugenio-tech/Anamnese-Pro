import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  encryptText: vi.fn(),
  encryptStringArray: vi.fn(),
  buildRetentionDates: vi.fn(),
  getConsentText: vi.fn(),
  getOrCreatePrivacySettings: vi.fn(),
  patientCreate: vi.fn(),
  consultationCreate: vi.fn(),
  writeAuditLog: vi.fn(),
  assertCanCreateConsultation: vi.fn(),
  assertFeatureAccess: vi.fn(),
  recordBillableUsage: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/encryption", () => ({
  encryptText: mocks.encryptText,
  encryptStringArray: mocks.encryptStringArray
}));

vi.mock("@/lib/privacy", () => ({
  CONSENT_TERMS_VERSION: "consent-v1",
  buildRetentionDates: mocks.buildRetentionDates,
  getConsentText: mocks.getConsentText,
  getOrCreatePrivacySettings: mocks.getOrCreatePrivacySettings
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    patient: {
      create: mocks.patientCreate
    },
    consultation: {
      create: mocks.consultationCreate
    }
  }
}));

vi.mock("@/services/audit.service", () => ({
  writeAuditLog: mocks.writeAuditLog
}));

vi.mock("@/services/billing.service", () => {
  class BillingAccessError extends Error {
    statusCode = 402;
    payload = {};
  }

  return {
    BillingAccessError,
    assertCanCreateConsultation: mocks.assertCanCreateConsultation,
    assertFeatureAccess: mocks.assertFeatureAccess,
    recordBillableUsage: mocks.recordBillableUsage
  };
});

import { POST } from "@/app/api/consultations/consent/route";

const session = {
  user: {
    id: "doctor-1",
    organizationId: "org-1",
    role: "DOCTOR"
  }
};

function consentRequest(body: unknown) {
  return new Request("http://localhost/api/consultations/consent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "user-agent": "vitest",
      "x-forwarded-for": "127.0.0.1"
    },
    body: JSON.stringify(body)
  });
}

describe("POST /api/consultations/consent", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.encryptText.mockImplementation((value) => (value ? `enc:${value}` : null));
    mocks.encryptStringArray.mockImplementation((values) => JSON.stringify(values));
    mocks.getOrCreatePrivacySettings.mockResolvedValue({
      audioRetentionDays: 0,
      transcriptRetentionDays: 90,
      deleteAudioAfterTranscription: true
    });
    mocks.buildRetentionDates.mockReturnValue({
      transcriptRetentionUntil: new Date("2026-07-01T00:00:00.000Z"),
      audioRetentionUntil: null
    });
    mocks.getConsentText.mockReturnValue("Termo de consentimento");
    mocks.patientCreate.mockResolvedValue({ id: "patient-1" });
    mocks.consultationCreate.mockResolvedValue({ id: "consultation-1" });
  });

  it("recusa payload invalido", async () => {
    const response = await POST(consentRequest({ patientName: "Paciente sem aceite" }));
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(400);
    expect(body.message).toContain("Dados de consentimento invalidos");
  });

  it("cria paciente, consulta e consentimento aceito", async () => {
    const response = await POST(
      consentRequest({
        patientName: "Maria",
        patientAge: "42",
        patientSex: "FEMALE",
        chiefComplaint: "dor",
        specialty: "clinica_medica",
        accepted: true
      })
    );
    const body = (await response.json()) as { consultation: { id: string } };

    expect(response.status).toBe(200);
    expect(body.consultation.id).toBe("consultation-1");
    expect(mocks.consultationCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          consent: expect.objectContaining({
            create: expect.objectContaining({ accepted: true })
          })
        })
      })
    );
    expect(mocks.recordBillableUsage).toHaveBeenCalledWith(
      expect.objectContaining({ feature: "consultation", consultationId: "consultation-1" })
    );
  });

  it("registra recusa sem criar consulta nem consumo", async () => {
    const response = await POST(
      consentRequest({
        patientName: "Maria",
        patientAge: "42",
        chiefComplaint: "dor",
        accepted: false
      })
    );
    const body = (await response.json()) as { consentDeclined: boolean; consultation: null };

    expect(response.status).toBe(200);
    expect(body.consentDeclined).toBe(true);
    expect(body.consultation).toBeNull();
    expect(mocks.patientCreate).not.toHaveBeenCalled();
    expect(mocks.consultationCreate).not.toHaveBeenCalled();
    expect(mocks.recordBillableUsage).not.toHaveBeenCalled();
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CONSENT_DECLINED" })
    );
  });
});
