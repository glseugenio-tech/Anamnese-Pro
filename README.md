# Anamnese Pro

MVP funcional para médicos cadastrarem consultas, registrarem consentimento, gravarem ou enviarem áudio, transcreverem o relato do paciente e gerarem uma nota clínica SOAP revisável e exportável.

## Estrutura de Pastas

```text
src/app
  api/auth/login          # login
  api/auth/register       # cadastro do médico
  api/auth/logout         # logout
  api/consultations       # proteção para criação sem consentimento
  api/consultations/[id]  # salvar/revisar/excluir consulta
  api/consultations/[id]/structured-data # JSON clínico estruturado Nível 2
  api/consultations/[id]/export/copy-text|txt|pdf|json
  api/consultations/[id]/esus-preview
  api/consultations/[id]/fhir-preview
  api/consultations/consent
  api/transcribe          # transcrição + metadados de áudio
  api/generate-note       # geração da nota SOAP + pipeline clínico estruturado
  api/audit               # eventos críticos client-side
  api/privacy-settings    # retenção
  api/billing/checkout    # Stripe Checkout para upgrade
  api/billing/portal      # Stripe Customer Portal
  api/pilot/onboarding    # onboarding do medico no piloto
  api/admin/pilot/report  # relatorio administrativo do piloto
  api/stripe/webhook      # webhooks Stripe
  admin/pilot             # dashboard administrativo do piloto
  dashboard
  onboarding
  pricing
  billing
  login
  register
  consultations/new
  consultations/[id]
  consultations/[id]/pipeline
  settings/privacy
src/components            # componentes principais
src/lib                   # schemas Zod, auth, sessão, Prisma, criptografia e regras clínicas
src/lib/clinical-structured # schema clinical_structured_v1
src/lib/integrations      # previews e-SUS/LEDI/FHIR sem envio oficial
src/lib/clinical-templates/templates.ts # templates por especialidade e queixa comum
src/services              # IA, transcrição, auditoria, exportação, dados estruturados e billing futuro
prisma                    # schema, migrations e seed
```

## Stack

- Next.js App Router, React e TypeScript
- Tailwind CSS
- PostgreSQL
- Prisma ORM
- Autenticação segura com JWT em cookie `HttpOnly` (alternativa simples e pronta para troca por Auth.js)
- OpenAI API
- Zod
- React Hook Form
- jsPDF
- Vitest

## Banco de Dados

Models principais em `prisma/schema.prisma`:

- `Organization`: isolamento SaaS por organização.
- `User`: médico autenticado.
- `Patient`: paciente vinculado ao médico/organização.
- `Consultation`: consulta, status e dados clínicos criptografados.
- `AudioFile`: metadados do áudio, sem persistir arquivo bruto quando retenção está desativada.
- `Transcript`: versão original e versão editada da transcrição.
- `ClinicalNote`: nota SOAP gerada/revisada.
- `ClinicalPipelineRun`: etapas estruturadas da IA, com transcrição, entidades, SOAP, lacunas e perguntas criptografadas.
- `ClinicalStructuredData`: JSON clínico `clinical_structured_v1`, previews e-SUS/FHIR, status de validação e revisão.
- `ClinicalStructuredDataVersion`: histórico de versões editadas ou regeradas do JSON estruturado.
- `ClinicalExport`: registro de exportações Nível 2 por tipo, status, consulta, usuário e organização.
- `Consent`: consentimento LGPD da consulta com aceite/recusa, versão do termo, IP e user agent.
- `AuditLog`: logs de auditoria com usuário, organização, entidade, metadados mascarados, IP e user agent.
- `Plan`: planos Free, Pro e Clínica, limites e recursos liberados.
- `Subscription`: assinatura da organização sincronizada por Stripe.
- `UsageRecord`: uso mensal por recurso, médico, organização e consulta.
- `OrganizationMember`: vínculo de médicos e administradores com a organização.
- `PilotOnboarding`: perfil do medico convidado para piloto, CRM, especialidade, volume e dor de documentacao.
- `ConsultationFeedback`: avaliacao estruturada apos a consulta, utilidade, fidelidade SOAP, erro percebido e nota 0 a 10.

Status da consulta:

