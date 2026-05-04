> ARQUIVO HISTORICO - NAO USAR COMO ESCOPO DO PILOTO. O escopo vigente esta em `docs/PILOTO_DOCUMENTAL_CONTROLADO.md` e `docs/PILOT_RUNBOOK.md`. Funcionalidades de diagnostico, hipotese, prescricao, triagem, classificacao de risco, red flags, conduta, exame e encaminhamento estao proibidas no piloto documental controlado.

# Briefing analitico para ChatGPT - Anamnese IA Pro

Documento preparado em 2026-05-02 para dar contexto completo a outro ChatGPT sobre o que ja foi implementado no projeto Anamnese IA Pro, incluindo produto, arquitetura, prompts, fluxos clinicos, seguranca, piloto medico e pontos pendentes.

## Prompt sugerido para colar no ChatGPT

Voce vai atuar como consultor tecnico, clinico-regulatorio e de produto para o projeto Anamnese IA Pro. Leia todo o contexto abaixo antes de responder. O sistema e uma ferramenta SaaS para medicos no Brasil, que registra consentimento, grava ou recebe audio de consulta, transcreve o relato, gera uma nota SOAP revisavel, apresenta pipeline de IA auditavel, aplica templates por especialidade, controla planos/billing e possui modo piloto fechado para 3 a 10 medicos. A ferramenta nao promete diagnostico autonomo, nao prescreve autonomamente e exige revisao medica obrigatoria. Analise sempre com foco em seguranca clinica, LGPD, robustez tecnica, experiencia do medico e preparacao para piloto/producao.

## Resumo executivo

O Anamnese IA Pro e um MVP/SaaS healthtech para apoiar medicos na documentacao clinica. O fluxo principal e:

1. Medico autentica no sistema.
2. Medico registra dados iniciais do paciente e da consulta.
3. Medico registra consentimento LGPD antes de qualquer gravacao, upload, transcricao ou IA.
4. Medico grava audio ou envia arquivo.
5. Sistema transcreve o relato via OpenAI.
6. Sistema gera uma nota SOAP estruturada com pipeline clinico em varias etapas.
7. Medico revisa e edita transcricao, SOAP, lacunas e perguntas.
8. Medico confirma revisao obrigatoria.
9. Sistema permite exportacao TXT/PDF/JSON conforme plano e regras.
10. No modo piloto, medico envia feedback estruturado apos cada consulta.
11. Admin acompanha metricas do piloto e gera relatorio.

Premissa clinica central: a IA e apoio de documentacao, nao diagnostico autonomo, nao conduta autonoma, nao substitui julgamento clinico.

## Stack tecnico

- Next.js App Router.
- React.
- TypeScript.
- PostgreSQL.
- Prisma ORM, client gerado em `src/generated/prisma`.
- Zod para validacao.
- React Hook Form.
- OpenAI API para transcricao e pipeline clinico estruturado.
- jsPDF para exportacao PDF.
- Stripe para billing.
- Vitest para testes.
- Autenticacao propria com JWT em cookie HttpOnly.

Scripts principais:

- `npm run dev`
- `npm run build`
- `npm run typecheck`
- `npm run test`
- `npm run validate:env`
- `npm run prisma:generate`
- `npm run prisma:migrate`
- `npm run db:seed`
- `npm run retention:apply`

Validacao feita apos a ultima implementacao:

- `npm run validate:env`: passou.
- `npm run typecheck`: passou.
- `npm run test`: 22 arquivos, 63 testes passaram.
- `npm run build`: passou.
- `npx prisma migrate deploy`: aplicou migration do piloto.
- `npm run db:seed`: atualizou usuarios seed.

## Usuarios seed atuais

Admin/clinica:

```text
Email: gsantoseugenio@gmail.com
Senha: 559125
Role: CLINIC_ADMIN
```

Medico:

```text
Email: medico@example.com
Senha: medico123
Role: DOCTOR
```

## Variaveis de ambiente relevantes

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

Observacao: em producao, `APP_URL` deve usar HTTPS, segredos precisam ser fortes, Stripe deve usar `sk_live_...`, e ids de preco precisam comecar com `price_`, nao `prod_`.

## Estrutura de pastas importante

