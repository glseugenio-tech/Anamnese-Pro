"use client";

import { CheckCircle2 } from "lucide-react";

type ReviewStructuredDataButtonProps = {
  disabled?: boolean;
  blockedBySafetyGuard?: boolean;
  reviewed: boolean;
  onReview: () => void;
};

export function ReviewStructuredDataButton({
  disabled,
  blockedBySafetyGuard,
  reviewed,
  onReview
}: ReviewStructuredDataButtonProps) {
  if (blockedBySafetyGuard) {
    return <p className="alert error">Revisao final bloqueada pelo modo documental seguro.</p>;
  }

  return (
    <button
      className="primary-action"
      disabled={disabled || reviewed}
      type="button"
      onClick={() => {
        const confirmed = window.confirm(
          "Confirmo que revisei as informações geradas por IA e assumo responsabilidade pela versão final."
        );
        if (confirmed) onReview();
      }}
    >
      <CheckCircle2 aria-hidden size={16} />
      {reviewed ? "Dados revisados" : "Marcar dados estruturados como revisados"}
    </button>
  );
}
