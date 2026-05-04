import { beforeEach, describe, expect, it, vi } from "vitest";
import { AI_REVIEW_NOTICE } from "@/lib/constants";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  scopedConsultationWhere: vi.fn(),
  decryptConsultation: vi.fn(),
  encryptedConsultationData: vi.fn(),
  encryptText: vi.fn(),
  encryptStringArray: vi.fn(),
  buildRetentionDates: vi.fn(),
  getOrCreatePrivacySettings: vi.fn(),
  consultationFindFirst: vi.fn(),
  consultationUpdate: vi.fn(),
  consultationDelete: vi.fn(),
  patientUpdate: vi.fn(),
  transcriptUpsert: vi.fn(),
  clinicalNoteUpsert: vi.fn(),
  writeAuditLog: vi.fn(),
  assertFeatureAccess: vi.fn(),
  loadConsultationExportContext: vi.fn(),
  jsonResponsePayload: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/authorization", () => ({
  scopedConsultationWhere: mocks.scopedConsultationWhere
}));

vi.mock("@/lib/consultations", () => ({
  decryptConsultation: mocks.decryptConsultation,
  encryptedConsultationData: mocks.encryptedConsultationData
}));

vi.mock("@/lib/encryption", () => ({
  encryptText: mocks.encryptText,
  encryptStringArray: mocks.encryptStringArray
}));

vi.mock("@/lib/privacy", () => ({
  buildRetentionDates: mocks.buildRetentionDates,
  getOrCreatePrivacySettings: mocks.getOrCreatePrivacySettings
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    consultation: {
      findFirst: mocks.consultationFindFirst,
      update: mocks.consultationUpdate,
      delete: mocks.consultationDelete
    },
    patient: {
      update: mocks.patientUpdate
    },
    transcript: {
      upsert: mocks.transcriptUpsert
    },
    clinicalNote: {
      upsert: mocks.clinicalNoteUpsert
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
    assertFeatureAccess: mocks.assertFeatureAccess
  };
});

vi.mock("@/services/consultation-export.service", () => ({
  loadConsultationExportContext: mocks.loadConsultationExportContext,
  jsonResponsePayload: mocks.jsonResponsePayload
}));

import { DELETE, PUT } from "@/app/api/consultations/[id]/route";

const session = {
  user: {
    id: "doctor-1",
    organizationId: "org-1",
    role: "DOCTOR"
  }
};

const routeContext = { params: Promise.resolve({ id: "consultation-1" }) };

const payload = {
  patientName: "Maria",
  patientAge: "42",
  patientSex: "FEMALE",
  chiefComplaint: "dor",
  specialty: "clinica_medica",
  transcript: "Paciente relata dor.",
  subjective: "S",
  objective: "O",
  assessment: "A sem diagnostico definitivo",
  plan: "P rascunho",
  uncertainties: ["revisar"],
  missingInformation: ["nao informado"],
  suggestedQuestions: ["Pergunta"],
  missingDataChecklist: ["Checklist"],
  aiNotice: AI_REVIEW_NOTICE
};

function putRequest(body = payload) {
  return new Request("http://localhost/api/consultations/consultation-1", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

function deleteRequest(search = "") {
  return new Request(`http://localhost/api/consultations/consultation-1${search}`, {
    method: "DELETE"
  });
}

describe("/api/consultations/:id", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.scopedConsultationWhere.mockImplementation((_session, where) => where);
    mocks.decryptConsultation.mockReturnValue({
      transcript: "antigo",
      subjective: "S antigo",
      objective: "O antigo",
      assessment: "A antigo",
      plan: "P antigo"
    });
    mocks.encryptedConsultationData.mockReturnValue({
      transcript: "enc:transcript",
      subjective: "enc:S",
      objective: "enc:O",
      assessment: "enc:A",
      plan: "enc:P"
    });
    mocks.encryptText.mockImplementation((value) => (value ? `enc:${value}` : ""));
    mocks.encryptStringArray.mockImplementation((values) => JSON.stringify(values));
    mocks.getOrCreatePrivacySettings.mockResolvedValue({
      audioRetentionDays: 0,
      transcriptRetentionDays: 90
    });
    mocks.buildRetentionDates.mockReturnValue({
      transcriptRetentionUntil: new Date("2026-07-01T00:00:00.000Z"),
      audioRetentionUntil: null
    });
    mocks.consultationFindFirst.mockResolvedValue({
      id: "consultation-1",
      patientId: "patient-1",
      patientConsent: { accepted: true, acceptedAt: new Date() },
      consent: null
    });
    mocks.consultationUpdate.mockResolvedValue({ id: "consultation-1" });
  });

  it("edita nota e marca consulta como revisada", async () => {
    const response = await PUT(putRequest(), routeContext);

    expect(response.status).toBe(200);
    expect(mocks.consultationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "REVIEWED" })
      })
    );
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "NOTE_REVIEWED" })
    );
  });

  it("bloqueia acesso quando a consulta nao pertence ao medico", async () => {
    mocks.consultationFindFirst.mockResolvedValueOnce(null);

    const response = await PUT(putRequest(), routeContext);

    expect(response.status).toBe(404);
  });

  it("exclui consulta por soft delete", async () => {
    mocks.consultationFindFirst.mockResolvedValueOnce({
      id: "consultation-1",
      deletedAt: null
    });

    const response = await DELETE(deleteRequest(), routeContext);
    const body = (await response.json()) as { deleted: string };

    expect(response.status).toBe(200);
    expect(body.deleted).toBe("soft");
    expect(mocks.consultationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deletedById: "doctor-1" })
      })
    );
  });
});