```text
src/app
  api/auth/login
  api/auth/register
  api/auth/logout
  api/consultations
  api/consultations/consent
  api/consultations/[id]
  api/consultations/[id]/audio
  api/consultations/[id]/export
  api/consultations/[id]/feedback
  api/consultations/[id]/fhir-preview
  api/transcribe
  api/generate-note
  api/audit
  api/privacy-settings
  api/billing/checkout
  api/billing/portal
  api/pilot/onboarding
  api/admin/pilot/report
  api/stripe/webhook
  dashboard
  consultations
  consultations/new
  consultations/[id]
  consultations/[id]/pipeline
  onboarding
  admin/pilot
  billing
  pricing
  login
  register
  settings/privacy

src/components
  AppHeader
  PilotBanner
  PilotOnboardingForm
  PilotFeedbackForm
  ConsultationWorkspace
  ClinicalNoteEditor
  ConsultationTable
  ConsultationStatusBadge
  ExportButtons
  AuditTimeline
  MissingDataChecklist
  PatientSummaryCard
  RedFlagAlert
  MetricsCard
  LoginForm
  RegisterForm
  BillingPlanCard
  BillingActionButton
  BillingStatusCard
  PrivacySettingsForm

src/lib
  auth
  session
  authorization
  access-rules
  audit
  env-validation
  env
  encryption
  privacy
  clinical-ai-prompts
  clinical-pipeline-schemas
  clinical-note
  clinical-safety
  clinical-templates
  billing/*

src/services
  transcription.service
  ai.service
  clinical-ai.service
  consultation-export.service
  export.service
  billing.service
  stripe.service
  stripe-webhook.service
  audit.service
  pilot.service

prisma
  schema.prisma
  migrations
  seed.ts
```

## Modelo de dados implementado

Principais entidades Prisma:

- `Organization`: tenant SaaS, isolamento por organizacao.
- `User`: usuario medico ou admin. Roles: `DOCTOR`, `CLINIC_ADMIN`.
- `OrganizationMember`: vinculo usuario-organizacao.
- `Patient`: paciente, dados criptografados.
- `Consultation`: consulta, status, dados clinicos e metadados.
- `Consent`: consentimento LGPD detalhado.
- `PatientConsent`: consentimento legado/compatibilidade.
- `AudioFile`: metadados do audio, sem armazenamento bruto no MVP.
- `Transcript`: transcricao original e editada.
- `ClinicalNote`: SOAP gerado/revisado.
- `ClinicalPipelineRun`: resultado completo do pipeline de IA.
- `AuditLog`: auditoria.
- `PrivacySettings`: retencao e politica de audio/transcricao por medico.
- `Plan`: planos Free/Pro/Clinic.
- `Subscription`: assinatura Stripe.
- `UsageRecord`: uso mensal por feature.
- `PilotOnboarding`: onboarding do medico no piloto.
- `ConsultationFeedback`: feedback estruturado apos consulta no piloto.

Status de consulta:

- `DRAFT`
- `SAVED` mantido por compatibilidade.
- `TRANSCRIBED`
- `NOTE_GENERATED`
- `REVIEWED`
- `EXPORTED`

## Controle de acesso

Autenticacao:

- Login em `POST /api/auth/login`.
- JWT assinado em cookie `clinical_ai_session`.
- Cookie HttpOnly, SameSite Lax, Secure em producao.
- Sessao expira em 8 horas.

Autorizacao:

- Medico `DOCTOR` ve apenas suas consultas.
- Admin `CLINIC_ADMIN` ve dados da propria organizacao.
- Rotas protegidas passam por `src/proxy.ts`.
- Middleware protege `/dashboard`, `/consultations`, `/settings`, `/admin`, `/onboarding` e `/api`, exceto login, register e webhook Stripe.

Funcoes relevantes:

- `requireDoctorSession()`: redireciona para login se nao autenticado.
- `getCurrentDoctorSession()`: le cookie, valida JWT e carrega usuario.
- `scopedConsultationWhere()`: aplica escopo medico/organizacao.
- `requirePilotOnboarding()`: em modo piloto exige onboarding nas telas.
- `requirePilotOnboardingForApi()`: em modo piloto bloqueia APIs sensiveis ate onboarding.
- `requirePilotAdmin()`: restringe dashboard admin do piloto.
- `requirePilotAdminForApi()`: restringe relatorio do piloto.

## Fluxo funcional principal

### Cadastro

Tela: `/register`.

Campos:

- nome do medico
- email profissional
- organizacao/consultorio
- codigo de convite
- senha

