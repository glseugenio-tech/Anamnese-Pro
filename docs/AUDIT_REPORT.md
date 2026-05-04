# Relatorio de Auditoria de Qualidade e Producao

Status: 2026-05-02.

## Implementado

- Validacao centralizada de ambiente em `src/lib/env-validation.ts`.
- Script `npm run validate:env` e modo estrito `npm run validate:env -- --production`.
- Tratamento de erros publico para rotas sensiveis em `src/lib/api-errors.ts`.
- Guardrail clinico em `src/lib/clinical-safety.ts` para bloquear respostas de IA com diagnostico definitivo, prescricao autonoma com posologia ou comunicacao direta de conduta ao paciente.
- Bloqueio de exportacao PDF baseado em revisao explicita por `reviewedAt`, sem considerar status legado `SAVED` como revisado.
- Rate limit em login, cadastro, transcricao, geracao de nota e exportacao.
- Cadastro publico bloqueado por padrao para piloto fechado via `ALLOW_PUBLIC_REGISTRATION=false` e convite opcional `PILOT_INVITE_CODE`.
- Job de retencao em `npm run retention:apply`, com modo seguro `npm run retention:apply -- --dry-run`.
- Testes unitarios para schemas Zod, pipeline clinico, status, permissao, billing, exportacao, FHIR e sanitizacao de logs.
- Testes de API com mocks para consentimento, transcricao, geracao de nota, edicao/revisao, exclusao e exportacao.
- Testes de IA com OpenAI mockado para resposta valida, resposta incompleta, baixa confianca e falha do provedor.
- Dockerfile e Docker Compose com PostgreSQL e app.
- Checklists de deploy, producao, LGPD, seguranca e clinico.
- Pacotes formais para revisao medica, revisao LGPD/RIPD e piloto fechado em `docs/MEDICAL_REVIEW_PACKET.md`, `docs/LGPD_RIPD_PACKET.md` e `docs/PILOT_RUNBOOK.md`.

## Validacao executada

- `npm install`: concluido, dependencias atualizadas, 0 vulnerabilidades reportadas.
- `npm run validate:env`: aprovado para ambiente local.
- `npm run typecheck`: aprovado.
- `npm run test`: aprovado com 22 arquivos de teste e 62 testes.
- `npm run build`: aprovado.
- `npx prisma migrate status`: banco em dia com as migrations.
- `npx prisma migrate dev`: sem mudanca pendente de schema.
- `docker compose config`: configuracao valida.

Observacao: `npm run validate:env -- --production` bloqueou o `.env` local por pendencias reais de producao: `STRIPE_WEBHOOK_SECRET` ausente, `APP_URL` sem HTTPS, `STRIPE_SECRET_KEY` de teste e Stripe Price IDs configurados como Product IDs. Esse bloqueio e esperado para impedir deploy de producao com configuracao incompleta.

## Validacao externa pendente

- Stripe CLI nao esta instalado ou nao esta no PATH deste Windows; o teste real de webhook com `stripe listen` nao foi executado.
- Revisao medica dos templates/prompts exige medico revisor humano; pacote criado em `docs/MEDICAL_REVIEW_PACKET.md`.
- Revisao juridica LGPD/RIPD exige juridico/DPO; pacote criado em `docs/LGPD_RIPD_PACKET.md`.
- Piloto fechado exige ambiente HTTPS e usuarios reais; runbook criado em `docs/PILOT_RUNBOOK.md`.

## Riscos conhecidos

- O MVP usa JWT proprio em cookie; para producao clinica, avaliar Auth.js completo, MFA e SSO.
- Rate limit atual e em memoria, suficiente para MVP/homologacao. Para escala horizontal, trocar por Redis ou servico gerenciado.
- O Compose e adequado para ambiente local/homologacao, nao substitui orquestracao e secret manager de producao.
- Templates e prompts precisam de validacao clinica formal por especialidade.
- Nao ha servidor FHIR real integrado; existe apenas mapper de preview.
- Retencao automatica existe via script, mas em producao deve rodar por agendador confiavel com alerta de falha.

## Proximos passos

- Adicionar testes E2E com navegador para fluxo completo medico-paciente-exportacao.
- Adicionar CSRF dedicado e MFA.
- Adicionar observabilidade com traces, metricas de custo de IA e alertas de webhook Stripe.
- Revisar contrato, termo de consentimento e DPIA/RIPD com juristas e DPO.
