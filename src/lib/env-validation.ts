import { z } from "zod";

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.union([z.string().trim().min(1), z.undefined()])
).optional();

function isBase64Key32Bytes(value: string) {
  try {
    return Buffer.from(value, "base64").length === 32;
  } catch {
    return false;
  }
}

export const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().trim().min(1, "DATABASE_URL deve estar configurada."),
    AUTH_SECRET: optionalNonEmptyString,
    NEXTAUTH_SECRET: optionalNonEmptyString,
    DATA_ENCRYPTION_KEY: optionalNonEmptyString,
    ENCRYPTION_KEY: optionalNonEmptyString,
    FORCE_HTTPS: z
      .preprocess((value) => value === "true", z.boolean())
      .default(false),
    OPENAI_API_KEY: optionalNonEmptyString,
    OPENAI_TRANSCRIPTION_MODEL: optionalNonEmptyString.default("gpt-4o-mini-transcribe"),
    OPENAI_CLINICAL_MODEL: optionalNonEmptyString.default("gpt-4o-mini"),
    APP_URL: optionalNonEmptyString.default("http://localhost:3000"),
    STRIPE_SECRET_KEY: optionalNonEmptyString,
    STRIPE_WEBHOOK_SECRET: optionalNonEmptyString,
    STRIPE_PRICE_PRO_MONTHLY: optionalNonEmptyString,
    STRIPE_PRICE_CLINIC_MONTHLY: optionalNonEmptyString,
    ALLOW_PUBLIC_REGISTRATION: z
      .preprocess((value) => value === "true", z.boolean())
      .default(false),
    PILOT_MODE: z
      .preprocess((value) => value === "true", z.boolean())
      .default(false),
    PILOT_INVITE_CODE: optionalNonEmptyString
  })
  .superRefine((value, context) => {
    const authSecret = value.AUTH_SECRET || value.NEXTAUTH_SECRET;
    const encryptionKey = value.DATA_ENCRYPTION_KEY || value.ENCRYPTION_KEY;

    if (!authSecret) {
      context.addIssue({
        code: "custom",
        path: ["NEXTAUTH_SECRET"],
        message: "AUTH_SECRET ou NEXTAUTH_SECRET deve estar configurado."
      });
    }

    if (value.NODE_ENV === "production" && authSecret && authSecret.length < 32) {
      context.addIssue({
        code: "custom",
        path: ["NEXTAUTH_SECRET"],
        message: "AUTH_SECRET/NEXTAUTH_SECRET deve ter pelo menos 32 caracteres em producao."
      });
    }

    if (encryptionKey && !isBase64Key32Bytes(encryptionKey)) {
      context.addIssue({
        code: "custom",
        path: ["ENCRYPTION_KEY"],
        message: "ENCRYPTION_KEY/DATA_ENCRYPTION_KEY deve conter 32 bytes em base64."
      });
    }

    if (value.APP_URL) {
      try {
        new URL(value.APP_URL);
      } catch {
        context.addIssue({
          code: "custom",
          path: ["APP_URL"],
          message: "APP_URL deve ser uma URL valida."
        });
      }
    }

    if (value.PILOT_MODE && !value.PILOT_INVITE_CODE) {
      context.addIssue({
        code: "custom",
        path: ["PILOT_INVITE_CODE"],
        message: "PILOT_INVITE_CODE deve estar configurado quando PILOT_MODE=true."
      });
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export type EnvValidationIssue = {
  key: string;
  message: string;
};

export function parseServerEnv(source: NodeJS.ProcessEnv) {
  return serverEnvSchema.parse(source);
}

function getProductionIssues(env: ServerEnv): EnvValidationIssue[] {
  const issues: EnvValidationIssue[] = [];
  const authSecret = getAuthSecret(env);
  const productionRequired: Array<keyof ServerEnv> = [
    "OPENAI_API_KEY",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_PRICE_PRO_MONTHLY",
    "STRIPE_PRICE_CLINIC_MONTHLY",
    "APP_URL"
  ];

  for (const key of productionRequired) {
    if (!env[key]) {
      issues.push({
        key,
        message: `${key} obrigatoria em producao.`
      });
    }
  }

  if (authSecret.length < 32) {
    issues.push({
      key: "NEXTAUTH_SECRET",
      message: "AUTH_SECRET/NEXTAUTH_SECRET deve ter pelo menos 32 caracteres em producao."
    });
  }

  if (!getEncryptionKey(env)) {
    issues.push({
      key: "ENCRYPTION_KEY",
      message: "ENCRYPTION_KEY ou DATA_ENCRYPTION_KEY obrigatoria em producao."
    });
  }

  if (env.APP_URL) {
    const parsedUrl = new URL(env.APP_URL);

    if (parsedUrl.protocol !== "https:") {
      issues.push({
        key: "APP_URL",
        message: "APP_URL deve usar HTTPS em producao."
      });
    }
  }

  if (env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY.startsWith("sk_live_")) {
    issues.push({
      key: "STRIPE_SECRET_KEY",
      message: "STRIPE_SECRET_KEY deve ser uma chave live em producao. Use ambiente de staging para sk_test."
    });
  }

  for (const key of ["STRIPE_PRICE_PRO_MONTHLY", "STRIPE_PRICE_CLINIC_MONTHLY"] as const) {
    const value = env[key];

    if (value && !value.startsWith("price_")) {
      issues.push({
        key,
        message: `${key} deve ser um Stripe Price ID iniciado por price_, nao um Product ID.`
      });
    }
  }

  return issues;
}

export function validateServerEnv(
  source: NodeJS.ProcessEnv,
  options: { production?: boolean } = {}
) {
  const result = serverEnvSchema.safeParse(source);

  if (result.success) {
    const productionIssues = options.production ? getProductionIssues(result.data) : [];

    return {
      ok: productionIssues.length === 0,
      env: result.data,
      issues: productionIssues
    };
  }

  return {
    ok: false,
    env: null,
    issues: result.error.issues.map((issue) => ({
      key: issue.path.join(".") || "env",
      message: issue.message
    }))
  };
}

export function getAuthSecret(env: Pick<ServerEnv, "AUTH_SECRET" | "NEXTAUTH_SECRET">) {
  return env.AUTH_SECRET || env.NEXTAUTH_SECRET || "";
}

export function getEncryptionKey(
  env: Pick<ServerEnv, "DATA_ENCRYPTION_KEY" | "ENCRYPTION_KEY">
) {
  return env.DATA_ENCRYPTION_KEY || env.ENCRYPTION_KEY || "";
}