Regras:

- Se `PILOT_MODE=true` ou `ALLOW_PUBLIC_REGISTRATION=false`, exige `PILOT_INVITE_CODE`.
- Cadastro publico sem convite e bloqueado no piloto.
- Cria organizacao, usuario, privacy settings e organization member.

### Login

Tela: `/login`.

Campos:

- email profissional
- senha

Regras:

- Apenas roles `DOCTOR` ou `CLINIC_ADMIN` podem autenticar.
- Apos login, o usuario vai ao dashboard.
- Em modo piloto, qualquer tela operacional redireciona para `/onboarding` ate completar onboarding.

### Onboarding medico no piloto

Tela: `/onboarding`.

Campos:

- nome
- CRM
- especialidade
- tipo de atendimento
- volume medio de consultas por semana
- principal dor com documentacao clinica
- modelo preferido de nota

Persistencia:

- Tabela `PilotOnboarding`.
- Atualiza tambem `User.name`.
- Registra `PILOT_ONBOARDING_COMPLETED` em `AuditLog`.

### Nova consulta

Tela: `/consultations/new`.

Fluxo:

1. Medico preenche paciente, idade, sexo, especialidade, queixa inicial.
2. Tela exibe avisos clinicos obrigatorios.
3. Antes de gravar ou enviar audio, precisa registrar consentimento.

### Consentimento

Rota: `POST /api/consultations/consent`.

Campos:

- patientName
- patientCpf opcional
- responsibleName opcional
- responsibleRelation opcional
- patientAge
- patientSex
- chiefComplaint
- specialty
- accepted boolean

Regras:

- Consentimento aceito cria paciente, consulta, consent records, audit logs e uso billable.
- Consentimento recusado foi corrigido: agora nao cria paciente, nao cria consulta e nao gera uso billable. Apenas registra `CONSENT_RECORDED` e `CONSENT_DECLINED`.
- Consentimento e obrigatorio antes de transcricao, IA e salvamento.

### Gravacao e upload

Componente: `ConsultationWorkspace`.

Funcoes:

- iniciar gravacao
- pausar gravacao
- retomar gravacao
- finalizar gravacao
- enviar audio
- exibir duracao
- registrar eventos de auditoria
- bloquear audio sem consentimento

Regras:

- Upload de audio e feature paga, bloqueada no Free.
- Metadados do audio vao para `AudioFile`.
- MVP nao persiste arquivo bruto de audio.
- Retencao de audio depende de `PrivacySettings`.

### Transcricao

Rota: `POST /api/transcribe`.

Modelo padrao:

- `OPENAI_TRANSCRIPTION_MODEL` ou `gpt-4o-mini-transcribe`.

Funcoes:

- valida sessao
- exige onboarding no piloto
- aplica rate limit
- valida consultationId, duracao, fonte
- valida consentimento aceito
- bloqueia upload no Free
- limita audio a 25 MB
- chama `transcribeClinicalAudio`
- cria `AudioFile`
- cria/atualiza `Transcript`
- atualiza `Consultation` para `TRANSCRIBED`
- registra uso `TRANSCRIPTION`
- registra auditoria `TRANSCRIPTION_GENERATED`

### Geracao de nota SOAP

Rota: `POST /api/generate-note`.

Modelo padrao:

- `OPENAI_CLINICAL_MODEL` ou `gpt-4o-mini`.

Entrada:

- transcript
- patientName
- patientAge
- chiefComplaint
- consultationId
- specialty

Funcoes:

- valida sessao
- exige onboarding no piloto
- aplica rate limit
- valida template avancado por plano
- valida consentimento aceito
- chama `generateStructuredClinicalNote`
- roda pipeline clinico estruturado
- salva/atualiza `Transcript`
- salva/atualiza `ClinicalNote`
- salva/atualiza `ClinicalPipelineRun`
- atualiza `Consultation` para `NOTE_GENERATED`
- registra `NOTE_GENERATED`
- registra uso `CLINICAL_NOTE`
- aplica `assertClinicalNoteIsSafe`

### Revisao medica

Rota: `PUT /api/consultations/[id]`.

Regras:

- Exige consentimento aceito.
- Salva edicoes de transcricao e SOAP.
- Atualiza status para `REVIEWED`.
- Preenche `reviewedAt`.
- Atualiza `Patient`, `Transcript` e `ClinicalNote`.
- Registra `NOTE_EDITED`.
- Registra `NOTE_REVIEWED`.

