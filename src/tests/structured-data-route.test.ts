import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

const mocks = vi.hoisted(() => ({
  getCurrentDoctorSession: vi.fn(),
  requirePilotOnboardingForApi: vi.fn(),
  getStructuredDataForConsultation: vi.fn(),
  consultationExistsForExportAttempt: vi.fn(),
  structuredDataResponse: vi.fn(),
  updateStructuredData: vi.fn(),
  reviewStructuredData: vi.fn(),
  assertStructuredPdfExportAllowed: vi.fn(),
  prepareStructuredDataForExport: vi.fn(),
  buildStructuredExportFileName: vi.fn(),
  registerStructuredClinicalExport: vi.fn(),
  copyTextExporter: vi.fn(),
  txtExporter: vi.fn(),
  jsonExporter: vi.fn(),
  pdfExporter: vi.fn(),
  esusPreview: vi.fn(),
  fhirPreview: vi.fn()
}));

vi.mock("@/lib/auth", () => ({
  getCurrentDoctorSession: mocks.getCurrentDoctorSession
}));

vi.mock("@/lib/pilot", () => ({
  requirePilotOnboardingForApi: mocks.requirePilotOnboardingForApi
}));

vi.mock("@/services/structured-clinical-export.service", () => ({
  getStructuredDataForConsultation: mocks.getStructuredDataForConsultation,
  consultationExistsForExportAttempt: mocks.consultationExistsForExportAttempt,
  structuredDataResponse: mocks.structuredDataResponse,
  updateStructuredData: mocks.updateStructuredData,
  reviewStructuredData: mocks.reviewStructuredData,
  assertStructuredPdfExportAllowed: mocks.assertStructuredPdfExportAllowed,
  prepareStructuredDataForExport: mocks.prepareStructuredDataForExport,
  buildStructuredExportFileName: mocks.buildStructuredExportFileName,
  registerStructuredClinicalExport: mocks.registerStructuredClinicalExport,
  structuredExporters: {
    copyText: mocks.copyTextExporter,
    txt: mocks.txtExporter,
    json: mocks.jsonExporter,
    pdf: mocks.pdfExporter,
    esusPreview: mocks.esusPreview,
    fhirPreview: mocks.fhirPreview
  }
}));

import { GET as GET_STRUCTURED, PATCH } from "@/app/api/consultations/[id]/structured-data/route";
import { POST as REVIEW } from "@/app/api/consultations/[id]/structured-data/review/route";
import { GET as GET_SAFETY_CHECK } from "@/app/api/consultations/[id]/structured-data/safety-check/route";
import { GET as GET_JSON } from "@/app/api/consultations/[id]/export/json/route";
import { GET as GET_PDF } from "@/app/api/consultations/[id]/export/pdf/route";
import { GET as GET_TXT } from "@/app/api/consultations/[id]/export/txt/route";
import { GET as GET_COPY_TEXT } from "@/app/api/consultations/[id]/export/copy-text/route";
import { GET as GET_ESUS_PREVIEW } from "@/app/api/consultations/[id]/esus-preview/route";
import { GET as GET_FHIR_PREVIEW } from "@/app/api/consultations/[id]/fhir-preview/route";

const session = {
  user: {
    id: "doctor-1",
    organizationId: "org-1",
    role: "DOCTOR"
  }
};

const context = { params: Promise.resolve({ id: "consultation-1" }) };

