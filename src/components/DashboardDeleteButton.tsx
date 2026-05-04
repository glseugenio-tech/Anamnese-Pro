"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";

type DashboardDeleteButtonProps = {
  consultationId: string;
  patientName: string;
};

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Ocorreu uma falha inesperada.";
  } catch {
    return "Ocorreu uma falha inesperada.";
  }
}

export function DashboardDeleteButton({
  consultationId,
  patientName
}: DashboardDeleteButtonProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  async function deleteConsultation() {
    const confirmed = window.confirm(
      `Excluir a consulta de ${patientName || "paciente não informado"} da lista?`
    );

    if (!confirmed) {
      return;
    }

    setIsDeleting(true);

    try {
      const response = await fetch(`/api/consultations/${consultationId}`, {
        method: "DELETE"
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      setToast({ type: "success", message: "Consulta excluída da lista." });
      router.refresh();
    } catch (error) {
      setToast({
        type: "error",
        message: error instanceof Error ? error.message : "Falha ao excluir consulta."
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <button
        aria-label="Excluir consulta"
        className="row-action danger"
        disabled={isDeleting}
        type="button"
        onClick={deleteConsultation}
      >
        {isDeleting ? (
          <Loader2 className="spin" aria-hidden size={15} />
        ) : (
          <Trash2 aria-hidden size={15} />
        )}
        Excluir
      </button>
      {toast ? (
        <div className="toast-stack" role="status" aria-live="polite">
          <p className={toast.type === "success" ? "alert success" : "alert error"}>
            {toast.message}
          </p>
        </div>
      ) : null}
    </>
  );
}