### Exportacao

Rota: `POST /api/consultations/[id]/export`.

Formatos:

- `txt`
- `pdf`
- `json`
- `copy_soap`
- `copy_full`
- `copy_summary`

Regras:

- TXT permitido como rascunho.
- PDF exige plano pago e revisao medica.
- JSON exige plano pago.
- Copy gera texto para clipboard e registra auditoria.
- Exportacao real e centralizada em `consultation-export.service`.
- Endpoint generico `/api/audit` nao pode mais marcar consulta como exportada. Isso corrige risco de cliente manipular exportacao/uso.

Auditoria:

- `EXPORT_TXT`
- `EXPORT_PDF`
- `EXPORT_JSON`
- `COPY_TO_CLIPBOARD`
- `FHIR_PREVIEW_GENERATED`

### Pipeline IA auditavel

Tela: `/consultations/[id]/pipeline`.

Mostra:

- transcricao bruta
- idioma
- duracao
- confianca
- segmentos de fala
- transcricao limpa
- entidades extraidas
- organizacao clinica
- SOAP
- lacunas
- perguntas complementares
- prompt version e modelo

Objetivo: permitir auditoria do raciocinio documental da IA sem vender conclusao autonoma.

### Feedback estruturado do piloto

Componente: `PilotFeedbackForm`.

Tela: `/consultations/[id]`, apenas no modo piloto.

Perguntas:

- A transcricao foi util?
- A nota SOAP foi fiel ao relato?
- Houve invencao de informacao?
- Economizou tempo?
- Quais campos faltaram?
- A linguagem tecnica estava adequada?
- Nota de 0 a 10.
- Comentarios ou sugestoes.

Persistencia:

- `ConsultationFeedback`.
- Upsert por consultationId.
- Auditoria `PILOT_FEEDBACK_SUBMITTED`.

### Dashboard admin do piloto

Tela: `/admin/pilot`.

Acesso:

- Apenas `CLINIC_ADMIN`.
- Apenas com `PILOT_MODE=true`.

Metricas:

- medicos ativos
- medicos com onboarding
- consultas geradas
- taxa de revisao
- taxa de exportacao
- tempo medio de gravacao
- tempo medio ate nota gerada
- nota media de utilidade
- incidencia de erro percebido
- feedbacks criticos
- principais queixas
- principais especialidades

Feedback critico:

- hadHallucination true
- soapFaithful false
- usefulnessScore <= 6

### Relatorio do piloto

Rota: `GET /api/admin/pilot/report`.

Retorna Markdown com:

- uso total
- economia de tempo estimada
- principais queixas
- principais especialidades
- falhas clinicas percebidas
- principais dores de documentacao
- sugestoes dos medicos
- taxa de revisao
- taxa de exportacao
- tempo medio de gravacao
- tempo medio ate nota
- nota media de utilidade
- decisao sugerida: continuar, ajustar ou pivotar

Auditoria:

- `PILOT_REPORT_GENERATED`.

## Billing e planos

Planos:

Free:

- 5 consultas por mes.
- TXT.
- Historico 30 dias.
- Sem PDF.
- Sem JSON.
- Sem templates avancados.
- Sem upload de audio.

Pro:

- R$99/mes.
- Consultas ilimitadas com politica de uso justo.
- PDF, TXT e JSON.
- Templates por especialidade.
- Historico completo.
- Upload de audio.

Clinic:

- R$299/mes.
- Multiplos medicos.
- Dashboard clinica.
- Gestao de equipe.
- Auditoria por organizacao.
- Templates compartilhados.

Controles backend:

- `assertCanCreateConsultation`
- `assertFeatureAccess`
- `recordBillableUsage`
- `getOrganizationBillingStatus`
- `syncDefaultPlans`

Checkout e portal:

- `POST /api/billing/checkout`
- `POST /api/billing/portal`

Ultimo ajuste:

- Billing ficou restrito a `CLINIC_ADMIN`.

## Seguranca, privacidade e LGPD implementadas

Controles implementados:

