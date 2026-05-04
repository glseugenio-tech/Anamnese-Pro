> ARQUIVO HISTORICO - NAO USAR COMO ESCOPO DO PILOTO. O escopo vigente esta em `docs/PILOTO_DOCUMENTAL_CONTROLADO.md` e `docs/PILOT_RUNBOOK.md`. Funcionalidades de diagnostico, hipotese, prescricao, triagem, classificacao de risco, red flags, conduta, exame e encaminhamento estao proibidas no piloto documental controlado.

# Contexto de continuidade - Anamnese IA Pro

Arquivo origem: `C:\Users\gabri\.codex\buckup_sessions\sessions\2026\04\30\rollout-2026-04-30T22-11-07-019de116-e6f2-77a0-a482-2935051126be.bak.jsonl`
Projeto original: `C:\Users\gabri\Documents\Codex\2026-04-30\atue-como-engenheiro-full-stack-s`
Data da extracao: 2026-05-02

## Escopo do projeto

O backup pertence ao projeto `Anamnese IA Pro`, nao ao projeto Android de teclado que esta aberto na pasta atual. O produto e um SaaS healthtech para medicos gravarem ou enviarem audio de consulta, transcreverem o relato do paciente e gerarem uma nota clinica SOAP estruturada, editavel, revisavel e exportavel.

## Principios obrigatorios

- A IA nunca substitui o medico.
- A IA nao fecha diagnostico definitivo.
- A IA nao prescreve de forma autonoma.
- A IA nao inventa dados ausentes.
- A nota deve ser rascunho sujeito a revisao medica obrigatoria.
- Dados ausentes/incertos devem aparecer como lacunas ou "nao informado".
- O medico precisa revisar antes de exportar PDF.
- O sistema deve respeitar LGPD, consentimento, auditoria e isolamento por medico/organizacao.

## Stack definida

- Next.js App Router, React, TypeScript e Tailwind.
- PostgreSQL com Prisma.
- NextAuth/Auth.js para sessao.
- OpenAI API para transcricao, estruturacao clinica e SOAP.
- Zod, React Hook Form, testes com Vitest.
- Stripe para planos SaaS.
- Docker/Docker Compose e scripts de validacao para producao.

## Funcionalidades construidas ou refinadas na conversa

- Autenticacao de medico, sessao protegida e cadastro/login.
- Dashboard medico profissional com metricas, filtros, busca e consultas recentes.
- Fluxo de nova consulta com consentimento, gravacao/upload, transcricao, nota SOAP, edicao, revisao e exportacao.
- Pipeline clinico com etapas de transcricao bruta, limpeza, extracao de entidades, deteccao de red flags, lacunas, perguntas complementares e geracao SOAP.
- Templates por especialidade: clinica medica, pediatria, ginecologia/obstetricia, ortopedia, cardiologia, psiquiatria, dermatologia, urgencia/emergencia.
- Registro de consentimento com paciente/responsavel, finalidade, uso de IA e revisao obrigatoria.
- Auditoria para login, gravacao, transcricao, geracao/edicao/revisao/exportacao e eventos sensiveis.
- Criptografia de dados sensiveis em repouso e configuracoes de privacidade/retencao.
- Isolamento por organizacao/medico para evitar acesso cruzado.
- Exportacao TXT, PDF, JSON estruturado e mapeamento estilo FHIR/integracao externa.
- Sistema SaaS com Stripe: Free, Pro e Clinic, checkout, portal, webhook, limites e bloqueios por plano.
- Testes unitarios/API/e2e basicos, CI, Docker e scripts de producao.

## Estado mais recente registrado

O ultimo bloco tecnico executado foi `Proximos Passos Para MVP Comercial`.

Itens corrigidos/implementados conforme resposta final registrada:

- Guardrail clinico backend contra diagnostico definitivo, prescricao autonoma e instrucao direta ao paciente em `src/lib/clinical-safety.ts`.
- Bloqueio real de PDF apenas apos revisao medica explicita usando `reviewedAt` em `src/services/consultation-export.service.ts`.
- Rate limit em login, cadastro, transcricao, geracao de nota e exportacao em `src/lib/rate-limit.ts`.
- Cadastro publico bloqueado por padrao com `ALLOW_PUBLIC_SIGNUP`.
- Job de retencao com modo de simulacao para validar sem apagar dados locais.
- Documentos formais para revisao medica, LGPD/RIPD e piloto fechado.
- Validacao reforcada para Stripe: IDs de preco precisam usar formato `price_...`, nao `prod_...`.
- Chamadas REST ao Stripe passaram a fixar versao de API recomendada no cabecalho.
- Regras clinicas passaram a normalizar acentos antes de comparar padroes.

## Validacoes registradas

Passaram:

- Ambiente local.
- Tipagem.
- Testes.
- Docker Compose.
- Simulacao do job de retencao.
- Build.

Bloqueios registrados:

- Validacao de producao ainda bloqueava por falta de `STRIPE_WEBHOOK_SECRET` real.
- `APP_URL` ainda estava em HTTP, precisa ser HTTPS no ambiente de producao.
- O teste real do Stripe webhook nao havia sido executado porque o Stripe CLI nao estava instalado/no PATH.

## Ultima mensagem do usuario

`Stripe CLI instalado`

## Proximo passo natural

Continuar no projeto `Anamnese IA Pro` e executar o teste real do Stripe CLI:

- Confirmar que `stripe` esta no PATH.
- Autenticar o CLI se necessario.
- Rodar listener de webhook para obter `STRIPE_WEBHOOK_SECRET` real.
- Atualizar `.env` local com o segredo do webhook, sem expor no chat ou em docs versionaveis.
- Disparar eventos de checkout/subscription/invoice com Stripe CLI.
- Validar que o webhook atualiza plano, assinatura, limites e status de pagamento.
- Reexecutar testes, build e validacao de producao com `APP_URL` HTTPS no ambiente alvo.

## Arquivos de apoio extraidos

- Transcricao completa redigida: `docs/transcricao-conversa-2026-04-30.md`
- Este resumo de continuidade: `docs/contexto-continuidade-2026-05-02.md`
