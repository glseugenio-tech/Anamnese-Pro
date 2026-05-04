"use client";

import { useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";

type BillingActionButtonProps = {
  action: "checkout" | "portal";
  planCode?: "PRO" | "CLINIC";
  children: React.ReactNode;
  className?: string;
};

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Falha ao processar cobrança.";
  } catch {
    return "Falha ao processar cobrança.";
  }
}

export function BillingActionButton({
  action,
  planCode,
  children,
  className = "primary-action"
}: BillingActionButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleClick() {
    setError("");
    setIsLoading(true);

    try {
      const response = await fetch(
        action === "checkout" ? "/api/billing/checkout" : "/api/billing/portal",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: action === "checkout" ? JSON.stringify({ planCode }) : undefined
        }
      );

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      const data = (await response.json()) as { url?: string };

      if (!data.url) {
        throw new Error("URL de cobrança não retornada.");
      }

      window.location.href = data.url;
    } catch (billingError) {
      setError(
        billingError instanceof Error
          ? billingError.message
          : "Falha ao abrir cobrança."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <button className={className} disabled={isLoading} type="button" onClick={handleClick}>
        {isLoading ? (
          <Loader2 className="spin" aria-hidden size={17} />
        ) : (
          <CreditCard aria-hidden size={17} />
        )}
        {children}
      </button>
      {error ? (
        <div className="toast-stack" role="status" aria-live="polite">
          <p className="alert error">{error}</p>
        </div>
      ) : null}
    </>
  );
}
