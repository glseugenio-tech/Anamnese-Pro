import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  scopedConsultationWhere: vi.fn(),
  encryptText: vi.fn(),
  getOrCreatePrivacySettings: vi.fn(),
  consultationFindFirst: vi.fn(),
  audioFileCreate: vi.fn(),
  transcriptUpsert: vi.fn(),
  consultationUpdate: vi.fn(),
  assertFeatureAccess: vi.fn(),
  recordBillableUsage: vi.fn(),
  writeAuditLog: vi.fn(),
  transcribeClinicalAudio: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/authorization", () => ({
  scopedConsultationWhere: mocks.scopedConsultationWhere
}));

vi.mock("@/lib/encryption", () => ({
  encryptText: mocks.encryptText
}));

vi.mock("@/lib/privacy", () => ({
  getOrCreatePrivacySettings: mocks.getOrCreatePrivacySettings
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    consultation: {
      findFirst: mocks.consultationFindFirst,
      update: mocks.consultationUpdate
    },
    audioFile: {
      create: mocks.audioFileCreate
    },
    transcript: {
      upsert: mocks.transcriptUpsert
    }
  }
}));

vi.mock("@/services/billing.service", () => {
  class BillingAccessError extends Error {
    statusCode = 402;
    payload = {};
  }

  return {
    BillingAccessError,
    assertFeatureAccess: mocks.assertFeatureAccess,
    recordBillableUsage: mocks.recordBillableUsage
  };
});

vi.mock("@/services/audit.service", () => ({
  writeAuditLog: mocks.writeAuditLog
}));

vi.mock("@/services/transcription.service", () => ({
  MAX_AUDIO_BYTES: 25 * 1024 * 1024,
  transcribeClinicalAudio: mocks.transcribeClinicalAudio
}));

import { POST } from "@/app/api/transcribe/route";

const session = {
  user: {
    id: "doctor-1",
    organizationId: "org-1",
    role: "DOCTOR"
  }
};

function transcriptionRequest() {
  const formData = new FormData();
  formData.set("consultationId", "consultation-1");
  formData.set("durationSeconds", "32");
  formData.set("source", "RECORDING");
  formData.set(
    "audio",
    new File([new Uint8Array([1, 2, 3])], "consulta.webm", { type: "audio/webm" })
  );

  return new Request("http://localhost/api/transcribe", {
    method: "POST",
    body: formData
  });
}

describe("POST /api/transcribe", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.scopedConsultationWhere.mockImplementation((_session, where) => where);
    mocks.encryptText.mockImplementation((value) => (value ? `enc:${value}` : ""));
    mocks.getOrCreatePrivacySettings.mockResolvedValue({
      audioRetentionDays: 0,
      deleteAudioAfterTranscription: true
    });
    mocks.transcribeClinicalAudio.mockResolvedValue({
      text: "Paciente relata dor.",
      language: "pt-BR",
      model: "mock-transcribe"
    });
  });

  it("bloqueia transcricao sem consentimento aceito", async () => {
    mocks.consultationFindFirst.mockResolvedValue({
      id: "consultation-1",
      transcript: "",
      audioRetentionUntil: null,
      consent: { id: "consent-1", accepted: false },
      patientConsent: null
    });

    const response = await POST(transcriptionRequest());

    expect(response.status).toBe(409);
    expect(mocks.transcribeClinicalAudio).not.toHaveBeenCalled();
  });

  it("transcreve audio e salva metadados sem reter arquivo permanente", async () => {
    mocks.consultationFindFirst.mockResolvedValue({
      id: "consultation-1",
      transcript: "",
      audioRetentionUntil: null,
      consent: { id: "consent-1", accepted: true },
      patientConsent: null
    });

    const response = await POST(transcriptionRequest());
    const body = (await response.json()) as { text: string; language: string; model: string };

    expect(response.status).toBe(200);
    expect(body.text).toBe("Paciente relata dor.");
    expect(body.language).toBe("pt-BR");
    expect(mocks.audioFileCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stored: false,
          durationSeconds: 32
        })
      })
    );
    expect(mocks.consultationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "TRANSCRIBED", audioStored: false })
      })
    );
  });
});
