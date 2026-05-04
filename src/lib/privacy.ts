import "server-only";

import { prisma } from "@/lib/prisma";

export const DEFAULT_TRANSCRIPT_RETENTION_DAYS = 90;
export const DEFAULT_AUDIO_RETENTION_DAYS = 0;

export const PRIVACY_NOTICE_LINES = [
  "A ferramenta não substitui julgamento clínico.",
  "O médico é responsável pela revisão final.",
  "A IA pode cometer erros, omitir dados ou interpretar incorretamente o relato.",
  "O uso deve respeitar sigilo profissional, privacidade e legislação aplicável."
];

export const CONSENT_TERMS_VERSION = "2026-05-01";

export function getConsentText() {
  return [
    "Finalidade: gravar ou receber o relato do paciente para transcrição e geração de documentação clínica revisável.",
    "A gravação e/ou áudio enviado será usado para gerar documentação clínica da consulta.",
    "A IA será usada apenas como apoio para organizar, resumir e sugerir lacunas de anamnese.",
    "A revisão médica é obrigatória antes de salvar, exportar ou usar a nota clínica.",
    "A ferramenta não substitui julgamento clínico.",
    "O médico é responsável pela revisão final.",
    "A IA pode cometer erros, omitir dados ou interpretar incorretamente o relato.",
    "O uso deve respeitar sigilo profissional, privacidade e legislação aplicável.",
    "O paciente ou responsável pode solicitar informações sobre tratamento, retenção e exclusão quando aplicável."
  ].join(" ");
}

export async function getOrCreatePrivacySettings(doctorId: string, organizationId: string) {
  return prisma.privacySettings.upsert({
    where: { doctorId },
    update: {},
    create: {
      organizationId,
      doctorId,
      transcriptRetentionDays: DEFAULT_TRANSCRIPT_RETENTION_DAYS,
      audioRetentionDays: DEFAULT_AUDIO_RETENTION_DAYS,
      deleteAudioAfterTranscription: true
    }
  });
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function buildRetentionDates(settings: {
  transcriptRetentionDays: number;
  audioRetentionDays: number;
}) {
  const now = new Date();

  return {
    transcriptRetentionUntil:
      settings.transcriptRetentionDays > 0
        ? addDays(now, settings.transcriptRetentionDays)
        : now,
    audioRetentionUntil:
      settings.audioRetentionDays > 0 ? addDays(now, settings.audioRetentionDays) : null
  };
}