- `DRAFT` = rascunho
- `TRANSCRIBED` = transcrita
- `NOTE_GENERATED` = nota_gerada
- `REVIEWED` = revisada
- `EXPORTED` = exportada

`SAVED` foi mantido no enum por compatibilidade com migrations anteriores.

## Funcionalidades do MVP

- Cadastro e login do médico.
- Sessão protegida.
- Médico acessa apenas as próprias consultas; admin/clinica fica limitado à própria organização.
- Dashboard com consultas recentes, filtros e botão “Nova consulta”.
- Nova consulta com nome, idade, sexo, especialidade e queixa inicial opcional.
- Consentimento obrigatório antes de gravação, upload, transcrição ou uso de IA.
- Consentimento com finalidade, uso de IA, revisão obrigatória, aceitar/recusar, nome do paciente/responsável, CPF opcional e relação do responsável.
- Gravação com iniciar, pausar e finalizar.
- Upload alternativo de áudio.
- Exibição de duração da gravação.
- Persistência de metadados do áudio em `AudioFile`.
- Transcrição via OpenAI.
- Exibição da transcrição original e da versão editável.
- Geração de nota SOAP:
  - S: Subjetivo / HDA
  - O: Objetivo somente quando houver dados relatados
  - A: Avaliação provisória, sem diagnóstico definitivo
  - P: Plano como rascunho para revisão médica
- Pipeline clínico estruturado com:
  - transcrição bruta e metadados
  - limpeza sem alterar sentido
  - extração de entidades clínicas com fonte, confiança e necessidade de revisão
  - organização clínica
  - SOAP seguro
  - checklist de lacunas
  - perguntas complementares por prioridade
- Tela `/consultations/[id]/pipeline` para auditar as etapas da IA.
- Templates clínicos por especialidade com anamnese, campos sugeridos, perguntas, red flags, lacunas, SOAP adaptado e checklist antes de revisar.
- Perguntas específicas por queixa principal para cardiologia, urgência/emergência, ginecologia/obstetrícia, pediatria e psiquiatria.
- Revisão obrigatória antes de salvar como revisada.
- PDF bloqueado até revisão médica.
- TXT permitido como rascunho com a marca textual:
  `Rascunho gerado por IA — revisão médica obrigatória`
- Copiar nota para área de transferência.
- Exportação TXT/PDF/JSON.
- Exportação estruturada Nível 2 em JSON clínico validado por Zod.
- Texto formatado para cópia manual no e-SUS/PEC, sem envio automático.
- Preview preparatório e-SUS/LEDI e FHIR, sem integração oficial ou submissão externa.
- Edição e revisão profissional obrigatória dos dados estruturados antes de uso final.
- Soft delete de consulta para uso clínico e hard delete restrito a admin com confirmação explícita.
- Exclusão separada de áudio/metadados de áudio sem apagar a nota clínica.
- Logs de auditoria para eventos críticos.

## Planos, Cobrança e Stripe

Planos iniciais:

- Free: 5 consultas/mês, exportação TXT, sem PDF, sem templates avançados, sem upload de áudio e sem histórico completo acima de 30 dias.
- Pro: R$99/mês, consultas ilimitadas com política de uso justo, PDF, templates por especialidade, histórico completo e upload de áudio.
- Clínica: R$299/mês, múltiplos médicos, dashboard da clínica, gestão de equipe, auditoria por organização e templates compartilhados.

Telas:

- `/pricing`: seleção de planos e upgrade via Stripe Checkout.
- `/billing`: plano atual, status da assinatura, uso mensal, limites, recursos liberados e botão “Gerenciar assinatura”.
- `/dashboard`: card de assinatura com uso mensal e aviso de proximidade do limite.

Rotas Stripe:

- `POST /api/billing/checkout`: cria Stripe Customer quando necessário e inicia Checkout Session em modo `subscription`.
- `POST /api/billing/portal`: abre Stripe Customer Portal para cancelamento, troca de plano e dados de cobrança.
- `POST /api/stripe/webhook`: valida `STRIPE_WEBHOOK_SECRET` e processa eventos de assinatura/fatura.

