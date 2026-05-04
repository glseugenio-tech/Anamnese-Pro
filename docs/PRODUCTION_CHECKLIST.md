# Checklist de Producao

Status: 2026-05-02.

- [ ] `npm run validate:env -- --production` executado com sucesso.
- [ ] `npm run typecheck` executado com sucesso.
- [ ] `npm run test` executado com sucesso.
- [ ] `npm run build` executado com sucesso.
- [ ] `npx prisma migrate deploy` executado no ambiente alvo.
- [ ] HTTPS ativo no dominio final.
- [ ] `FORCE_HTTPS=true` habilitado atras de proxy que envia `x-forwarded-proto`.
- [ ] Cookies revisados para dominio, `HttpOnly`, `Secure` e `SameSite`.
- [ ] Segredos armazenados em secret manager.
- [ ] Backups criptografados testados com restore.
- [ ] Logs sem transcricao, nota clinica ou identificador sensivel bruto.
- [ ] Monitoramento de erro, latencia, uso de IA e uso de Stripe.
- [ ] Rate limit em login, registro, transcricao, IA e exportacao.
- [ ] Rate limit distribuido configurado se houver mais de uma instancia da aplicacao.
- [ ] Politica de rotacao de chaves definida.
- [ ] Processo de resposta a incidente definido.
- [ ] `npm run retention:apply -- --dry-run` validado no ambiente alvo.
- [ ] Job agendado de retencao executando `npm run retention:apply`.
- [ ] Cadastro publico bloqueado para piloto fechado com `ALLOW_PUBLIC_REGISTRATION=false`.
- [ ] Convites de piloto controlados por `PILOT_INVITE_CODE` ou criacao administrativa de usuarios.
- [ ] Stripe CLI usado para validar webhook real antes de aceitar pagamentos.
- [ ] Pacote de revisao medica aprovado e assinado.
- [ ] Pacote LGPD/RIPD aprovado por juridico/DPO.
- [ ] Piloto fechado limitado a 2-3 medicos, HTTPS ativo, logs monitorados e sem cadastro publico.
- [ ] Revisao juridica e clinica concluida antes de uso assistencial real.
