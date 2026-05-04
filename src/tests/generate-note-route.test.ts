import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  generateStructuredClinicalNote: vi.fn(),
  writeAuditLog: vi.fn(),
  recordBillableUsage: vi.fn(),
  assertFeatureAccess: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/authorization", () => ({
  scopedConsultationWhere: vi.fn((_session, where) => where)
}));

vi.mock("@/lib/encryption", () => ({
  encryptText: vi.fn((value) => (value ? `enc:${value}` : "")),
  encryptStringArray: vi.fn((values) => JSON.stringify(values))
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    consultation: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    transcript: {
      upsert: vi.fn()
    },
    clinicalNote: {
      upsert: vi.fn()
    },
    clinicalPipelineRun: {
      upsert: vi.fn()
    }
  }
}));

vi.mock("@/services/audit.service", () => ({
  writeAuditLog: mocks.writeAuditLog
}));

vi.mock("@/services/ai.service", () => ({
  generateStructuredClinicalNote: mocks.generateStructuredClinicalNote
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

import { POST } from "@/app/api/generate-note/route";
import { friendlyErrors } from "@/lib/api-errors";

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

const generatedResult = {
  note: {
    subjective: "S",
    objective: "O",
    assessment: "A sem diagnostico definitivo",
    plan: "P rascunho para revisao",
    uncertainties: ["revisar"],
    missingInformation: ["nao informado"],
    suggestedQuestions: ["Pergunta sugerida"],
    missingDataChecklist: ["Checklist"],
    aiNotice: "Aviso"
  },
  model: "mock-model",
  promptVersion: "mock-prompt",
  pipeline: {
    raw_transcription: {
      transcript_raw: "Paciente relata dor.",
      language: "pt-BR",
      duration_seconds: 10,
      speaker_segments: [],
      transcription_confidence: null
    },
    cleaning: { transcript_clean: "Paciente relata dor." },
    entities: {},
    organization: {},
    soap: {},
    gaps: { lacunas: [] },
    complementary_questions: { alta: [], "m\u00e9dia": [], baixa: [] }
  }
};

describe("POST /api/generate-note", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.generateStructuredClinicalNote.mockResolvedValue(generatedResult);
  });

  it("recusa payload invalido", async () => {
    const response = await POST(generateRequest({ transcript: "" }));
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(400);
    expect(body.message).toContain("Transcricao");
  });

  it("retorna nota SOAP com resposta valida da IA mockada", async () => {
    const response = await POST(
      generateRequest({
        transcript: "Paciente relata dor.",
        specialty: "clinica_medica"
      })
    );
    const body = (await response.json()) as { note: { assessment: string } };

    expect(response.status).toBe(200);
    expect(body.note.assessment).toContain("sem diagnostico definitivo");
    expect(mocks.recordBillableUsage).toHaveBeenCalledWith(
      expect.objectContaining({ feature: "clinical_note" })
    );
  });

  it("retorna fallback amigavel quando a IA falha", async () => {
    mocks.generateStructuredClinicalNote.mockRejectedValueOnce(new Error("provider timeout"));

    const response = await POST(
      generateRequest({
        transcript: "Paciente relata dor.",
        specialty: "clinica_medica"
      })
    );
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(500);
    expect(body.message).toBe(friendlyErrors.aiNote);
  });
});
