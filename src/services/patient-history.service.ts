import "server-only";

import { DEFAULT_CLINICAL_MODEL } from "@/lib/constants";
import { decryptConsultation } from "@/lib/consultations";
import { clinicalTemplates } from "@/lib/clinical-templates";
import { decryptText } from "@/lib/encryption";
import type { DoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { getOpenAIClient } from "@/lib/openai";
import { prisma } from "@/lib/prisma";

export type PatientHistoryRecord = {
  id: string;
  patientName: string;
  patientAge: string;
  patientSex: string;
  patientCpf: string;
  chiefComplaint: string;
  specialty: string;
  specialtyLabel: string;
  transcript: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  createdAt: string;
  updatedAt: string;
  recordingDurationSeconds: number;
};

export type PatientHistorySummary = {
  matched: boolean;
  matchCount: number;
  primaryPatientName: string;
  suggestions: Array<{
    name: string;
    age: string;
    sex: string;
    count: number;
    lastConsultationAt: string;
  }>;
};

type PatientHistoryQuery = {
  name?: string;
  cpf?: string;
};

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

function compactText(value: string, maxLength = 1200) {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > maxLength ? `${compact.slice(0, maxLength)}...` : compact;
}

function getSpecialtyLabel(specialty: string) {
  return clinicalTemplates[specialty as keyof typeof clinicalTemplates]?.label ?? specialty;
}

function recordMatches(record: PatientHistoryRecord, query: PatientHistoryQuery) {
  const queryCpf = onlyDigits(query.cpf ?? "");
  const recordCpf = onlyDigits(record.patientCpf);

  if (queryCpf.length >= 4 && recordCpf && recordCpf === queryCpf) {
    return true;
  }

  const queryName = normalizeName(query.name ?? "");
  const recordName = normalizeName(record.patientName);

  return queryName.length >= 3 && recordName.includes(queryName);
}

function exactRecordMatches(record: PatientHistoryRecord, query: PatientHistoryQuery) {
  const queryCpf = onlyDigits(query.cpf ?? "");
  const recordCpf = onlyDigits(record.patientCpf);

  if (queryCpf.length >= 4 && recordCpf && recordCpf === queryCpf) {
    return true;
  }

  const queryName = normalizeName(query.name ?? "");
  const recordName = normalizeName(record.patientName);

  return queryName.length >= 3 && recordName === queryName;
}

export async function loadPatientHistoryRecords(session: DoctorSession) {
  const consultations = await prisma.consultation.findMany({
    where: scopedConsultationWhere(session),
    include: {
      consent: {
        select: {
          accepted: true,
          acceptedAt: true,
          patientCpf: true
        }
      },
      patientConsent: {
        select: {
          accepted: true,
          acceptedAt: true
        }
      }
    },
    orderBy: { updatedAt: "desc" },
    take: 250
  });

  return consultations
    .map((consultation): PatientHistoryRecord | null => {
      const decrypted = decryptConsultation(consultation);
      const patientName = decrypted.patientName.trim();

      if (!patientName) {
        return null;
      }

      return {
        id: consultation.id,
        patientName,
        patientAge: decrypted.patientAge,
        patientSex: decrypted.patientSex,
        patientCpf: decryptText(consultation.consent?.patientCpf),
        chiefComplaint: decrypted.chiefComplaint,
        specialty: decrypted.specialty,
        specialtyLabel: getSpecialtyLabel(decrypted.specialty),
        transcript: decrypted.transcript,
        subjective: decrypted.subjective,
        objective: decrypted.objective,
        assessment: decrypted.assessment,
        plan: decrypted.plan,
        createdAt: consultation.createdAt.toISOString(),
        updatedAt: consultation.updatedAt.toISOString(),
        recordingDurationSeconds: decrypted.recordingDurationSeconds
      };
    })
    .filter((record): record is PatientHistoryRecord => Boolean(record));
}

export async function findPatientHistory(session: DoctorSession, query: PatientHistoryQuery) {
  const records = await loadPatientHistoryRecords(session);
  const matchedRecords = records.filter((record) => recordMatches(record, query));

  return {
    records: matchedRecords,
    summary: summarizePatientHistory(matchedRecords)
  };
}

export function summarizePatientHistory(records: PatientHistoryRecord[]): PatientHistorySummary {
  const grouped = new Map<
    string,
    {
      name: string;
      age: string;
      sex: string;
      count: number;
      lastConsultationAt: string;
    }
  >();

  for (const record of records) {
    const key = normalizeName(record.patientName);
    const current = grouped.get(key);

    if (!current) {
      grouped.set(key, {
        name: record.patientName,
        age: record.patientAge,
        sex: record.patientSex,
        count: 1,
        lastConsultationAt: record.updatedAt
      });
      continue;
    }

    current.count += 1;
    if (new Date(record.updatedAt) > new Date(current.lastConsultationAt)) {
      current.lastConsultationAt = record.updatedAt;
      current.age = record.patientAge;
      current.sex = record.patientSex;
    }
  }

  const suggestions = Array.from(grouped.values()).sort(
    (left, right) =>
      new Date(right.lastConsultationAt).getTime() -
      new Date(left.lastConsultationAt).getTime()
  );

  return {
    matched: suggestions.length > 0,
    matchCount: records.length,
    primaryPatientName: suggestions[0]?.name ?? "",
    suggestions: suggestions.slice(0, 6)
  };
}

export function selectSpecificPatientRecords(
  records: PatientHistoryRecord[],
  query: PatientHistoryQuery
) {
  const exactMatches = records.filter((record) => exactRecordMatches(record, query));
  return exactMatches.length ? exactMatches : records.filter((record) => recordMatches(record, query));
}

function buildIntervalSummary(records: PatientHistoryRecord[]) {
  const ordered = [...records].sort(
    (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
  );

  const intervals = ordered.slice(1).map((record, index) => {
    const previous = ordered[index];
    const diffMs = new Date(record.createdAt).getTime() - new Date(previous.createdAt).getTime();
    return Math.max(0, Math.round(diffMs / 86_400_000));
  });

  if (!intervals.length) {
    return "Apenas um registro encontrado; sem intervalo entre consultas.";
  }

  const average = Math.round(intervals.reduce((sum, value) => sum + value, 0) / intervals.length);
  return `Intervalo medio entre consultas: ${average} dia(s). Intervalos observados: ${intervals.join(", ")} dia(s).`;
}

export async function generatePatientHistoryAnalysis(records: PatientHistoryRecord[]) {
  const ordered = [...records].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );
  const payload = {
    generated_at: new Date().toISOString(),
    total_records: ordered.length,
    interval_summary: buildIntervalSummary(ordered),
    records: ordered.slice(0, 30).map((record) => ({
      date: record.createdAt,
      specialty: record.specialtyLabel,
      chief_complaint: compactText(record.chiefComplaint, 260),
      subjective: compactText(record.subjective, 500),
      assessment: compactText(record.assessment, 500),
      plan: compactText(record.plan, 500),
      transcript_excerpt: compactText(record.transcript, 800),
      duration_seconds: record.recordingDurationSeconds
    }))
  };

  const openai = getOpenAIClient();
  const response = await openai.responses.create({
    model: DEFAULT_CLINICAL_MODEL,
    input: [
      {
        role: "system",
        content:
          "Voce analisa historico clinico para apoiar um medico. Nao diagnostique de forma autonoma. Nao prescreva. Destaque padroes, recorrencias, lacunas, intervalos entre consultas e pontos que exigem revisao medica."
      },
      {
        role: "user",
        content: [
          "Gere um relatorio resumido em portugues do historico deste paciente.",
          "Inclua: principais motivos das consultas, sintomas recorrentes, problemas/doencas mencionados, intervalos, lacunas relevantes e pontos de atencao para revisao medica.",
          "Use linguagem objetiva, em topicos curtos, com aviso de que e apoio e nao substitui julgamento clinico.",
          "",
          "Dados JSON:",
          JSON.stringify(payload, null, 2)
        ].join("\n")
      }
    ]
  });

  const report = response.output_text?.trim();

  if (!report) {
    throw new Error("A IA nao retornou analise historica.");
  }

  return report;
}
