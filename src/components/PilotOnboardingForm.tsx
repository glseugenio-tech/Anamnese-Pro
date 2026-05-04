"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardCheck, Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import {
  pilotOnboardingFormSchema,
  type PilotOnboardingFormInput,
  type PilotOnboardingFormValues
} from "@/lib/form-schemas";

type PilotOnboardingFormProps = {
  initialValues: PilotOnboardingFormInput;
};

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Falha ao salvar onboarding.";
  } catch {
    return "Falha ao salvar onboarding.";
  }
}

export function PilotOnboardingForm({ initialValues }: PilotOnboardingFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<PilotOnboardingFormInput, unknown, PilotOnboardingFormValues>({
    resolver: zodResolver(pilotOnboardingFormSchema),
    defaultValues: initialValues
  });

  async function submitOnboarding(values: PilotOnboardingFormValues) {
    setError("");
    setStatus("");

    const response = await fetch("/api/pilot/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values)
    });

    if (!response.ok) {
      setError(await readApiMessage(response));
      return;
    }

    setStatus("Onboarding salvo.");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form className="pilot-form" onSubmit={handleSubmit(submitOnboarding)}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Perfil do medico</p>
          <h2>Onboarding do piloto</h2>
        </div>
        <ClipboardCheck aria-hidden size={22} />
      </div>

      <div className="pilot-form-grid">
        <label>
          <span>Nome</span>
          <input autoComplete="name" type="text" {...register("name")} />
          {errors.name?.message ? <p className="form-error">{errors.name.message}</p> : null}
        </label>

        <label>
          <span>CRM</span>
          <input placeholder="CRM/UF 000000" type="text" {...register("crm")} />
          {errors.crm?.message ? <p className="form-error">{errors.crm.message}</p> : null}
        </label>

        <label>
          <span>Especialidade</span>
          <input placeholder="Clinica medica, pediatria..." type="text" {...register("specialty")} />
          {errors.specialty?.message ? (
            <p className="form-error">{errors.specialty.message}</p>
          ) : null}
        </label>

        <label>
          <span>Tipo de atendimento</span>
          <select {...register("careType")}>
            <option value="">Selecione</option>
            <option value="Ambulatorial presencial">Ambulatorial presencial</option>
            <option value="Teleconsulta">Teleconsulta</option>
            <option value="Pronto atendimento">Pronto atendimento</option>
            <option value="Internacao">Internacao</option>
            <option value="Misto">Misto</option>
          </select>
          {errors.careType?.message ? (
            <p className="form-error">{errors.careType.message}</p>
          ) : null}
        </label>

        <label>
          <span>Volume medio de consultas por semana</span>
          <input min={0} max={500} type="number" {...register("averageConsultationsPerWeek")} />
          {errors.averageConsultationsPerWeek?.message ? (
            <p className="form-error">{errors.averageConsultationsPerWeek.message}</p>
          ) : null}
        </label>

        <label>
          <span>Modelo preferido de nota</span>
          <select {...register("preferredNoteModel")}>
            <option value="">Selecione</option>
            <option value="SOAP completo">SOAP completo</option>
            <option value="SOAP resumido">SOAP resumido</option>
            <option value="Evolucao livre">Evolucao livre</option>
            <option value="Resumo executivo">Resumo executivo</option>
          </select>
          {errors.preferredNoteModel?.message ? (
            <p className="form-error">{errors.preferredNoteModel.message}</p>
          ) : null}
        </label>
      </div>

      <label>
        <span>Principal dor com documentacao clinica</span>
        <textarea
          rows={5}
          placeholder="Tempo, campos faltantes, linguagem, retrabalho..."
          {...register("documentationPain")}
        />
        {errors.documentationPain?.message ? (
          <p className="form-error">{errors.documentationPain.message}</p>
        ) : null}
      </label>

      {error || status ? (
        <div className="toast-stack" role="status" aria-live="polite">
          {error ? <p className="alert error">{error}</p> : null}
          {status ? <p className="alert success">{status}</p> : null}
        </div>
      ) : null}

      <button className="primary-action" disabled={isSubmitting} type="submit">
        {isSubmitting ? <Loader2 className="spin" aria-hidden size={17} /> : <Save aria-hidden size={17} />}
        Salvar onboarding
      </button>
    </form>
  );
}
