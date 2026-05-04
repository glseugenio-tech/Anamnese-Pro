# Checklist LGPD

Status: 2026-05-02.

- [ ] Base legal documentada para tratamento de dados pessoais e dados sensiveis.
- [ ] Termo de consentimento revisado juridicamente.
- [ ] Registro de aceite/recusa com data, hora, IP, user agent, medico e consulta.
- [ ] Finalidade de uso clara: documentacao clinica revisavel com apoio de IA.
- [ ] Politica de retencao configuravel por organizacao/medico.
- [ ] Fluxo de exclusao separado para audio e consulta.
- [ ] Soft delete para operacao diaria e hard delete administrativo com confirmacao.
- [ ] Processo para atendimento de titulares definido.
- [ ] Suboperadores mapeados: hospedagem, OpenAI, Stripe, e-mail se houver.
- [ ] Contratos e DPAs revisados.
- [ ] RIPD/DPIA avaliado quando aplicavel.
- [ ] Logs de auditoria mantidos sem conteudo clinico bruto.
- [ ] Acesso segregado por medico e organizacao.
- [ ] Minimizacao de dados: CPF opcional e audio nao retido por padrao.