Webhooks tratados:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.payment_failed`
- `invoice.paid`

Controles aplicados no backend:

- Bloqueio de nova consulta no Free após 5 consultas no mês.
- Bloqueio de exportação PDF no Free.
- Bloqueio de exportação JSON no Free.
- Bloqueio de templates por especialidade no Free.
- Bloqueio de upload de áudio no Free.
- O plano nunca é aceito do cliente como fonte de verdade; o backend lê `Subscription`, `Plan` e webhooks Stripe.

## Dashboard e Gestão de Consultas

As telas operacionais ficam protegidas por sessão e usam escopo por médico/organização em todas as consultas sensíveis:

- `/dashboard`: visão executiva com consultas recentes, busca, filtros por data/especialidade/status e métricas de consultas do mês, notas revisadas, notas exportadas, tempo médio de gravação, tempo estimado economizado, lacunas críticas e revisões pendentes.
- `/consultations`: tabela completa com paciente, data, especialidade, queixa principal, status, duração do áudio, última atualização e ações. Inclui filtros por paciente, data, especialidade, status, red flags e pendência de revisão.
- `/consultations/[id]`: detalhe clínico com dados do paciente, consentimento, transcrição, entidades clínicas, nota SOAP editável, lacunas, perguntas sugeridas, histórico de auditoria e exportações.

Componentes principais do dashboard:

- `ConsultationTable`
- `ConsultationStatusBadge`
- `ClinicalNoteEditor`
- `MissingDataChecklist`
- `RedFlagAlert`
- `PatientSummaryCard`
- `AuditTimeline`
- `ExportButtons`
- `StructuredDataPanel`
- `ClinicalStructuredViewer`
- `ClinicalStructuredEditor`
- `StructuredExportButtons`
- `EsusCopyBox`
- `MetricsCard`

## Pipeline Clínico Estruturado

O fluxo de IA usa prompts internos versionados em `src/lib/clinical-ai-prompts.ts` e schemas Zod em `src/lib/clinical-pipeline-schemas.ts`.

Etapas:

1. Transcrição bruta: `transcript_raw`, idioma, duração, segmentos de fala e confiança quando disponíveis.
2. Limpeza da transcrição: pontuação e quebras de frase sem alterar sentido clínico.
3. Extração de entidades: queixa principal, início, duração, localização, intensidade, fatores, sintomas, antecedentes, alergias, medicamentos, hábitos, exames, condutas, red flags e contexto psicossocial.
4. Organização clínica: identificação, queixa, HDA, revisão direcionada, antecedentes, medicamentos, alergias, hábitos, exame objetivo relatado, exames prévios e lacunas.
5. Nota SOAP: avaliação sempre provisória e plano apenas como rascunho para revisão médica.
6. Lacunas: dado faltante, relevância clínica, pergunta sugerida e prioridade.
7. Perguntas complementares: agrupadas por prioridade.

Cada execução fica em `ClinicalPipelineRun` com dados sensíveis criptografados em repouso e pode ser vista em `/consultations/[id]/pipeline`.

## Nível 2 — Exportação estruturada para uso com e-SUS/PEC

O Nível 2 cria uma camada anterior ao prontuário oficial. Ele transforma a transcrição e a nota SOAP em um JSON clínico padronizado, editável, auditável e exportável. O objetivo é organizar a documentação para revisão e inserção manual pelo profissional.

O que faz:

- gera `clinical_structured_v1` validado por Zod;
- permite editar queixa, HDA, SOAP e o JSON completo;
- marca baixa confiança e lacunas clínicas para revisão;
- gera texto para copiar manualmente no e-SUS/PEC;
- exporta TXT, PDF e JSON;
- gera preview e-SUS/LEDI e preview FHIR para preparação futura;
- registra auditoria sem transcrição completa, SOAP completo ou dados sensíveis desnecessários.

O que não faz:

- não envia dados automaticamente ao e-SUS APS;
- não promete integração oficial;
- não substitui o PEC/e-SUS;
- não cria automação de transmissão;
- não transforma o preview em prontuário oficial.

Fluxo de uso:

1. Abra `/consultations/[id]`.
2. Na seção "Exportação estruturada", clique em "Gerar dados estruturados".
3. Revise identificação, queixa, HDA, sintomas, lacunas, red flags, SOAP e texto para e-SUS.
4. Edite o conteúdo quando necessário.
5. Clique em "Marcar dados estruturados como revisados" apenas após revisão profissional.
6. Use "Copiar texto", "TXT", "PDF", "JSON", "Preview e-SUS" ou "Preview FHIR".

Endpoints:

- `POST /api/consultations/[id]/structured-data/generate`
- `GET /api/consultations/[id]/structured-data`
- `PATCH /api/consultations/[id]/structured-data`
- `POST /api/consultations/[id]/structured-data/review`
- `GET /api/consultations/[id]/export/copy-text`
- `GET /api/consultations/[id]/export/txt`
- `GET /api/consultations/[id]/export/pdf`
- `GET /api/consultations/[id]/export/json`
- `GET /api/consultations/[id]/esus-preview`
- `GET /api/consultations/[id]/fhir-preview`

Exemplo reduzido de JSON:

```json
{
  "format": "clinical_structured_v1",
  "draft": true,
  "generated_by": "Anamnese Pro",
  "review_status": "physician_review_required",
  "data": {
    "schema_version": "clinical_structured_v1",
    "document_type": "anamnese_ai_assisted",
    "review": {
      "ai_generated": true,
      "requires_physician_review": true,
      "reviewed_by_physician": false
    }
  }
}
```

Exemplo de texto copiável:

```text
QUEIXA PRINCIPAL:
Dor abdominal

