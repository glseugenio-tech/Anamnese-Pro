# Checklist de Seguranca

Status: 2026-05-02.

- [ ] Segredos fortes para `NEXTAUTH_SECRET`/`AUTH_SECRET`.
- [ ] `ENCRYPTION_KEY`/`DATA_ENCRYPTION_KEY` com 32 bytes em base64.
- [ ] Criptografia AES-256-GCM ativa para campos sensiveis.
- [ ] Nenhum log com transcricao, SOAP, plano, CPF, nome completo ou audio bruto.
- [ ] Autorizacao backend aplicada em todas as queries sensiveis.
- [ ] Usuario medico acessa apenas consultas proprias.
- [ ] Admin acessa apenas dados da propria organizacao.
- [ ] Webhook Stripe validado por assinatura.
- [ ] Plano/assinatura sempre validado no backend.
- [ ] PDF bloqueado no Free e antes da revisao medica.
- [ ] Upload de audio bloqueado no Free.
- [ ] Payloads validados com Zod.
- [ ] Mensagens de erro publicas sem stack trace.
- [ ] Rate limit e protecao anti brute-force adicionados antes de producao real.
- [ ] MFA/SSO planejado para clinicas.
- [ ] Pentest ou revisao externa antes de dados reais.
