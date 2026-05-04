# Auditoria geral - Anamnese IA Pro

Data: 2026-05-02

## Escopo

Auditoria tecnica, clinica, seguranca, LGPD, produto SaaS, Stripe e prontidao de producao do projeto `Anamnese IA Pro`.

## Resultado executivo

O projeto esta tecnicamente consistente para um MVP local: tipagem, testes, build e simulacao de retencao passaram. A arquitetura principal esta bem encaminhada: isolamento por medico/organizacao, consentimento, criptografia, auditoria, guardrails clinicos, plano SaaS, exportacao e pipeline clinico existem.

Ainda nao esta pronto para piloto comercial com pagamentos reais. Os bloqueios principais sao configuracao Stripe/ambiente de producao, rota de auditoria que altera estado por evento vindo do cliente, consentimento recusado criando consulta faturavel e falta de restricao administrativa no billing da organizacao.

## Validacoes executadas

- `npm run validate:env`: passou.
- `npm run validate:env -- --production`: bloqueou corretamente.
- `npm run typecheck`: passou.
- `npm run test`: passou, 22 arquivos e 62 testes.
- `npm run retention:apply -- --dry-run`: passou, 0 registros a redigir.
- `npm run build`: passou.
- `stripe --version`: falhou; o Stripe CLI ainda nao esta visivel no PATH desta sessao.

## Bloqueios de producao

- `STRIPE_WEBHOOK_SECRET` ausente.
- `APP_URL` precisa usar HTTPS em producao.
- `STRIPE_SECRET_KEY` atual nao e live.
- `STRIPE_PRICE_PRO_MONTHLY` e `STRIPE_PRICE_CLINIC_MONTHLY` estao fora do formato `price_...`.
- Stripe CLI instalado pelo usuario ainda nao esta acessivel via `stripe` no PowerShell atual.

## Achados principais

### P1 - Rota de auditoria permite marcar consulta como exportada sem exportacao real

Arquivo: `src/app/api/audit/route.ts:102`

A rota `/api/audit` aceita `CONSULTATION_EXPORTED` do cliente e, com base nisso, atualiza a consulta para `EXPORTED`, define `exportedAt` e registra uso faturavel. Isso contorna a rota real de exportacao, nao garante que um arquivo foi gerado, nao aplica o mesmo bloqueio de revisao para PDF e pode corromper status, auditoria e billing.

Correcao recomendada: remover `CONSULTATION_EXPORTED` da rota generica de auditoria. Apenas `/api/consultations/[id]/export` deve atualizar status/exportedAt e registrar uso de exportacao.

### P1 - Consentimento recusado cria consulta, paciente e uso faturavel

Arquivo: `src/app/api/consultations/consent/route.ts:104`

Quando `accepted=false`, o sistema ainda cria paciente, consulta, dados iniciais criptografados, auditorias e registra uso de consulta em `recordBillableUsage`. Para LGPD e produto, uma recusa deve ser minimizada: registrar apenas o evento necessario de recusa, sem abrir consulta clinica faturavel nem persistir dados clinicos desnecessarios.

Correcao recomendada: para recusa, criar apenas registro/auditoria minima de consentimento recusado, sem `Consultation`, sem `Patient` completo e sem consumo de limite mensal.

### P1 - Qualquer medico autenticado pode iniciar checkout/portal da organizacao

Arquivos: `src/app/api/billing/checkout/route.ts:21`, `src/app/api/billing/portal/route.ts:17`

As rotas de billing exigem sessao, mas nao exigem papel administrativo. Em uma clinica com multiplos medicos, qualquer usuario pode iniciar upgrade ou abrir o portal de cobranca da organizacao.

Correcao recomendada: restringir checkout e portal a `CLINIC_ADMIN` ou ao dono da organizacao. Para plano individual, manter permissao apenas quando a organizacao tiver um unico usuario/dono.

### P1 - Webhook Stripe converte Price ID desconhecido em plano Free silenciosamente

Arquivo: `src/services/billing.service.ts:148`

`getPlanByStripePriceId` retorna o plano Free quando recebe um `priceId` desconhecido. Isso evita liberar recurso indevido, mas esconde erro operacional critico: uma assinatura paga ativa com Price ID incorreto pode virar Free sem alerta claro.

Correcao recomendada: para `priceId` desconhecido em webhook pago, falhar o processamento, registrar auditoria/alerta operacional e nao atualizar assinatura para Free silenciosamente.

### P2 - CSP de producao ainda permite `unsafe-inline` e `unsafe-eval`

Arquivo: `next.config.ts:24`

A politica atual facilita desenvolvimento, mas e fraca para dados clinicos sensiveis. `unsafe-eval` e `unsafe-inline` ampliam impacto de XSS.

Correcao recomendada: criar CSP separada para producao, remover `unsafe-eval`, migrar inline scripts/estilos para nonce/hash quando viavel e validar com navegador.

### P2 - Docker Compose contem defaults perigosos se copiados para producao

Arquivo: `docker-compose.yml:31`

O compose usa senha padrao do PostgreSQL, segredos default, chave de criptografia default e `APP_URL` HTTP. Embora util para local, e arriscado para deploy manual.

Correcao recomendada: manter `docker-compose.yml` como local e criar `docker-compose.prod.example.yml` sem defaults sensiveis, usando variaveis obrigatorias.

### P2 - Stripe CLI nao esta no PATH da sessao atual

Comando `stripe --version` falhou. O teste real de webhook continua bloqueado ate o executavel estar acessivel no PowerShell usado pelo Codex.

Correcao recomendada: localizar `stripe.exe`, adicionar a pasta ao PATH do usuario/sistema, reiniciar o terminal/Codex e validar com `stripe --version`.

## Pontos fortes

- Testes unitarios e de rotas ja cobrem partes importantes.
- Build e typecheck passam.
- Exportacao PDF bloqueia antes de revisao medica na rota real.
- Guardrail clinico existe e normaliza acentos antes de comparar padroes.
- Dados sensiveis principais sao criptografados em repouso.
- Retencao tem modo dry-run.
- Cadastro publico esta bloqueado por padrao quando `ALLOW_PUBLIC_REGISTRATION` nao esta habilitado.
- Validacao de producao bloqueia corretamente configuracao incompleta.

## Proximos passos

1. Corrigir rota `/api/audit` para nao alterar status/exportacao/billing.
2. Corrigir fluxo de consentimento recusado para nao criar consulta faturavel.
3. Restringir rotas de billing a administrador/dono da organizacao.
4. Alterar webhook Stripe para falhar com Price ID desconhecido e gerar alerta operacional.
5. Colocar Stripe CLI no PATH e rodar teste real de webhook.
6. Criar Price IDs reais `price_...` no Stripe e atualizar `.env`.
7. Preencher `STRIPE_WEBHOOK_SECRET` real obtido via `stripe listen`.
8. Configurar `APP_URL` HTTPS no ambiente alvo.
9. Separar compose local de compose de producao.
10. Endurecer CSP de producao.
11. Reexecutar `npm run validate:env -- --production`, testes e build.
12. Fazer revisao medica formal dos templates/prompts.
13. Fazer revisao juridica LGPD/RIPD.
14. Rodar piloto fechado com 2-3 medicos, sem cadastro publico, com HTTPS e logs monitorados.

