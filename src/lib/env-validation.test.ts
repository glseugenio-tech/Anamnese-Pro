import { describe, expect, it } from "vitest";
import { validateServerEnv } from "@/lib/env-validation";

const baseEnv = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/anamnese",
  NEXTAUTH_SECRET: "12345678901234567890123456789012",
  ENCRYPTION_KEY: Buffer.alloc(32, "a").toString("base64"),
  OPENAI_API_KEY: "sk-test",
  STRIPE_SECRET_KEY: "sk_live_123",
  STRIPE_WEBHOOK_SECRET: "whsec_123",
  STRIPE_PRICE_PRO_MONTHLY: "price_pro",
  STRIPE_PRICE_CLINIC_MONTHLY: "price_clinic",
  APP_URL: "https://app.example.com"
} as NodeJS.ProcessEnv;

describe("validacao de ambiente", () => {
  it("aceita variaveis obrigatorias de producao", () => {
    expect(validateServerEnv(baseEnv, { production: true }).ok).toBe(true);
  });

  it("rejeita APP_URL sem HTTPS em producao", () => {
    const report = validateServerEnv(
      { ...baseEnv, APP_URL: "http://app.example.com" },
      { production: true }
    );

    expect(report.ok).toBe(false);
    expect(report.issues.some((issue) => issue.key === "APP_URL")).toBe(true);
  });

  it("rejeita chave de criptografia fora do tamanho esperado", () => {
    const report = validateServerEnv({ ...baseEnv, ENCRYPTION_KEY: "abc" }, { production: true });

    expect(report.ok).toBe(false);
    expect(report.issues.some((issue) => issue.key === "ENCRYPTION_KEY")).toBe(true);
  });

  it("rejeita product id do Stripe no lugar de price id", () => {
    const report = validateServerEnv(
      { ...baseEnv, STRIPE_PRICE_PRO_MONTHLY: "prod_123" },
      { production: true }
    );

    expect(report.ok).toBe(false);
    expect(report.issues.some((issue) => issue.key === "STRIPE_PRICE_PRO_MONTHLY")).toBe(true);
  });
});