- Consentimento antes de gravacao/upload/transcricao/IA.
- Consentimento salva versao do termo, IP e user agent.
- Recusa de consentimento nao gera consulta nem consumo.
- Criptografia AES-256-GCM em campos sensiveis.
- Isolamento por medico/organizacao.
- Soft delete de consulta.
- Hard delete apenas para `CLINIC_ADMIN` com confirmacao explicita.
- Exclusao separada de audio/metadados.
- Retencao configuravel em `/settings/privacy`.
- Script `retention:apply`.
- Logs de auditoria.
- Middleware com headers de seguranca.
- HTTPS forcavel por `FORCE_HTTPS=true`.
- Rate limit em rotas criticas.
- Validacao de ambiente.

Eventos de auditoria importantes:

- LOGIN
- LOGOUT
- LOGIN_FAILED
- PATIENT_CREATED
- CONSULTATION_CREATED
- RECORDING_STARTED
- RECORDING_FINISHED
- AUDIO_UPLOADED
- TRANSCRIPTION_GENERATED
- NOTE_GENERATED
- NOTE_EDITED
- NOTE_REVIEWED
- CONSULTATION_EXPORTED
- CONSULTATION_SOFT_DELETED
- CONSULTATION_HARD_DELETED
- AUDIO_DELETED
- CONSENT_RECORDED
- CONSENT_ACCEPTED
- CONSENT_DECLINED
- PRIVACY_SETTINGS_UPDATED
- RETENTION_APPLIED
- BILLING_* diversos
- EXPORT_TXT
- EXPORT_PDF
- EXPORT_JSON
- FHIR_PREVIEW_GENERATED
- COPY_TO_CLIPBOARD
- PILOT_ONBOARDING_COMPLETED
- PILOT_FEEDBACK_SUBMITTED
- PILOT_REPORT_GENERATED

## Avisos clinicos implementados

Aviso principal:

```text
Documento gerado com apoio de IA e sujeito a revisao medica obrigatoria. A ferramenta nao substitui julgamento clinico, diagnostico ou conduta medica.
```

Outros avisos:

```text
A ferramenta nao substitui julgamento clinico.
O medico e responsavel pela revisao final.
inferencia baseada no relato - revisar
```

Observacao tecnica: no codigo atual alguns textos aparecem com encoding quebrado em determinados arquivos, mas a intencao textual e essa.

## Prompts de IA implementados

Arquivo fonte: `src/lib/clinical-ai-prompts.ts`.

Versao atual:

```text
clinical-pipeline-v1-2026-05-01
```

### System prompt do pipeline

O system prompt orienta o modelo assim:

```text
Versao do prompt: clinical-pipeline-v1-2026-05-01.
Voce e um assistente clinico para medicos no Brasil.
Sua funcao e estruturar informacoes relatadas, sem substituir julgamento medico.
Nao invente dados ausentes.
Nao feche diagnostico definitivo.
Nao prescreva de forma autonoma.
Preserve incertezas do relato.
Quando algo estiver ausente, use nao informado e marque missing=true quando o schema permitir.
Qualquer inferencia deve ser explicitamente revisavel pelo medico.
Use portugues do Brasil.
```

### Prompt etapa 2 - limpeza de transcricao

```text
Etapa 2 - Limpeza da transcricao.
Corrija pontuacao e quebras de frase.
Nao altere sentido.
Nao remova informacoes clinicas.
Preserve incertezas.
Nao transforme linguagem leiga em diagnostico.
```

### Prompt etapa 3 - extracao de entidades clinicas

```text
Etapa 3 - Extracao de entidades clinicas.
Extraia apenas dados presentes na transcricao limpa.
Cada entidade deve conter value, source_quote, confidence, needs_review e missing.
Se o dado estiver ausente, use value='nao informado', source_quote='nao informado', confidence='baixa', needs_review=true, missing=true.
Nao interprete sintoma como diagnostico.
```

### Prompt etapa 4 - organizacao clinica

```text
Etapa 4 - Organizacao clinica.
Organize os dados extraidos em identificacao, queixa principal, HDA, revisao de sistemas direcionada, antecedentes, medicamentos, alergias, habitos, exame objetivo relatado, exames previos e lacunas.
Nao acrescente informacoes que nao estejam nos dados extraidos.
```

### Prompt etapa 5 - nota SOAP

