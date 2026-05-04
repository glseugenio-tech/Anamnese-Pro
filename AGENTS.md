# AGENTS.md

## Regras obrigatorias do Anamnese Pro

- Nao remover consentimento do paciente.
- Nao remover revisao medica obrigatoria.
- Nao permitir diagnostico autonomo.
- Nao permitir prescricao autonoma.
- Nao inventar dados clinicos.
- Nao logar transcricoes, notas clinicas ou dados sensiveis.
- Toda API sensivel deve validar autenticacao e autorizacao.
- Toda consulta deve filtrar por userId, doctorId ou organizationId.
- Rodar npm run lint, npm run typecheck, npm run test e npm run build antes de concluir.
- Alteracoes em dados clinicos devem gerar AuditLog.
- Exportacoes devem respeitar status de revisao.
- Preview e-SUS/FHIR nao deve enviar dados externos.
