import { AlertTriangle } from "lucide-react";

type RedFlagAlertProps = {
  redFlags: string[];
};

export function RedFlagAlert({ redFlags }: RedFlagAlertProps) {
  if (!redFlags.some(Boolean)) {
    return null;
  }

  return (
    <article className="red-flag-alert">
      <AlertTriangle aria-hidden size={20} />
      <div>
        <h2>Revisão obrigatória</h2>
        <p>Existem achados ocultos pelo modo documental. Revise a consulta diretamente.</p>
      </div>
    </article>
  );
}