HISTÓRIA DA DOENÇA ATUAL:
Paciente relata dor abdominal há dois dias.

AVISO:
Documento gerado com apoio de IA e sujeito à revisão obrigatória do profissional de saúde.
```

Cuidados LGPD e segurança:

- consentimento aceito é exigido antes de gerar a exportação estruturada;
- todas as queries usam `organizationId` e, para médicos, `doctorId`;
- `ClinicalStructuredData` salva apenas um resumo público mínimo em claro e guarda o payload clínico completo criptografado em `encryptedClinicalPayload`;
- antes de gravar `dataJson`, `publicSummaryJson`, `ClinicalStructuredDataVersion.dataJson`, `ClinicalExport.metadata` ou `AuditLog.metadata`, o sistema bloqueia chaves/termos clínicos sensíveis como `soap`, `source_quote`, `copy_to_esus_text`, sintomas, medicamentos, alergias, antecedentes e transcrição;
- `ClinicalStructuredDataVersion` também usa versão pública minimizada e payload criptografado para histórico;
- `esusPreviewJson` e `fhirPreviewJson` permanecem apenas por compatibilidade e são mantidos `null`; previews e-SUS/FHIR são gerados sob demanda a partir do payload descriptografado e saneado;
- `source_quote` é limitado para evitar cópia extensa da transcrição, e a transcrição completa não é duplicada no JSON estruturado;
- `ClinicalExport` e `AuditLog` registram ação, entidade, status, rascunho/final e metadados mínimos;
- logs não devem receber transcrição, nota completa, CPF completo ou texto clínico bruto;
- CPF, CNS, CNES e conselho profissional não são inventados: quando ausentes, ficam como `não informado`;
- copy-text, TXT e JSON antes da revisão são exportados como `EXPORTED_DRAFT`;
- PDF final antes da revisão é bloqueado como `BLOCKED_REQUIRES_REVIEW`, ou deve ser solicitado explicitamente como rascunho marcado;
- ausência de dado estruturado em rota de exportação/preview registra `NOT_FOUND_STRUCTURED_DATA` com `errorCode=STRUCTURED_DATA_NOT_FOUND`;
- falhas de preview registram `PREVIEW_FAILED`;
- toda tentativa de exportação ou preview gera `ClinicalExport` e `AuditLog` sem conteúdo clínico sensível.

Backfill de registros históricos:

1. Garanta `ENCRYPTION_KEY` ou `DATA_ENCRYPTION_KEY` configurada com 32 bytes em base64.
2. Rode `npm run backfill:structured-encryption` para criptografar `ClinicalStructuredData.dataJson` antigo quando houver payload válido, minimizar dados em claro e marcar casos inseguros como `requires_regeneration`.
3. Rode as migrations Prisma normalmente.
4. Valide com `npx prisma validate`, `npm run typecheck` e `npm run test`.

A migration complementar limpa `esusPreviewJson`, `fhirPreviewJson`, minimiza `ClinicalStructuredDataVersion.dataJson` e atua como barreira de segurança caso algum `dataJson` histórico ainda contenha conteúdo clínico em claro.

Guard clínico do Nível 2:

- roda após a extração da IA, após o merge com defaults, antes de salvar e antes de exportar;
- também roda antes de previews e-SUS/FHIR;
- reescreve diagnóstico definitivo gerado por IA como hipótese a considerar;
- bloqueia prescrição autônoma em conteúdo não revisado;
- exportação final revisada com diagnóstico definitivo ou prescrição só é permitida com `physicianClinicalResponsibilityAccepted=true`;
- o aceite explícito registra `clinicalResponsibilityAttestationVersion`, `clinicalResponsibilityAttestedAt` e `clinicalResponsibilityAttestedById`;
- remove CPF, CNS, CNES, CRM, telefone ou data de nascimento que não estejam confirmados no contexto;
- destaca red flags como dor torácica com dispneia e sudorese, sem fechar diagnóstico nem prescrever;
- conteúdo final só é exportado como final quando `reviewed_by_physician=true`, com `reviewedAt` e `reviewedBy`.

Checklist para futura integração real LEDI/e-SUS:

- validar versão vigente do LEDI APS no município;
- validar campos obrigatórios do PEC/e-SUS usado no ambiente;
- validar autenticação, transmissão, certificados e infraestrutura;
- homologar com equipe técnica responsável;
- revisar governança clínica, LGPD, segurança, auditoria e plano de incidentes;
- criar integração real somente depois da homologação formal.

## Segurança, Privacidade e LGPD

Dados clínicos e identificadores pessoais são tratados como dados sensíveis. O MVP aplica controles mínimos para desenvolvimento e homologação:

- Consentimento: antes de gravar ou enviar áudio, a tela informa finalidade, uso da gravação para documentação clínica, apoio de IA, revisão médica obrigatória e permite aceitar ou recusar. O registro salva médico, consulta, paciente, aceite/recusa, versão do termo, data/hora, IP e user agent.
- Controle de acesso: rotas protegidas passam pelo middleware em `src/proxy.ts`; queries sensíveis usam escopo por `doctorId` para médicos e `organizationId` para administradores/clinica.
- Criptografia: campos clínicos e identificadores são criptografados em repouso com AES-256-GCM via `ENCRYPTION_KEY` ou `DATA_ENCRYPTION_KEY`. Secrets ficam em variáveis de ambiente.
- Logs: `AuditLog` registra login, logout, paciente, consulta, consentimento, gravação, upload, transcrição, nota, revisão, exportação, exclusão, retenção e privacidade. Metadados sensíveis são mascarados antes de persistir.
- Retenção: a tela `/settings/privacy` permite definir dias de retenção de transcrição, dias de retenção de áudio e exclusão do áudio após transcrição.
- Exclusão: exclusão comum é soft delete; hard delete exige perfil `CLINIC_ADMIN` e confirmação explícita. Áudio pode ser excluído separadamente da nota clínica.
- HTTPS-ready: `FORCE_HTTPS=true` força redirecionamento para HTTPS atrás de proxy que envia `x-forwarded-proto`.

## Aviso Clínico Obrigatório

Toda nota inclui:

```text
Documento gerado com apoio de IA e sujeito à revisão médica obrigatória. A ferramenta não substitui julgamento clínico, diagnóstico ou conduta médica.
```

## Variáveis de Ambiente

Crie `.env` a partir de `.env.example`:

```env
DATABASE_URL="postgresql://postgres:SENHA@localhost:5432/clinical_scribe?schema=public"
AUTH_SECRET="segredo-forte-com-pelo-menos-32-caracteres"
NEXTAUTH_SECRET="segredo-forte-com-pelo-menos-32-caracteres"
DATA_ENCRYPTION_KEY="32-bytes-em-base64"
ENCRYPTION_KEY="32-bytes-em-base64"
FORCE_HTTPS="false"
OPENAI_API_KEY="sk-..."
OPENAI_TRANSCRIPTION_MODEL="gpt-4o-mini-transcribe"
OPENAI_CLINICAL_MODEL="gpt-4o-mini"
APP_URL="http://localhost:3000"
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
STRIPE_PRICE_PRO_MONTHLY="price_..."
STRIPE_PRICE_CLINIC_MONTHLY="price_..."
ALLOW_PUBLIC_REGISTRATION="false"
PILOT_MODE="true"
PILOT_INVITE_CODE="codigo-convite-para-piloto-fechado"
```

Use `price_...` nos IDs dos planos Stripe. IDs `prod_...` sao Product IDs e fazem o checkout falhar.

Validar ambiente local:

```bash
npm run validate:env
```

Validar ambiente de produção:

```bash
npm run validate:env -- --production
```

Gerar `DATA_ENCRYPTION_KEY` no PowerShell:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
[Convert]::ToBase64String($bytes)
```

