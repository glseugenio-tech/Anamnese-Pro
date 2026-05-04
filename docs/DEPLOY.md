# Deploy do Anamnese IA Pro

Status: 2026-05-02.

## Pre-requisitos

- Node.js 22 ou imagem Docker equivalente.
- PostgreSQL 16+.
- Banco com backup criptografado.
- HTTPS na borda, com proxy reverso confiavel.
- Segredos fora do repositorio, idealmente em secret manager.

## Variaveis obrigatorias

Para producao, valide:

```bash
npm run validate:env -- --production
```

Obrigatorias:

- `DATABASE_URL`
- `NEXTAUTH_SECRET` ou `AUTH_SECRET`, com pelo menos 32 caracteres
- `OPENAI_API_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `ENCRYPTION_KEY` ou `DATA_ENCRYPTION_KEY`, 32 bytes em base64
- `APP_URL` com HTTPS

Em producao, `STRIPE_SECRET_KEY` deve ser `sk_live_...` e os planos devem usar Stripe Price IDs `price_...`, nao Product IDs `prod_...`.

## Deploy com Node

```bash
npm install
npm run validate:env -- --production
npx prisma migrate deploy
npm run build
npm run start
```

Agende a retencao em um job externo, por exemplo cron, GitHub Actions self-hosted, Render Cron, Railway cron ou scheduler equivalente:

```bash
npm run retention:apply
```

Antes de ativar em dados reais, valide sem alterar dados:

```bash
npm run retention:apply -- --dry-run
```

## Deploy local com Docker Compose

```bash
docker compose up --build
```

O Compose sobe PostgreSQL e app na porta 3000. Para uso real, substitua todos os placeholders de segredo por valores gerados fora do repositorio.

## Piloto fechado

Para ambiente de piloto sem cadastro publico:

```env
ALLOW_PUBLIC_REGISTRATION="false"
PILOT_INVITE_CODE="codigo-forte-entregue-manualmente"
```

Sem `PILOT_INVITE_CODE`, a rota de cadastro fica bloqueada por padrao quando `ALLOW_PUBLIC_REGISTRATION=false`.

Para piloto com 2 a 3 medicos, crie os usuarios previamente por seed/admin controlado ou entregue um convite unico por medico. Nao publique link de cadastro aberto.

## Banco de dados

Em producao use:

```bash
npx prisma migrate deploy
```

Use `npx prisma migrate dev` somente em desenvolvimento.

## Stripe

Configure os price IDs reais:

- `STRIPE_PRICE_PRO_MONTHLY`
- `STRIPE_PRICE_CLINIC_MONTHLY`

Configure o webhook:

```text
POST https://seu-dominio.com/api/stripe/webhook
```

Teste local com Stripe CLI:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copie o `whsec_...` retornado para `STRIPE_WEBHOOK_SECRET` e acione eventos de teste com:

```bash
stripe trigger checkout.session.completed
stripe trigger invoice.paid
stripe trigger invoice.payment_failed
```

Eventos esperados:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.payment_failed`
- `invoice.paid`

## OpenAI

Rotas que dependem de OpenAI:

- `POST /api/transcribe`
- `POST /api/generate-note`

Garanta monitoramento de erro, custo, latencia e volume por organizacao.