```text
Etapa 5 - Nota SOAP.
Gere S, O, A e P.
Na secao A, nunca afirme diagnostico definitivo.
Use linguagem como: hipoteses a considerar, achados compativeis com, necessita avaliacao medica, avaliar possibilidade de.
Nunca comunique diagnostico ao paciente de forma autonoma.
Na secao P, escreva apenas rascunho para revisao medica.
Nao prescreva dose, medicamento ou conduta definitiva sem validacao.
Pode sugerir considerar avaliacao, solicitar revisao medica, checar sinais vitais ou complementar anamnese.
```

### Prompt etapa 6 - lacunas

```text
Etapa 6 - Lacunas.
Gere checklist de dados faltantes, relevancia clinica, pergunta sugerida e prioridade.
Priorize lacunas que possam mudar avaliacao de risco ou conduzir a necessidade de atendimento urgente.
```

### Prompt etapa 7 - perguntas complementares

```text
Etapa 7 - Perguntas complementares.
Gere perguntas objetivas para o medico fazer ao paciente.
Agrupe por prioridade alta, media e baixa.
Nao inclua conclusoes diagnosticas.
```

## Como o pipeline de IA funciona tecnicamente

Arquivo fonte: `src/services/clinical-ai.service.ts`.

Etapas:

1. `buildRawTranscriptionStage`
   - Monta objeto bruto com transcript_raw, idioma, duracao, segmentos e confianca.

2. `cleanTranscriptStage`
   - Chama OpenAI Responses API com structured output Zod.
   - Retorna `transcript_clean`.

3. `extractClinicalEntitiesStage`
   - Extrai entidades clinicas com valor, fonte, confianca, needs_review e missing.

4. `organizeClinicalDataStage`
   - Organiza entidades em estrutura de anamnese clinica.

5. `generateSoapStage`
   - Gera SOAP com linguagem segura.

6. `generateGapsStage`
   - Gera lacunas clinicas, relevancia, pergunta sugerida e prioridade.

7. `generateComplementaryQuestionsStage`
   - Gera perguntas complementares por prioridade.

8. `runClinicalAiPipeline`
   - Orquestra todas as etapas.
   - Valida o resultado final com `clinicalPipelineResultSchema`.

9. `pipelineSoapToClinicalNote`
   - Converte pipeline para `ClinicalNote`:
     - subjective
     - objective
     - assessment
     - plan
     - uncertainties
     - missingInformation
     - suggestedQuestions
     - missingDataChecklist

10. `generateStructuredClinicalNote`
   - Chama pipeline.
   - Normaliza nota.
   - Aplica aviso clinico.
   - Roda `assertClinicalNoteIsSafe`.

## Schemas estruturados do pipeline

Arquivo fonte: `src/lib/clinical-pipeline-schemas.ts`.

Principais schemas:

- `rawTranscriptionSchema`
- `transcriptCleaningSchema`
- `clinicalEntitySchema`
- `clinicalEntitiesSchema`
- `clinicalOrganizationSchema`
- `soapNotePipelineSchema`
- `clinicalGapSchema`
- `clinicalGapsSchema`
- `complementaryQuestionsSchema`
- `clinicalPipelineResultSchema`

Entidades clinicas extraidas:

- queixa_principal
- inicio
- duracao
- localizacao
- intensidade
- caracteristicas_dor_sintoma
- fatores_melhora
- fatores_piora
- sintomas_associados
- sintomas_negados_relevantes
- antecedentes_pessoais
- antecedentes_familiares
- alergias
- medicamentos_em_uso
- habitos
- sinais_vitais_mencionados
- exames_realizados
- condutas_ja_feitas
- red_flags
- contexto_psicossocial

Cada entidade possui:

- value
- source_quote
- confidence: alta, media, baixa
- needs_review
- missing

## Templates clinicos implementados

Arquivo fonte: `src/lib/clinical-templates/templates.ts`.

Especialidades:

- clinica_medica
- pediatria
- ginecologia_obstetricia
- ortopedia
- cardiologia
- psiquiatria
- dermatologia
- urgencia_emergencia

Cada template contem:

- nome da especialidade
- queixas comuns
- estrutura de anamnese
- campos obrigatorios sugeridos
- perguntas sugeridas
- red flags
- instrucoes SOAP
- checklist de lacunas
- checklist de revisao
- regras de seguranca
- templates por queixa especifica, quando aplicavel

Regras comuns de seguranca nos templates:

```text
A IA apenas sugere perguntas complementares.
A IA nao define conduta, diagnostico ou prescricao.
Red flags devem aparecer como 'avaliar urgencia', nao como diagnostico.
Informacoes ausentes devem ser destacadas como lacunas.
Toda nota exige revisao medica obrigatoria.
```

