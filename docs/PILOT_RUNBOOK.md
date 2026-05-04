# Runbook do Piloto Fechado

Status: 2026-05-02.

## Criterios para iniciar

- [ ] `npm run check` aprovado.
- [ ] `npm run retention:apply` testado.
- [ ] `docker compose config` aprovado.
- [ ] `npm run validate:env -- --production` aprovado no ambiente HTTPS.
- [ ] Stripe CLI testado em ambiente local/homologacao.
- [ ] Revisao medica assinada.
- [ ] Revisao LGPD/RIPD assinada.
- [ ] Cadastro publico desativado: `ALLOW_PUBLIC_REGISTRATION=false`.
- [ ] Usuarios criados por seed/admin/invite controlado.
- [ ] Logs monitorados.

## Escopo do piloto

- Uso exclusivo como ferramenta de documentacao clinica assistida por IA.
- 2 a 10 medicos ou profissionais autorizados.
- Ambiente HTTPS e controlado.
- Acesso por convite.
- Usuarios treinados antes do uso.
- Sem acesso direto por pacientes, publico geral ou profissionais sem treinamento.
- Sem comunicacao automatica ao paciente.
- Sem decisao clinica automatizada.
- Sem diagnostico, hipotese diagnostica, prescricao, triagem, classificacao de risco, red flags como saida clinica, conduta terapeutica, recomendacao de exames, encaminhamento, prognostico ou orientacao direta ao paciente.
- Exportacao apenas documental e revisavel.
- Revisao profissional obrigatoria.
- Canal de suporte e reporte de incidente definido.

Documento de escopo: `docs/PILOTO_DOCUMENTAL_CONTROLADO.md`.

## Monitoramento diario

- Falhas de login.
- Eventos de bloqueio por plano.
- Falhas de OpenAI.
- Bloqueios do guard clinico.
- Exports TXT/PDF/JSON.
- Eventos de retencao.
- Erros 4xx/5xx.

## Criterios de parada

- Vazamento ou suspeita de vazamento.
- Nota com diagnostico definitivo nao bloqueado.
- Prescricao autonoma nao bloqueada.
- Acesso cruzado entre medicos/organizacoes.
- Falha recorrente de consentimento.
