# Pacote LGPD / RIPD

Status: 2026-05-02.

Este documento orienta a revisao juridica. Nao substitui parecer juridico.

## Descricao do tratamento

- Dados tratados: identificacao do paciente, relato clinico, transcricao, nota SOAP, metadados de audio, consentimento, logs.
- Dados sensiveis: dados referentes a saude.
- Finalidade: documentacao clinica revisavel por medico com apoio de IA.
- Operadores/suboperadores: infraestrutura, OpenAI, Stripe e demais fornecedores contratados.

## Base legal a validar

- [ ] Confirmar papel do medico/clinica como controlador.
- [ ] Confirmar papel da plataforma como operadora ou controladora conjunta, conforme contrato.
- [ ] Confirmar base legal para dados sensiveis, inclusive tutela da saude quando aplicavel.
- [ ] Confirmar se consentimento e adequado para gravacao/uso de IA no fluxo escolhido.

## Principios LGPD

- [ ] Finalidade informada.
- [ ] Adequacao ao contexto assistencial.
- [ ] Necessidade e minimizacao.
- [ ] Livre acesso e procedimento de atendimento ao titular.
- [ ] Qualidade e revisao medica obrigatoria.
- [ ] Transparencia sobre IA.
- [ ] Seguranca: criptografia, controle de acesso, logs.
- [ ] Prevencao: rate limit, retencao, exclusao.
- [ ] Responsabilizacao: auditoria e registros.

## Riscos e mitigacoes

| Risco | Mitigacao atual | Pendencia |
| --- | --- | --- |
| Vazamento de dado sensivel | Criptografia e logs mascarados | Pentest e DPA |
| Uso indevido da IA | Avisos, revisao obrigatoria, guard clinico | Validacao clinica formal |
| Retencao excessiva | Politica configuravel e job de retencao | Procedimento operacional |
| Acesso indevido | Escopo por medico/organizacao | Teste E2E multiusuario |

## Parecer

- Responsavel juridico/DPO:
- Data:
- Decisao: aprovado / aprovado com restricoes / reprovado.
