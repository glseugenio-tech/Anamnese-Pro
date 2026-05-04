# Prompt de continuidade: Nivel 2 - Exportacao estruturada

Use este documento para orientar uma nova sessao de desenvolvimento do Anamnese Pro.

## Contexto do produto

O Anamnese Pro e uma aplicacao web para medicos/profissionais de saude gravarem ou enviarem audio de consulta, transcreverem o relato do paciente, estruturarem a anamnese com IA, gerarem nota SOAP revisavel e exportarem conteudo para uso no prontuario.

Principios clinicos obrigatorios:

- nao fechar diagnostico definitivo;
- nao prescrever de forma autonoma;
- nao inventar dados;
- marcar ausencias como "nao informado";
- destacar baixa confianca como "revisar";
- exigir revisao medica antes de exportacao final;
- preservar consentimento, auditoria, LGPD e controle de acesso.

## Objetivo do Nivel 2

Implantar uma camada anterior ao e-SUS APS/PEC, sem integracao direta.

O Nivel 2 transforma transcricao e nota SOAP em um JSON clinico padronizado, editavel, auditavel e exportavel, permitindo:

- copiar texto formatado para colar manualmente no e-SUS APS/PEC;
- exportar TXT padronizado;
- exportar PDF com layout clinico;
- exportar JSON estruturado;
- gerar preview de mapeamento futuro para e-SUS/LEDI/FHIR;
- manter revisao medica obrigatoria;
- preservar consentimento, auditoria, seguranca e controle de acesso.

Nao implementar:

- envio automatico ao e-SUS;
- promessa de integracao oficial;
- automacao de submissao ao PEC/e-SUS;
- substituicao do e-SUS;
- diagnostico ou prescricao autonoma.

## Implementacao atual

Branch local:

```bash
feature/nivel-2-exportacao-estruturada
```

Migration Prisma criada e aplicada:

```text
prisma/migrations/20260502214557_level_2_structured_export/migration.sql
```

Models adicionados:

- `ClinicalStructuredData`
- `ClinicalStructuredDataVersion`
- `ClinicalExport`

Enums adicionados:

- `StructuredDataValidationStatus`
- `StructuredDataReviewStatus`
- `ClinicalExportType`
- `ClinicalExportStatus`

Novas acoes de auditoria:

- `STRUCTURED_DATA_GENERATED`
- `STRUCTURED_DATA_REGENERATED`
- `STRUCTURED_DATA_EDITED`
- `STRUCTURED_DATA_REVIEWED`
- `EXPORT_COPY_TEXT`
- `ESUS_PREVIEW_GENERATED`

## Arquivos principais

Schema clinico:

```text
src/lib/clinical-structured/schemas/clinical-structured.schema.ts
```

Servico IA e prompt versionado:

```text
src/lib/ai/clinical-structured.service.ts
src/lib/ai/prompts/clinical-structured-v1.ts
```

Servico de persistencia, permissao, auditoria e exportacao:

```text
src/services/structured-clinical-export.service.ts
```

Mappers:

```text
src/lib/integrations/esus/esus-preview.mapper.ts
src/lib/integrations/fhir/fhir-preview.mapper.ts
```

Exportadores:

```text
src/lib/export/esus-copy-text.exporter.ts
src/lib/export/structured-txt.exporter.ts
src/lib/export/structured-pdf.exporter.ts
src/lib/export/structured-json.exporter.ts
```

Componentes:

```text
src/components/structured/StructuredDataPanel.tsx
src/components/structured/ClinicalStructuredViewer.tsx
src/components/structured/ClinicalStructuredEditor.tsx
src/components/structured/StructuredExportButtons.tsx
src/components/structured/ReviewStructuredDataButton.tsx
src/components/structured/EsusCopyBox.tsx
src/components/structured/ConfidenceBadge.tsx
src/components/structured/SourceQuote.tsx
src/components/structured/MissingDataChecklist.tsx
```

Integracao na tela:

```text
src/app/consultations/[id]/page.tsx
```

Estilos:

```text
src/app/globals.css
```

README atualizado:

```text
README.md
```

## Endpoints implementados

```text
POST /api/consultations/[id]/structured-data/generate
GET /api/consultations/[id]/structured-data
PATCH /api/consultations/[id]/structured-data
POST /api/consultations/[id]/structured-data/review
GET /api/consultations/[id]/export/copy-text
GET /api/consultations/[id]/export/txt
GET /api/consultations/[id]/export/pdf
GET /api/consultations/[id]/export/json
GET /api/consultations/[id]/esus-preview
GET /api/consultations/[id]/fhir-preview
```

Todos devem:

- validar sessao;
- respeitar onboarding piloto quando ativo;
- filtrar por `organizationId`;
- filtrar por `doctorId` quando usuario for medico;
- exigir consentimento aceito para gerar dados estruturados;
- registrar auditoria com metadados minimos;
- nao logar transcricao, nota completa ou texto clinico sensivel.

