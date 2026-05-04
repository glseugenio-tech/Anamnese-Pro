import { NextResponse } from "next/server";
import { z } from "zod";
import { toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import {
  findPatientHistory,
  generatePatientHistoryAnalysis,
  selectSpecificPatientRecords,
  summarizePatientHistory
} from "@/services/patient-history.service";

export const runtime = "nodejs";

const historyAnalysisSchema = z.object({
  patientName: z.string().trim().max(120).optional().or(z.literal("")),
  patientCpf: z.string().trim().max(18).optional().or(z.literal(""))
});

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  try {
    const payload = historyAnalysisSchema.parse(await request.json());
    const { records } = await findPatientHistory(session, {
      name: payload.patientName,
      cpf: payload.patientCpf
    });
    const patientRecords = selectSpecificPatientRecords(records, {
      name: payload.patientName,
      cpf: payload.patientCpf
    });

    if (!patientRecords.length) {
      return NextResponse.json(
        { message: "Nenhum historico encontrado para este paciente." },
        { status: 404 }
      );
    }

    const report = await generatePatientHistoryAnalysis(patientRecords);
    const summary = summarizePatientHistory(patientRecords);

    return NextResponse.json({
      report,
      generatedAt: new Date().toISOString(),
      totalRecords: patientRecords.length,
      firstConsultationAt: patientRecords[patientRecords.length - 1]?.createdAt ?? "",
      lastConsultationAt: patientRecords[0]?.createdAt ?? "",
      patientName: summary.primaryPatientName || payload.patientName || "Paciente",
      records: patientRecords.map((record) => ({
        id: record.id,
        date: record.createdAt,
        specialty: record.specialtyLabel,
        chiefComplaint: record.chiefComplaint
      }))
    });
  } catch (error) {
    const publicError = toPublicApiError(error, {
      fallbackMessage: "Nao foi possivel gerar a analise historica.",
      defaultStatus: 400,
      invalidPayloadMessage: "Dados invalidos para analise historica."
    });
    return NextResponse.json({ message: publicError.message }, { status: publicError.status });
  }
}