Queixas especificas implementadas com maior detalhe:

- Cardiologia:
  - dor toracica
  - palpitacoes
  - dispneia
  - sincope
  - edema

- Urgencia e emergencia:
  - dor toracica aguda
  - deficit neurologico
  - trauma
  - dispneia
  - dor abdominal aguda
  - febre com sinais de gravidade

- Ginecologia e obstetricia:
  - dor pelvica
  - sangramento vaginal
  - atraso menstrual
  - gestante com dor
  - perda de liquido
  - corrimento

- Pediatria:
  - febre
  - tosse
  - vomitos/diarreia
  - dificuldade respiratoria
  - irritabilidade
  - recusa alimentar

- Psiquiatria:
  - ansiedade
  - humor deprimido
  - ideacao suicida
  - insonia
  - uso de substancias

## UI implementada

Telas principais:

- `/login`
- `/register`
- `/dashboard`
- `/consultations`
- `/consultations/new`
- `/consultations/[id]`
- `/consultations/[id]/pipeline`
- `/settings/privacy`
- `/pricing`
- `/billing`
- `/onboarding`
- `/admin/pilot`

Componente central:

- `ConsultationWorkspace`: concentra consentimento, gravacao, upload, transcricao, SOAP, revisao, exportacao e exclusao.

Elementos de seguranca visiveis:

- banner de piloto
- avisos de revisao obrigatoria
- painel de consentimento
- confirmacao de revisao antes de salvar/exportar PDF
- red flags
- lacunas
- timeline de auditoria

## Modo piloto implementado

Flag:

```env
PILOT_MODE="true"
```

Comportamentos:

- Banner global: "Ambiente piloto - uso assistido e sujeito a revisao."
- Cadastro exige convite.
- Usuario precisa completar onboarding.
- Paciente nao usa diretamente o sistema.
- Apenas medico autenticado.
- Consentimento obrigatorio.
- Exportacao com aviso e regras.
- Logs completos.
- Feedback estruturado apos consulta.
- Dashboard admin do piloto.
- Relatorio do piloto.

Metricas do piloto:

- numero de medicos ativos
- numero de medicos com onboarding
- numero de consultas geradas
- taxa de revisao
- taxa de exportacao
- tempo medio de gravacao
- tempo medio ate nota gerada
- nota media de utilidade
- incidencia de erro percebido
- feedbacks criticos
- principais queixas
- principais especialidades
- dores de documentacao
- sugestoes dos medicos
- decisao sugerida: continuar, ajustar ou pivotar

Criterios da decisao sugerida no relatorio:

- Se consultas < 10 ou feedbacks < 5: ajustar.
- Se erro percebido >= 25% ou nota media < 6: pivotar.
- Se erro percebido >= 10% ou nota media < 8: ajustar.
- Caso contrario: continuar.

## FHIR preview

Rota:

- `GET /api/consultations/[id]/fhir-preview`

Funcao:

- Gera preview aproximado de bundle FHIR R4/R5.
- Registra `FHIR_PREVIEW_GENERATED`.
- Inclui aviso de que nao deve ser enviado a servidor clinico sem validacao tecnica e clinica.

## Retencao

Tela:

- `/settings/privacy`

Configuracoes:

- dias de retencao de transcricao
- dias de retencao de audio
- excluir audio apos transcricao

Script:

- `npm run retention:apply`
- `npm run retention:apply -- --dry-run`

## Exportacoes

TXT:

- permitido no Free.
- pode sair como rascunho com aviso de revisao.

PDF:

- exige plano Pro/Clinic.
- exige revisao medica confirmada.

JSON:

- exige plano Pro/Clinic.
- contem dados estruturados.

Clipboard:

- copia SOAP, texto completo ou resumo.
- registra auditoria.

## Pontos fortes atuais

- Fluxo clinico end-to-end funcional.
- Consentimento antes da captura de dados.
- Pipeline IA estruturado e auditavel.
- Prompts com regras explicitas contra diagnostico/prescricao autonoma.
- Structured outputs com Zod.
- Templates por especialidade e queixa.
- Isolamento por medico/organizacao.
- Criptografia em repouso.
- Auditoria ampla.
- Retencao configuravel.
- Billing com validacao backend.
- Modo piloto fechado com onboarding, feedback e dashboard.
- Relatorio do piloto com decisao sugerida.
- Testes automatizados passando.