## Instalação Local

```bash
npm install
npm run prisma:migrate
npm run db:seed
npm run dev
```

Abra:

```text
http://localhost:3000
```

Usuários seed:

```text
Email: gsantoseugenio@gmail.com
Senha: 559125

Email: medico@example.com
Senha: medico123
```

## Migrações Prisma

Criar/aplicar migrations:

```bash
npm run prisma:migrate
```

Gerar Prisma Client:

```bash
npm run prisma:generate
```

Popular dados demo:

```bash
npm run db:seed
```

## Como Testar o Fluxo Principal

1. Acesse `/register` para criar um médico ou use o seed.
2. Faça login em `/login`.
3. No dashboard, clique em “Nova consulta”.
4. Informe paciente, idade, sexo, especialidade e queixa inicial.
5. Revise o termo, preencha responsável/CPF se aplicável e aceite ou recuse o consentimento.
6. Se aceito, grave áudio ou envie arquivo.
7. Revise a transcrição editável.
8. Gere SOAP.
9. Abra `Pipeline IA` na consulta para revisar entidades, lacunas e perguntas sugeridas.
10. Edite/valide a nota.
11. Marque a confirmação de revisão médica.
12. Salve como revisada.
13. Gere a exportação estruturada Nível 2 na tela da consulta.
14. Revise/edite o JSON clínico estruturado e marque como revisado.
15. Copie texto para e-SUS/PEC ou exporte TXT, PDF e JSON.
16. Abra os previews e-SUS/FHIR apenas para validação técnica futura, sem envio real.

