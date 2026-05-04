import "dotenv/config";

import { validateServerEnv } from "../src/lib/env-validation";

const strictProduction =
  process.argv.includes("--production") || process.env.VALIDATE_PRODUCTION_ENV === "true";
const report = validateServerEnv(process.env, { production: strictProduction });

if (report.ok) {
  console.log(
    strictProduction
      ? "Validacao de ambiente de producao concluida."
      : "Validacao de ambiente local concluida."
  );
  process.exit(0);
}

console.error("Variaveis de ambiente invalidas:");

for (const issue of report.issues) {
  console.error(`- ${issue.key}: ${issue.message}`);
}

process.exit(1);
