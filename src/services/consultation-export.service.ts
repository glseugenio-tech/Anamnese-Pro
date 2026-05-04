import "server-only";

// LEGACY — disabled in documentation pilot mode.
// Kept only for historical compatibility; active clinical export routes use the
// structured clinical export service with safety guard, audit and review status.

import type { Prisma } from "@/generated/prisma/client.ts";
import type { DoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { clinicalTemplates, type ClinicalSpecialtyId } from "@/lib/clinical-templates";
import { PRODUCT_NAME } from "@/lib/constants";
import { decryptConsultation } from "@/lib/consultations";
import { decryptText } from "@/lib/encryption";
import { mapConsultationToFhirPreview } from "@/lib/fhir/fhir-mapper";
import { prisma } from "@/lib/prisma";
import { assertFeatureAccess, recordBillableUsage } from "@/services/billing.service";
import {
  buildClinicalExportText,
  buildReviewedPdfFooter,
  buildShortClinicalSummary,
  buildSoapOnlyText
} from "@/services/export.service";
import { writeAuditLog } from "@/services/audit.service";

export type ExportFormat =
  | "txt"
  | "pdf"
  | "json"
  | "copy_soap"
  | "copy_full"
  | "copy_summary";

type AuditActionForExport =
  | "EXPORT_TXT"
  | "EXPORT_PDF"
  | "EXPORT_JSON"
  | "COPY_TO_CLIPBOARD"
  | "FHIR_PREVIEW_GENERATED";

function parseEncryptedJson<T>(value: string | null | undefined, fallback: T): T {
  const decrypted = decryptText(value);

  if (!decrypted) return fallback;

  try {
    return JSON.parse(decrypted) as T;
  } catch {
    return fallback;
  }
}

function isReviewed(status: string, reviewedAt?: Date | null) {
  return Boolean(reviewedAt) && ["REVIEWED", "EXPORTED"].includes(status);
}

function toLines(value: string[] | undefined) {
  return value?.length ? value.join("\n") : "nao informado";
}

function safeFileName(value: string, extension: "txt" | "pdf" | "json") {
  const safeName = (value || "consulta")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

  return `${safeName || "consulta"}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

function hasValue(value: string | undefined | null) {
  return Boolean(value && value.trim() && value.trim() !== "nao informado");
}

export async function loadConsultationExportContext(session: DoctorSession, consultationId: string) {
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id: consultationId }),
    include: {
      doctor: {
        select: {
          id: true,
          name: true,
          email: true
        }
      },
      organization: {
        select: {
          id: true,
          name: true
        }
      },
      patient: {
        select: {
          id: true
        }
      },
      consent: {
        select: {
          accepted: true,
          acceptedAt: true
        }
      },
      patientConsent: {
        select: {
          acceptedAt: true
        }
      },
      clinicalPipelineRun: true,
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          action: true,
          createdAt: true,
          metadata: true
        }
      }
    }
  });

  if (!consultation) {
    return null;
  }

  const decrypted = decryptConsultation(consultation);
  const specialtyLabel =
    clinicalTemplates[decrypted.specialty as ClinicalSpecialtyId]?.label ?? "Clinica medica";
  const clinicalEntities = parseEncryptedJson<Record<string, unknown>>(
    consultation.clinicalPipelineRun?.clinicalEntities,
    {}
  );
  const gaps = parseEncryptedJson<{
    lacunas?: Array<{
      dado_faltante?: string;
      relevancia_clinica?: string;
      pergunta_sugerida?: string;
      prioridade?: string;
    }>;
  }>(consultation.clinicalPipelineRun?.gaps, { lacunas: [] });
  const redFlags =
    (clinicalEntities.red_flags as Array<{ value?: string; missing?: boolean; source_quote?: string }> | undefined)
      ?.filter((flag) => !flag.missing && hasValue(flag.value))
      .map((flag) => ({
        value: flag.value ?? "nao informado",
        source_quote: flag.source_quote ?? "nao informado"
      })) ?? [];
  const consultationDate = consultation.createdAt.toLocaleString("pt-BR");
  const reviewed = isReviewed(consultation.status, consultation.reviewedAt);
  const textInput = {
    specialtyLabel,
    doctorName: consultation.doctor.name,
    organizationName: consultation.organization.name,
    consultationDate,
    patientName: decrypted.patientName,
    patientAge: decrypted.patientAge,
    patientSex: decrypted.patientSex,
    chiefComplaint: decrypted.chiefComplaint,
    transcript: decrypted.transcript,
    subjective: decrypted.subjective,
    objective: decrypted.objective,
    assessment: decrypted.assessment,
    plan: decrypted.plan,
    uncertainties: toLines(decrypted.uncertainties),
    missingInformation: toLines(decrypted.missingInformation),
    suggestedQuestions: toLines(decrypted.suggestedQuestions),
    missingDataChecklist: gaps.lacunas?.length
      ? gaps.lacunas
          .map((gap) =>
            [gap.prioridade ? `${gap.prioridade}:` : null, gap.dado_faltante, gap.pergunta_sugerida]
              .filter(Boolean)
              .join(" ")
          )
          .join("\n")
      : toLines(decrypted.missingDataChecklist),
    draft: !reviewed
  };

  return {
    consultation,
    decrypted,
    specialtyLabel,
    clinicalEntities,
    gaps: gaps.lacunas ?? [],
    redFlags,
    reviewed,
    textInput,
    fileBaseName: decrypted.patientName || "consulta",
    structuredJson: {
      draft: !reviewed,
      patient: {
        id: consultation.patientId,
        name: decrypted.patientName || "nao informado",
        age: decrypted.patientAge || "nao informado",
        sex: decrypted.patientSex || "NOT_INFORMED"
      },
      consultation: {
        id: consultation.id,
        date: consultation.createdAt.toISOString(),
        updated_at: consultation.updatedAt.toISOString(),
        specialty: decrypted.specialty,
        specialty_label: specialtyLabel,
        chief_complaint: decrypted.chiefComplaint || "nao informado",
        doctor: {
          id: consultation.doctor.id,
          name: consultation.doctor.name,
          email: consultation.doctor.email
        },
        organization: {
          id: consultation.organization.id,
          name: consultation.organization.name
        }
      },
      transcript: {
        original: decrypted.originalTranscript || "nao informado",
        edited: decrypted.transcript || "nao informado"
      },
      clinical_entities: clinicalEntities,
      soap_note: {
        subjective: decrypted.subjective || "nao informado",
        objective: decrypted.objective || "nao informado",
        assessment: decrypted.assessment || "nao informado",
        plan: decrypted.plan || "nao informado"
      },
      missing_data: gaps.lacunas?.length ? gaps.lacunas : decrypted.missingDataChecklist,
      red_flags: redFlags,
      review_status: {
        status: consultation.status,
        reviewed,
        reviewed_at: consultation.reviewedAt?.toISOString() ?? null,
        exported_at: consultation.exportedAt?.toISOString() ?? null
      },
      audit_metadata: {
        generated_at: new Date().toISOString(),
        consultation_id: consultation.id,
        organization_id: consultation.organizationId,
        doctor_id: consultation.doctorId,
        last_actions: consultation.auditLogs.map((log) => ({
          action: log.action,
          created_at: log.createdAt.toISOString(),
          metadata: log.metadata
        }))
      },
      ai_notice: decrypted.aiNotice
    }
  };
}

export function buildTxtExport(context: NonNullable<Awaited<ReturnType<typeof loadConsultationExportContext>>>) {
  return buildClinicalExportText(context.textInput);
}

export function buildCopyText(
  context: NonNullable<Awaited<ReturnType<typeof loadConsultationExportContext>>>,
  format: Extract<ExportFormat, "copy_soap" | "copy_full" | "copy_summary">
) {
  if (format === "copy_soap") {
    return buildSoapOnlyText(context.textInput);
  }

  if (format === "copy_summary") {
    return buildShortClinicalSummary(context.textInput);
  }

  return buildClinicalExportText(context.textInput);
}

export function buildFhirPreview(
  context: NonNullable<Awaited<ReturnType<typeof loadConsultationExportContext>>>
) {
  return mapConsultationToFhirPreview({
    ids: {
      consultationId: context.consultation.id,
      patientId: context.consultation.patientId,
      doctorId: context.consultation.doctorId,
      organizationId: context.consultation.organizationId
    },
    patient: {
      name: context.decrypted.patientName,
      age: context.decrypted.patientAge,
      sex: context.decrypted.patientSex
    },
    practitioner: {
      name: context.consultation.doctor.name,
      email: context.consultation.doctor.email
    },
    organization: {
      name: context.consultation.organization.name
    },
    consultation: {
      specialtyLabel: context.specialtyLabel,
      chiefComplaint: context.decrypted.chiefComplaint,
      createdAt: context.consultation.createdAt,
      updatedAt: context.consultation.updatedAt,
      reviewedAt: context.consultation.reviewedAt,
      status: context.consultation.status
    },
    soap: {
      subjective: context.decrypted.subjective,
      objective: context.decrypted.objective,
      assessment: context.decrypted.assessment,
      plan: context.decrypted.plan
    },
    transcript: context.decrypted.transcript,
    clinicalEntities: context.clinicalEntities,
    missingData: context.gaps
  });
}

export async function buildPdfExport(
  context: NonNullable<Awaited<ReturnType<typeof loadConsultationExportContext>>>
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 44;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  function addPageIfNeeded(nextHeight = 18) {
    if (y + nextHeight > pageHeight - margin - 28) {
      doc.addPage();
      y = margin;
    }
  }

  function text(value: string, options: { bold?: boolean; size?: number; gap?: number } = {}) {
    doc.setFont("helvetica", options.bold ? "bold" : "normal");
    doc.setFontSize(options.size ?? 10);
    const lines = doc.splitTextToSize(value || "nao informado", maxWidth) as string[];

    lines.forEach((line) => {
      addPageIfNeeded(16);
      doc.text(line, margin, y);
      y += options.size && options.size > 12 ? 18 : 14;
    });

    y += options.gap ?? 6;
  }

  function section(title: string, value: string) {
    addPageIfNeeded(36);
    doc.setDrawColor(30, 112, 103);
    doc.setLineWidth(1);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;
    text(title, { bold: true, size: 12, gap: 3 });
    text(value || "nao informado", { size: 10, gap: 10 });
  }

  doc.setTextColor(18, 34, 32);
  text(PRODUCT_NAME, { bold: true, size: 16, gap: 2 });
  text("Nota clinica SOAP revisada", { size: 10, gap: 12 });
  text(`Paciente: ${context.decrypted.patientName || "nao informado"}`);
  text(`Medico: ${context.consultation.doctor.name}`);
  text(`Data: ${context.consultation.createdAt.toLocaleString("pt-BR")}`);
  text(`Especialidade: ${context.specialtyLabel}`);
  text(`Queixa principal: ${context.decrypted.chiefComplaint || "nao informado"}`, { gap: 12 });

  section("S - Subjetivo / HDA", context.decrypted.subjective);
  section("O - Objetivo", context.decrypted.objective);
  section("A - Avaliacao clinica provisoria", context.decrypted.assessment);
  section("P - Plano sugerido para revisao", context.decrypted.plan);
  section("Lacunas importantes", context.textInput.missingDataChecklist ?? "nao informado");

  const footer = buildReviewedPdfFooter();
  const pages = doc.getNumberOfPages();

  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(85, 98, 95);
    doc.text(footer, margin, pageHeight - 28);
    doc.text(`Pagina ${page}/${pages}`, pageWidth - margin - 48, pageHeight - 28);
  }

  return doc.output("arraybuffer");
}

export async function registerExportAudit(input: {
  session: DoctorSession;
  request?: Request;
  consultationId: string;
  format: ExportFormat | "fhir_preview";
}) {
  const actionMap: Record<typeof input.format, AuditActionForExport> = {
    txt: "EXPORT_TXT",
    pdf: "EXPORT_PDF",
    json: "EXPORT_JSON",
    copy_soap: "COPY_TO_CLIPBOARD",
    copy_full: "COPY_TO_CLIPBOARD",
    copy_summary: "COPY_TO_CLIPBOARD",
    fhir_preview: "FHIR_PREVIEW_GENERATED"
  };
  const usageFeatureMap: Partial<Record<ExportFormat, "export_txt" | "export_pdf" | "export_json">> = {
    txt: "export_txt",
    pdf: "export_pdf",
    json: "export_json"
  };

  await writeAuditLog({
    action: actionMap[input.format],
    organizationId: input.session.user.organizationId,
    doctorId: input.session.user.id,
    consultationId: input.consultationId,
    request: input.request,
    entityType: "Consultation",
    entityId: input.consultationId,
    metadata: {
      format: input.format
    }
  });

  const usageFeature = usageFeatureMap[input.format as ExportFormat];

  if (usageFeature) {
    await prisma.consultation.update({
      where: { id: input.consultationId },
      data: {
        status: "EXPORTED",
        exportedAt: new Date()
      }
    });

    await recordBillableUsage({
      organizationId: input.session.user.organizationId,
      doctorId: input.session.user.id,
      consultationId: input.consultationId,
      feature: usageFeature,
      units: 1,
      metadata: { format: input.format }
    });
  }
}

export async function assertExportPermission(input: {
  session: DoctorSession;
  format: ExportFormat;
  reviewed: boolean;
}) {
  if (input.format === "pdf") {
    await assertFeatureAccess(
      input.session.user.organizationId,
      "pdf_export",
      "Exportacao PDF esta disponivel a partir do plano Pro."
    );

    if (!input.reviewed) {
      throw new Error("PDF so pode ser exportado apos revisao medica da nota.");
    }
  }

  if (input.format === "json") {
    await assertFeatureAccess(
      input.session.user.organizationId,
      "json_export",
      "Exportacao JSON esta disponivel a partir do plano Pro."
    );
  }
}

export function exportFileName(
  context: NonNullable<Awaited<ReturnType<typeof loadConsultationExportContext>>>,
  extension: "txt" | "pdf" | "json"
) {
  return safeFileName(context.fileBaseName, extension);
}

export function jsonResponsePayload(
  context: NonNullable<Awaited<ReturnType<typeof loadConsultationExportContext>>>
) {
  return context.structuredJson as Prisma.JsonObject;
}
