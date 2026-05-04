"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, Save } from "lucide-react";
import {
  privacySettingsFormSchema,
  type PrivacySettingsFormInput,
  type PrivacySettingsFormValues
} from "@/lib/form-schemas";

type PrivacySettingsFormProps = {
  initialTranscriptRetentionDays: number;
  initialAudioRetentionDays: number;
  initialDeleteAudioAfterTranscription: boolean;
};

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Ocorreu uma falha inesperada.";
  } catch {
    return "Ocorreu uma falha inesperada.";
  }
}

export function PrivacySettingsForm({
  initialTranscriptRetentionDays,
  initialAudioRetentionDays,
  initialDeleteAudioAfterTranscription
}: PrivacySettingsFormProps) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<PrivacySettingsFormInput, unknown, PrivacySettingsFormValues>({
    resolver: zodResolver(privacySettingsFormSchema),
    defaultValues: {
      transcriptRetentionDays: initialTranscriptRetentionDays,
      audioRetentionDays: initialAudioRetentionDays,
      deleteAudioAfterTranscription: initialDeleteAudioAfterTranscription
    }
  });

  async function saveSettings(values: PrivacySettingsFormValues) {
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/privacy-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      setMessage("Configurações salvas e aplicadas às consultas existentes.");
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Falha ao salvar configurações."
      );
    }
  }

  return (
    <form className="settings-form" onSubmit={handleSubmit(saveSettings)}>
      <label>
        <span>Dias para manter transcrições</span>
        <input
          min={0}
          max={3650}
          type="number"
          {...register("transcriptRetentionDays", { valueAsNumber: true })}
        />
        {errors.transcriptRetentionDays?.message ? (
          <p className="form-error">{errors.transcriptRetentionDays.message}</p>
        ) : null}
      </label>
      <label>
        <span>Dias para manter áudio bruto</span>
        <input
          min={0}
          max={3650}
          type="number"
          {...register("audioRetentionDays", { valueAsNumber: true })}
        />
        {errors.audioRetentionDays?.message ? (
          <p className="form-error">{errors.audioRetentionDays.message}</p>
        ) : null}
      </label>
      <label className="checkbox-line">
        <input type="checkbox" {...register("deleteAudioAfterTranscription")} />
        <span>Excluir áudio bruto após a transcrição, mantendo apenas metadados auditáveis.</span>
      </label>
      <p className="muted">
        Este MVP não armazena o binário do áudio bruto. A política controla metadados,
        retenção operacional e exclusão separada de áudio em produção.
      </p>
      <button className="primary-action" disabled={isSubmitting} type="submit">
        {isSubmitting ? (
          <Loader2 className="spin" aria-hidden size={17} />
        ) : (
          <Save aria-hidden size={17} />
        )}
        Salvar privacidade
      </button>
      {message ? <p className="alert success">{message}</p> : null}
      {error ? <p className="alert error">{error}</p> : null}
    </form>
  );
}
