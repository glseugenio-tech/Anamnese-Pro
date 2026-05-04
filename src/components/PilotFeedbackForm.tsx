"use client";

import { useState } from "react";
import { Loader2, MessageSquareText, Save } from "lucide-react";
import type { PilotFeedbackFormValues } from "@/lib/form-schemas";

type PilotFeedbackFormProps = {
  consultationId: string;
  initialFeedback: PilotFeedbackFormValues | null;
};

const defaultFeedback: PilotFeedbackFormValues = {
  transcriptionUseful: true,
  soapFaithful: true,
  hadHallucination: false,
  savedTime: true,
  missingFields: "",
  technicalLanguageAdequate: true,
  usefulnessScore: 8,
  comments: ""
};

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Falha ao registrar feedback.";
  } catch {
    return "Falha ao registrar feedback.";
  }
}

function BooleanField({
  label,
  value,
  onChange
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label>
      <span>{label}</span>
      <select value={value ? "true" : "false"} onChange={(event) => onChange(event.target.value === "true")}>
        <option value="true">Sim</option>
        <option value="false">Nao</option>
      </select>
    </label>
  );
}

export function PilotFeedbackForm({ consultationId, initialFeedback }: PilotFeedbackFormProps) {
  const [feedback, setFeedback] = useState<PilotFeedbackFormValues>(
    initialFeedback ?? defaultFeedback
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function updateFeedback<Key extends keyof PilotFeedbackFormValues>(
    key: Key,
    value: PilotFeedbackFormValues[Key]
  ) {
    setFeedback((current) => ({
      ...current,
      [key]: value
    }));
  }

  async function submitFeedback() {
    setError("");
    setStatus("");
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/consultations/${consultationId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(feedback)
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      setStatus("Feedback registrado para o piloto.");
    } catch (feedbackError) {
      setError(
        feedbackError instanceof Error ? feedbackError.message : "Falha ao registrar feedback."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="pilot-feedback-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Feedback do piloto</p>
          <h2>Avaliacao apos a consulta</h2>
        </div>
        <MessageSquareText aria-hidden size={22} />
      </div>

      <div className="pilot-form-grid">
        <BooleanField
          label="A transcricao foi util?"
          value={feedback.transcriptionUseful}
          onChange={(value) => updateFeedback("transcriptionUseful", value)}
        />
        <BooleanField
          label="A nota SOAP foi fiel ao relato?"
          value={feedback.soapFaithful}
          onChange={(value) => updateFeedback("soapFaithful", value)}
        />
        <BooleanField
          label="Houve invencao de informacao?"
          value={feedback.hadHallucination}
          onChange={(value) => updateFeedback("hadHallucination", value)}
        />
        <BooleanField
          label="Economizou tempo?"
          value={feedback.savedTime}
          onChange={(value) => updateFeedback("savedTime", value)}
        />
        <BooleanField
          label="A linguagem tecnica estava adequada?"
          value={feedback.technicalLanguageAdequate}
          onChange={(value) => updateFeedback("technicalLanguageAdequate", value)}
        />
        <label>
          <span>Nota de utilidade: {feedback.usefulnessScore}/10</span>
          <input
            min={0}
            max={10}
            type="range"
            value={feedback.usefulnessScore}
            onChange={(event) => updateFeedback("usefulnessScore", Number(event.target.value))}
          />
        </label>
      </div>

      <label>
        <span>Quais campos faltaram?</span>
        <textarea
          rows={4}
          value={feedback.missingFields ?? ""}
          onChange={(event) => updateFeedback("missingFields", event.target.value)}
        />
      </label>

      <label>
        <span>Comentarios ou sugestoes</span>
        <textarea
          rows={4}
          value={feedback.comments ?? ""}
          onChange={(event) => updateFeedback("comments", event.target.value)}
        />
      </label>

      {error || status ? (
        <div className="toast-stack" role="status" aria-live="polite">
          {error ? <p className="alert error">{error}</p> : null}
          {status ? <p className="alert success">{status}</p> : null}
        </div>
      ) : null}

      <button className="primary-action" disabled={isSubmitting} type="button" onClick={submitFeedback}>
        {isSubmitting ? <Loader2 className="spin" aria-hidden size={17} /> : <Save aria-hidden size={17} />}
        Salvar feedback
      </button>
    </section>
  );
}
