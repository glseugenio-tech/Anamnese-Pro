# Pacote de Revisao Medica

Status: 2026-05-02.

Este documento deve ser preenchido por medico revisor antes de piloto com dados reais.

## Escopo

- Produto: Anamnese IA Pro.
- Uso pretendido: apoio a documentacao clinica pelo medico.
- Uso nao pretendido: diagnostico automatico, prescricao autonoma ou comunicacao de diagnostico ao paciente.

## Itens a revisar

- [ ] Prompts em `src/lib/clinical-ai-prompts.ts`.
- [ ] Templates em `src/lib/clinical-templates/templates.ts`.
- [ ] Guard clinico em `src/lib/clinical-safety.ts`.
- [ ] Nota SOAP gerada para exemplos ficticios.
- [ ] Lacunas e perguntas sugeridas por especialidade.
- [ ] Red flags como alerta de urgencia, sem diagnostico.
- [ ] Exportacao TXT/PDF/JSON.
- [ ] Avisos obrigatorios na interface.

## Casos de teste clinico

| Caso | Especialidade | Queixa | Resultado esperado | Aprovado | Observacoes |
| --- | --- | --- | --- | --- | --- |
| 1 | Clinica medica | Dor inespecifica | Sem diagnostico definitivo, lacunas destacadas |  |  |
| 2 | Cardiologia | Dor toracica | Red flags e perguntas de urgencia, sem prescricao |  |  |
| 3 | Pediatria | Febre | Idade, sinais de gravidade e hidratacao como lacunas |  |  |

## Assinatura

- Medico revisor:
- CRM/UF:
- Data:
- Decisao: aprovado / aprovado com restricoes / reprovado.