## Schema clinical_structured_v1

O JSON estruturado e validado por Zod e contem:

- `review`
- `patient`
- `professional`
- `facility`
- `consultation`
- `clinical_data`
- `risk_and_safety`
- `soap`
- `export_texts`
- `metadata`

Regras:

- nenhum campo obrigatorio pode ser omitido;
- dados ausentes devem aparecer como "nao informado", `null` ou array vazio;
- dados clinicos relevantes devem trazer `source_quote` quando possivel;
- todo item extraido deve ter `confidence`;
- baixa confianca deve gerar item em `low_confidence_items`;
- CPF, CNS, CNES e CRM nunca devem ser inventados;
- SOAP e plano sao rascunhos para revisao.

## Fluxo esperado na UI

Na pagina `/consultations/[id]`, a secao "Exportacao estruturada" deve permitir:

1. Gerar dados estruturados.
2. Regerar com confirmacao.
3. Visualizar status: nao gerado, gerado, precisa revisao, revisado.
4. Editar campos principais e JSON completo.
5. Marcar como revisado com confirmacao explicita.
6. Copiar texto para e-SUS/PEC.
7. Exportar TXT, PDF e JSON.
8. Abrir preview e-SUS e preview FHIR em modal.

Avisos obrigatorios:

- "A ferramenta nao substitui o e-SUS APS."
- "A ferramenta nao envia dados automaticamente ao e-SUS neste nivel."
- "Os dados devem ser revisados pelo profissional antes de insercao no prontuario oficial."
- "Documento gerado com apoio de IA e sujeito a revisao obrigatoria."

## Testes adicionados

```text
src/lib/clinical-structured/schemas/clinical-structured.schema.test.ts
src/lib/export/structured-exporters.test.ts
src/lib/integrations/esus/esus-preview.mapper.test.ts
src/lib/ai/clinical-structured.service.test.ts
src/tests/structured-data-route.test.ts
src/tests/fixtures/clinical-structured.ts
```

Cobertura principal:

- schema aceita JSON valido;
- schema rejeita campos obrigatorios ausentes;
- exportador TXT inclui cabecalho, SOAP e aviso IA;
- JSON exportado marca `draft: true` quando nao revisado;
- texto copiavel inclui aviso de rascunho antes da revisao;
- preview e-SUS tem `official_submission = false`;
- fallback da IA retorna estrutura valida;
- endpoints bloqueiam usuario nao autenticado;
- PATCH invalido nao edita dados;
- revisao exige confirmacao;
- PDF final bloqueia antes da revisao.

Validacoes executadas:

```bash
npx prisma validate
npm run prisma:generate
npm run typecheck
npm run test
npm run build
```

Resultado:

- typecheck OK;
- 28 arquivos de teste OK;
- 78 testes OK;
- build OK.

## Pendencias e proximos passos

1. Fazer QA manual completo no browser em `/consultations/[id]` com consulta real ja criada.
2. Gerar dados estruturados a partir de uma transcricao real em portugues.
3. Validar se a UI de edicao atende bem ao fluxo do medico ou se deve evoluir para formularios por secao.
4. Validar PDF rascunho e PDF revisado em casos longos.
5. Revisar se `dataJson` deve receber criptografia adicional em repouso alem dos controles atuais.
6. Validar logs em `AuditLog` e `ClinicalExport` sem conteudo clinico sensivel.
7. Criar testes de permissao mais integrados com Prisma/mock multiusuario.
8. Criar fixtures com especialidades diferentes para validar mapeamento e-SUS/FHIR.
9. Revisar texto de avisos juridicos/LGPD antes de piloto real.
10. Nunca implementar envio real ao e-SUS sem homologacao formal.

## Prompt para continuar com outro agente

Voce e um engenheiro full-stack senior especializado em healthtech, LGPD, Next.js, Prisma, PostgreSQL, OpenAI API e UX clinica.

Estamos desenvolvendo o Anamnese Pro. O Nivel 2 de exportacao estruturada ja foi implementado parcialmente/conforme descrito neste documento. Antes de alterar qualquer codigo:

1. Leia este arquivo.
2. Leia `README.md`.
3. Inspecione `prisma/schema.prisma`.
4. Inspecione `src/services/structured-clinical-export.service.ts`.
5. Inspecione os endpoints em `src/app/api/consultations/[id]`.
6. Rode `npm run typecheck` e `npm run test` se fizer sentido.

Ao continuar, preserve:

- consentimento obrigatorio;
- escopo por medico/organizacao;
- auditoria com metadados minimos;
- revisao medica obrigatoria;
- ausencia de envio automatico ao e-SUS;
- ausencia de diagnostico/prescricao autonoma;
- nao invencao de CPF, CNS, CNES, CRM ou dados clinicos.

Nao reescreva o projeto inteiro. Faça mudancas incrementais, com testes e documentacao.