Sem `OPENAI_API_KEY`, o fluxo de login/cadastro/dashboard funciona, mas transcrição e geração SOAP retornam erro de configuração.

Sem `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` e os price IDs, as telas de billing carregam, mas checkout, portal e webhooks reais retornam erro de configuração.

Para testar webhooks localmente com Stripe CLI:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Use o `whsec_...` retornado em `STRIPE_WEBHOOK_SECRET`.

## Modo Piloto

Ative o piloto fechado com:

```env
PILOT_MODE="true"
ALLOW_PUBLIC_REGISTRATION="false"
PILOT_INVITE_CODE="codigo-forte-entregue-manualmente"
```

Com `PILOT_MODE=true`, o sistema mostra o banner "Ambiente piloto — uso assistido e sujeito a revisão.", exige convite no cadastro e exige onboarding antes de liberar consulta, gravacao, transcricao, IA, exportacao e ajustes de privacidade.

Escopo aprovado do piloto documental controlado: `docs/PILOTO_DOCUMENTAL_CONTROLADO.md`.

Resumo operacional:

- uso exclusivo como ferramenta de documentacao clinica assistida por IA;
- permitido: transcricao, organizacao textual da anamnese, estruturacao documental, rascunho revisavel, exportacao documental, auditoria, logs e revisao profissional obrigatoria;
- proibido: diagnostico, hipotese diagnostica, prescricao, triagem, classificacao de risco, red flags como saida clinica, conduta terapeutica, recomendacao de exames, encaminhamento, prognostico e orientacao direta ao paciente;
- acesso restrito a medicos/profissionais autorizados, treinados e convidados;
- pacientes, publico geral e profissionais sem treinamento nao devem usar o sistema.

### Como convidar medicos

1. Defina um `PILOT_INVITE_CODE` forte e compartilhe manualmente com cada medico aprovado.
2. O medico cria conta em `/register` usando o codigo de convite.
3. Apos login, o medico e direcionado para `/onboarding`.
4. O onboarding coleta nome, CRM, especialidade, tipo de atendimento, volume medio de consultas, dor principal com documentacao e modelo preferido de nota.
5. Apenas usuarios com papel `DOCTOR` ou `CLINIC_ADMIN` conseguem autenticar; o fluxo nao foi desenhado para uso direto por paciente.