## Riscos e pontos fracos remanescentes

Clinicos:

- Validacao clinica real ainda precisa ser feita com medicos.
- Necessario protocolo de revisao de feedbacks criticos.
- Prompts devem ser versionados com changelog clinico formal.
- Necessario avaliar sensibilidade/especificidade das red flags por especialidade.
- Necessario evitar que o medico confunda sugestao de lacuna/pergunta com conduta.

LGPD/seguranca:

- Precisa revisao juridica do termo de consentimento.
- Precisa RIPD/DPIA quando aplicavel.
- Precisa plano de resposta a incidentes.
- Precisa cofre de secrets.
- Precisa rotacao de chaves.
- Precisa backup criptografado.
- Precisa politicas formais para titulares de dados.
- Precisa MFA/SSO antes de producao real.
- CSRF dedicado ainda deve ser avaliado.

Tecnicos:

- Nao ha repositorio Git no diretorio atual.
- Alguns textos existentes parecem com encoding quebrado em arquivos antigos.
- Dev server local estava ativo em porta 3000.
- A flag `PILOT_MODE` precisa estar explicitamente configurada no `.env` local para testar o piloto.
- Observabilidade ainda e basica.
- Logs precisam ser monitorados externamente em producao.
- Armazenamento de audio bruto nao esta implementado, apenas metadados.

Produto:

- Ainda falta calibrar pricing com usuarios reais.
- UX do feedback pode precisar ficar mais rapida para nao atrapalhar consulta.
- Dashboard admin do piloto e suficiente para controle inicial, mas nao substitui BI/compliance formal.
- Convite por codigo unico e simples; para escala, ideal seria convite individual por email/token.

## Proximos passos recomendados

Antes do piloto:

1. Configurar `PILOT_MODE=true`.
2. Definir `PILOT_INVITE_CODE` forte.
3. Garantir HTTPS.
4. Conferir OpenAI e Stripe em ambiente correto.
5. Criar termo de consentimento revisado juridicamente.
6. Definir protocolo de revisao clinica dos feedbacks criticos.
7. Validar contas dos 3 a 10 medicos.
8. Fazer treinamento curto com os medicos: ferramenta e assistiva, nao diagnostica.

Durante o piloto:

1. Monitorar `/admin/pilot` diariamente.
2. Revisar feedbacks com invencao percebida.
3. Revisar feedbacks com SOAP nao fiel.
4. Revisar notas de utilidade <= 6.
5. Coletar relatos qualitativos dos medicos.
6. Exportar relatorio semanal.
7. Medir tempo economizado percebido.

Depois do piloto:

1. Decidir continuar, ajustar ou pivotar.
2. Ajustar prompts e templates por especialidade com base em feedback.
3. Fortalecer seguranca: MFA, observabilidade, backups, secrets.
4. Formalizar LGPD e governanca clinica.
5. Melhorar convite individual e gestao de equipe.
6. Preparar ambiente de homologacao/producao.

## Perguntas boas para fazer ao ChatGPT com este contexto

- Quais riscos clinicos ainda nao foram cobertos pelo fluxo atual?
- Como melhorar os prompts para reduzir invencao e omissao clinica?
- Quais metricas do piloto sao mais importantes para decisao de continuidade?
- Como transformar o feedback dos medicos em backlog tecnico priorizado?
- Quais controles LGPD faltam antes de producao?
- Como validar clinicamente o pipeline SOAP por especialidade?
- Como melhorar UX para medico preencher feedback sem atrito?
- Como evoluir convite por codigo para convite individual auditavel?
- Como criar uma matriz de risco para piloto assistido?
- Como estruturar changelog de prompt e governanca de modelo?

## Conclusao

O projeto esta em estado de piloto controlado tecnicamente funcional. A base implementada cobre autenticacao, consentimento, captura de audio, transcricao, pipeline clinico estruturado, nota SOAP revisavel, exportacao, auditoria, billing, retencao, onboarding medico, feedback pos-consulta, dashboard admin e relatorio de piloto.

O ponto principal para qualquer analise futura e manter a tese de seguranca: o Anamnese IA Pro nao e ferramenta de diagnostico autonomo. Ele e um assistente de documentacao clinica para medico autenticado, com consentimento, revisao obrigatoria e auditoria.