function jsonRequest(body: unknown) {
  return new Request("http://localhost/api/consultations/consultation-1/structured-data", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

describe("structured-data routes", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getCurrentDoctorSession.mockResolvedValue(session);
    mocks.requirePilotOnboardingForApi.mockResolvedValue(null);
    mocks.buildStructuredExportFileName.mockReturnValue("structured.pdf");
    mocks.prepareStructuredDataForExport.mockImplementation((data) => data);
    mocks.copyTextExporter.mockReturnValue("Texto copiavel");
    mocks.txtExporter.mockReturnValue("TXT estruturado");
    mocks.jsonExporter.mockImplementation((data) => ({
      format: "clinical_structured_v1",
      draft: !data.review.reviewed_by_physician,
      data
    }));
    mocks.pdfExporter.mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
    mocks.esusPreview.mockReturnValue({ integration_level: "level_2_structured_export_only" });
    mocks.fhirPreview.mockReturnValue({ integration_level: "level_2_structured_export_only" });
  });

  it("bloqueia usuario nao autenticado", async () => {
    mocks.getCurrentDoctorSession.mockResolvedValueOnce(null);

    const response = await GET_STRUCTURED(new Request("http://localhost"), context);

    expect(response.status).toBe(401);
  });

  it("retorna 404 quando a consulta estruturada nao pertence ao usuario", async () => {
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce(null);
    mocks.consultationExistsForExportAttempt.mockResolvedValueOnce(false);

    const response = await GET_STRUCTURED(new Request("http://localhost"), context);

    expect(response.status).toBe(404);
  });

  it("valida payload antes de editar dados estruturados", async () => {
    const response = await PATCH(jsonRequest({ data: { schema_version: "clinical_structured_v1" } }), context);

    expect(response.status).toBe(400);
    expect(mocks.updateStructuredData).not.toHaveBeenCalled();
  });

  it("exige confirmacao para marcar como revisado", async () => {
    const response = await REVIEW(jsonRequest({ confirmed: false }), context);

    expect(response.status).toBe(400);
    expect(mocks.reviewStructuredData).not.toHaveBeenCalled();
  });

  it("safety-check usa o guard backend e retorna somente resumo sanitizado", async () => {
    const data = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        A: "diagnostico: AVC"
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: "AVALIACAO:\ndiagnostico: AVC\nsource_quote: Paciente relata perda de forca."
      }
    });
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1"
      },
      data
    });

    const response = await GET_SAFETY_CHECK(
      new Request("http://localhost/api/consultations/consultation-1/structured-data/safety-check"),
      context
    );
    const payload = await response.json();
    const serialized = JSON.stringify(payload);

    expect(response.status).toBe(200);
    expect(payload.blocked).toBe(true);
    expect(payload.allowedForFinalExport).toBe(false);
    expect(payload.findings.some((finding: { type: string }) => finding.type === "autonomous_diagnosis")).toBe(true);
    expect(serialized).not.toContain("AVC");
    expect(serialized).not.toContain("Paciente relata");
    expect(serialized).not.toContain("copy_to_esus_text");
    expect(serialized).not.toContain("source_quote");
  });

  it("GET structured-data bloqueado nao retorna payload perigoso", async () => {
    const data = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        A: "Diagnóstico: infarto",
        P: "Prescrever AAS 100mg"
      },
      consultation: {
        ...makeClinicalStructuredData().consultation,
        chief_complaint: {
          ...makeClinicalStructuredData().consultation.chief_complaint,
          source_quote: "source_quote com relato perigoso"
        }
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: "Prescrever AAS 100mg",
        txt_text: "Prescrever AAS 100mg",
        short_summary: "Diagnóstico: infarto"
      }
    });
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-unsafe-display",
        consultationId: "consultation-1",
        validationStatus: "INVALID",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1",
        generatedAt: new Date("2026-05-04T12:00:00.000Z"),
        reviewedAt: null,
        updatedAt: new Date("2026-05-04T12:00:00.000Z")
      },
      data
    });

    const response = await GET_STRUCTURED(new Request("http://localhost"), context);
    const payload = await response.json();
    const serialized = JSON.stringify(payload);

    expect(response.status).toBe(200);
    expect(payload.structuredData.safeToDisplay).toBe(false);
    expect(payload.structuredData.data).toBeNull();
    expect(payload.structuredData.safetyCheck.blocked).toBe(true);
    expect(serialized).not.toContain("Diagnóstico: infarto");
    expect(serialized).not.toContain("Prescrever AAS");
    expect(serialized).not.toContain("copy_to_esus_text");
    expect(serialized).not.toContain("source_quote");
    expect(serialized).not.toContain("SOAP");
  });

  it("GET structured-data seguro retorna payload para display", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-safe-display",
        consultationId: "consultation-1",
        validationStatus: "NEEDS_REVIEW",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1",
        generatedAt: new Date("2026-05-04T12:00:00.000Z"),
        reviewedAt: null,
        updatedAt: new Date("2026-05-04T12:00:00.000Z")
      },
      data
    });

    const response = await GET_STRUCTURED(new Request("http://localhost"), context);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.structuredData.safeToDisplay).toBe(true);
    expect(payload.structuredData.data).toEqual(data);
  });

  it("bloqueia PDF final antes da revisao", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1"
      },
      data
    });
    mocks.assertStructuredPdfExportAllowed.mockImplementationOnce(() => {
      throw new Error("PDF final exige revisao profissional.");
    });

    const response = await GET_PDF(
      new Request("http://localhost/api/consultations/consultation-1/export/pdf"),
      context
    );
    const body = (await response.json()) as { message: string };

    expect(response.status).toBe(409);
    expect(body.message).toContain("PDF final exige revisao");
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "PDF",
        status: "BLOCKED_REQUIRES_REVIEW",
        isDraft: false,
        errorCode: "PDF_FINAL_REQUIRES_REVIEW"
      })
    );
  });

  it("exporta TXT antes da revisao como rascunho auditado", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1"
      },
      data
    });
    mocks.buildStructuredExportFileName.mockReturnValue("structured.txt");

    const response = await GET_TXT(
      new Request("http://localhost/api/consultations/consultation-1/export/txt"),
      context
    );
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toBe("TXT estruturado");
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "TXT",
        status: "EXPORTED_DRAFT",
        isDraft: true,
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
      })
    );
  });

  it("copy-text antes da revisao passa pelo guard e registra rascunho", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1",
        physicianClinicalResponsibilityAccepted: false
      },
      data
    });
    const response = await GET_COPY_TEXT(
      new Request("http://localhost/api/consultations/consultation-1/export/copy-text"),
      context
    );
    const payload = (await response.json()) as { text: string };

    expect(response.status).toBe(200);
    expect(payload.text).toBe("Texto copiavel");
    expect(mocks.prepareStructuredDataForExport).toHaveBeenCalled();
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "COPY_TEXT",
        status: "EXPORTED_DRAFT",
        isDraft: true
      })
    );
  });

  it("copy-text registra falha quando guard bloqueia", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1",
        physicianClinicalResponsibilityAccepted: false
      },
      data
    });
    mocks.prepareStructuredDataForExport.mockImplementationOnce(() => {
      throw new Error("Exportacao bloqueada por seguranca clinica.");
    });

    const response = await GET_COPY_TEXT(
      new Request("http://localhost/api/consultations/consultation-1/export/copy-text"),
      context
    );

    expect(response.status).toBe(400);
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "COPY_TEXT",
        status: "FAILED",
        errorCode: "EXPORT_COPY_TEXT_FAILED"
      })
    );
  });

  it("exporta JSON antes da revisao com draft true e auditoria de rascunho", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1"
      },
      data
    });
    mocks.buildStructuredExportFileName.mockReturnValue("structured.json");

    const response = await GET_JSON(
      new Request("http://localhost/api/consultations/consultation-1/export/json"),
      context
    );
    const payload = (await response.json()) as { draft: boolean };

    expect(response.status).toBe(200);
    expect(payload.draft).toBe(true);
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "JSON",
        status: "EXPORTED_DRAFT",
        isDraft: true
      })
    );
  });

  it("exporta PDF apos revisao como final auditado", async () => {
    const data = makeClinicalStructuredData({
      review: {
        ...makeClinicalStructuredData().review,
        reviewed_by_physician: true,
        reviewed_at: "2026-05-02T12:30:00.000Z"
      }
    });
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEWED",
        schemaVersion: "clinical_structured_v1"
      },
      data
    });

    const response = await GET_PDF(
      new Request("http://localhost/api/consultations/consultation-1/export/pdf"),
      context
    );

    expect(response.status).toBe(200);
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "PDF",
        status: "EXPORTED_FINAL",
        isDraft: false,
        reviewStatus: "PHYSICIAN_REVIEWED"
      })
    );
  });

  it("registra tentativa quando falta dado estruturado para exportacao", async () => {
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce(null);
    mocks.consultationExistsForExportAttempt.mockResolvedValueOnce(true);

    const response = await GET_TXT(
      new Request("http://localhost/api/consultations/consultation-1/export/txt"),
      context
    );

    expect(response.status).toBe(404);
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "TXT",
        structuredDataId: null,
        status: "NOT_FOUND_STRUCTURED_DATA",
        errorCode: "STRUCTURED_DATA_NOT_FOUND"
      })
    );
  });

  it("preview e-SUS passa pelo guard e registra rascunho", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1",
        physicianClinicalResponsibilityAccepted: false
      },
      data
    });

    const response = await GET_ESUS_PREVIEW(
      new Request("http://localhost/api/consultations/consultation-1/esus-preview"),
      context
    );

    expect(response.status).toBe(200);
    expect(mocks.prepareStructuredDataForExport).toHaveBeenCalled();
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "ESUS_PREVIEW",
        status: "EXPORTED_DRAFT",
        isDraft: true
      })
    );
  });

  it("preview FHIR registra falha quando o guard bloqueia", async () => {
    const data = makeClinicalStructuredData();
    mocks.getStructuredDataForConsultation.mockResolvedValueOnce({
      record: {
        id: "structured-1",
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        schemaVersion: "clinical_structured_v1",
        physicianClinicalResponsibilityAccepted: false
      },
      data
    });
    mocks.prepareStructuredDataForExport.mockImplementationOnce(() => {
      throw new Error("Exportacao bloqueada por seguranca clinica.");
    });

    const response = await GET_FHIR_PREVIEW(
      new Request("http://localhost/api/consultations/consultation-1/fhir-preview"),
      context
    );

    expect(response.status).toBe(400);
    expect(mocks.registerStructuredClinicalExport).toHaveBeenCalledWith(
      expect.objectContaining({
        exportType: "FHIR_PREVIEW",
        status: "FAILED",
        errorCode: "FHIR_PREVIEW_FAILED"
      })
    );
  });
});