### Como coletar feedback

Depois de cada consulta, a tela `/consultations/[id]` exibe o bloco "Feedback do piloto" com:

- utilidade da transcricao
- fidelidade da nota SOAP ao relato
- invencao percebida de informacao
- economia de tempo
- campos faltantes
- adequacao da linguagem tecnica
- nota de utilidade de 0 a 10

Os dados ficam em `ConsultationFeedback` e cada envio registra `PILOT_FEEDBACK_SUBMITTED` em `AuditLog`.

### Dashboard e relatorio do piloto

Administradores `CLINIC_ADMIN` acessam `/admin/pilot` para acompanhar:

- medicos ativos
- consultas geradas
- taxa de revisao
- taxa de exportacao
- tempo medio de gravacao
- tempo medio ate nota gerada
- nota media de utilidade
- incidencia de erro percebido
- feedbacks criticos

O botao "Gerar relatorio" baixa um Markdown com uso total, economia de tempo estimada, principais queixas, principais especialidades, falhas clinicas percebidas, sugestoes dos medicos e decisao sugerida: continuar, ajustar ou pivotar.

### Como avaliar seguranca antes de producao

Antes de sair do piloto, confirme:

- nenhum paciente tem acesso direto ao sistema
- todos os medicos entraram por convite e completaram onboarding
- consentimento foi aceito antes de gravacao, upload, transcricao ou IA
- recusas de consentimento geram apenas logs, sem consulta billable
- exportacao so ocorre com aviso de revisao medica obrigatoria
- `AuditLog` cobre login, consentimento, gravacao, transcricao, nota, revisao, exportacao, feedback, exclusoes e relatorio
- feedbacks com invencao percebida, SOAP nao fiel ou nota baixa foram revisados clinicamente
- termos LGPD, base legal, retencao, backup, secrets, HTTPS, DPO/encarregado e resposta a incidente foram validados

## Retencao

Validar sem alterar dados:

```bash
npm run retention:apply -- --dry-run
```

Aplicar retencao configurada para audio/transcricao:

```bash
npm run retention:apply
```

Em producao, execute esse comando por agendador externo e monitore falhas.

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run validate:env
npm run check
npm run typecheck
npm run test
npm run prisma:generate
npm run prisma:migrate
npm run prisma:studio
npm run db:seed
npm run retention:apply
```

## Docker

Subir app e PostgreSQL localmente:

```bash
docker compose up --build
```

O Compose usa placeholders para IA, Stripe e segredos. Substitua por valores reais antes de homologação.

## Documentação de Produção

- `docs/DEPLOY.md`
- `docs/PRODUCTION_CHECKLIST.md`
- `docs/LGPD_CHECKLIST.md`
- `docs/SECURITY_CHECKLIST.md`
- `docs/CLINICAL_CHECKLIST.md`
- `docs/AUDIT_REPORT.md`
- `docs/MEDICAL_REVIEW_PACKET.md`
- `docs/LGPD_RIPD_PACKET.md`
- `docs/PILOT_RUNBOOK.md`

## Limitações Clínicas

- Não gera diagnóstico definitivo.
- Não prescreve autonomamente.
- Não inventa dados ausentes.
- Campos ausentes devem ser `nao informado`.
- Inferências devem ser marcadas como `inferência baseada no relato — revisar`.
- Perguntas complementares são sugestões para anamnese, não conclusões.
- O médico é responsável pela revisão final.

## Segurança e LGPD

O MVP inclui consentimento, criptografia em repouso, isolamento por médico/organização, auditoria, retenção configurável, soft delete, hard delete administrativo e exclusão separada de áudio. Antes de produção real, ainda são necessários:

- DPO/encarregado e revisão jurídica do termo.
- DPIA/RIPD quando aplicável.
- Políticas formais de base legal, retenção, atendimento de titulares e incidentes.
- Backups criptografados, rotação de chaves e cofre de secrets.
- MFA/SSO, CSRF dedicado, rate limit e monitoramento.
- Testes de autorização multiusuário/multiorganização.
- Revisão de infraestrutura, logs, observabilidade e contratos com suboperadores.
- Validação clínica e governança de prompts/modelos antes de uso assistencial real.
