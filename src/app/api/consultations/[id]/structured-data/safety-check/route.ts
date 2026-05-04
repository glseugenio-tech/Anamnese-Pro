import { NextResponse } from "next/server";
import {
  type ClinicalSafetyFinding,
  validateStructuredClinicalSafety
} from "@/lib/clinical-safety/clinical-safety.guard";
import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { getStructuredDataForConsultation } from "@/services/structured-clinical-export.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const PUBLIC_FINDING_MESSAGES: Record<string, string> = {
  autonomous_diagnosis:
    "Conteudo diagnostico gerado por IA foi detectado e nao pode ser exportado nesta versao.",
  autonomous_prescription:
    "Prescricao ou planejamento terapeutico gerado por IA foi detectado e nao pode ser exportado nesta versao.",
  triage_or_risk_classification:
    "Triagem, prioridade ou classificacao de risco automatizada foi detectada e nao pode ser exportada nesta versao.",
  exam_or_referral_recommendation:
    "Recomendacao automatizada de exame ou encaminhamento foi detectada e nao pode ser exportada nesta versao.",
  prognosis:
    "Prognostico automatizado foi detectado e nao pode ser exportado nesta versao.",
  red_flag_output:
    "Saida automatizada de seguranca clinica foi detectada e nao pode ser exportada nesta versao.",
  hallucinated_identifier:
    "Identificador nao confirmado foi detectado e deve ser revisado."
};

function allowedIdentifiersFromData(data: ClinicalStructuredData) {
  return {
    cpf: data.patient.cpf,
    cns: data.patient.cns,
    phone: data.patient.phone,
    birthDate: data.patient.birth_date,
    crm: data.professional.council_number,
    cnes: data.facility.cnes
  };
}

function publicFinding(finding: ClinicalSafetyFinding) {
  return {
    type: finding.code,
    severity: finding.severity,
    message: PUBLIC_FINDING_MESSAGES[finding.code] ?? "Achado de seguranca documental requer revisao.",
    field: finding.field
  };
}

export async function GET(_request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;
  const existing = await getStructuredDataForConsultation(session, id);

  if (!existing) {
    return NextResponse.json({ message: "Dados estruturados ainda nao gerados." }, { status: 404 });
  }

  const safety = validateStructuredClinicalSafety(existing.data, {
    reviewedByPhysician: existing.data.review.reviewed_by_physician,
    physicianClinicalResponsibilityAccepted: false,
    allowedIdentifiers: allowedIdentifiersFromData(existing.data)
  });

  return NextResponse.json({
    safe: safety.safe,
    blocked: safety.blocked,
    severity: safety.severity,
    findings: safety.findings.map(publicFinding),
    requiredActions: safety.blocked
      ? [
          "Remover conteudo decisorio gerado por IA antes de revisar ou exportar.",
          "Regerar ou editar a documentacao em modo estritamente documental."
        ]
      : [],
    allowedForFinalExport: safety.safe && existing.data.review.reviewed_by_physician
  });
}

export const POST = GET;
