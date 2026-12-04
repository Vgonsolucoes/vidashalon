# Publicação no EasyPanel

Destino: https://easypanel.vgon.com.br/projects/vidashalon

Publicado em 4 de dezembro de 2026: https://vidashalon-web.54myeq.easypanel.host. Serviços criados: `postgres` (PostgreSQL 17), `web` (porta interna 3000) e `mail-worker` (Dockerfile.worker). O site e a API foram verificados; `/api/health` respondeu `{"ok":true}` com o PostgreSQL conectado. A conta inicial foi criada sem senha padrão. SMTP, Mercado Pago e instrumentos reais continuam pendentes. A plataforma local usa a porta 3200; a antiga prévia visual continua independente na porta 3100.

## Serviços

1. No projeto `vidashalon`, adicione PostgreSQL 17 com volume persistente, usuário/banco exclusivos e senha forte. Use a URL interna, sem expor o banco na internet.
2. Crie o serviço web a partir de `https://github.com/Vgonsolucoes/vidashalon`, branch `codex/plataforma-funcional`, build por Dockerfile, contexto raiz, porta interna 3000.
3. Configure um domínio HTTPS e as variáveis de execução abaixo, sem incluí-las no build.
4. Crie um worker com o mesmo repositório, builder `Dockerfile.worker`, comando padrão `node scripts/mail-worker.mjs` e mesmas variáveis. Ele não precisa de servidor HTTP nem healthcheck HTTP.
5. Execute `node scripts/migrate.mjs` no terminal do serviço. A API também cria a estrutura inicial de forma idempotente na primeira chamada.
6. Defina `ADMIN_EMAIL` e execute `node scripts/create-admin.mjs` uma vez. O usuário define a senha pelo link enviado via SMTP; não há senha padrão.

## Variáveis

- `NODE_ENV=production`, já definido pela imagem.
- `APP_URL=https://dominio-oficial`, sem barra final.
- `DATABASE_URL`, conexão interna PostgreSQL. Bancos externos devem usar TLS conforme o provedor, sem desabilitar a verificação de certificado.
- `DATA_ENCRYPTION_KEY`, 32 bytes aleatórios em hexadecimal, totalizando 64 caracteres. Armazene a chave junto à gestão de segredos do backup; trocar sem migração torna a fila antiga ilegível.
- SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.

Gere a chave no ambiente administrativo com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Não envie a chave pelo chat nem faça commit dela.

O `compose.yaml` oferece a mesma topologia em hosts com Docker. Defina `POSTGRES_PASSWORD` com caracteres seguros para URL ou adapte a composição para usar senha codificada na `DATABASE_URL`. A porta web do compose fica no loopback, esperando proxy HTTPS.

## Mercado Pago

Comece com `MERCADO_PAGO_SANDBOX=true`, `MERCADO_PAGO_ACCESS_TOKEN` de teste e `MERCADO_PAGO_WEBHOOK_SECRET`. Habilite notificações de pagamento em `/api/webhooks/mercadopago`. Teste assinatura, retorno, webhook, aprovação, recusa e estorno com as ferramentas do provedor antes de habilitar produção.

A aplicação verifica moeda BRL, valor e matrícula por consulta autenticada. Notificações antigas não sobrescrevem versões novas. O financeiro usa o valor aprovado líquido de estornos. Um estorno parcial ou total bloqueia a quitação quando o saldo líquido fica abaixo do curso e impede nova cobrança automática. A retomada após estorno exige atendimento da equipe. Solicitação de reembolso pelo painel e conciliação contábil detalhada não estão implementadas.

Só após homologação altere `MERCADO_PAGO_SANDBOX=false` e configure credenciais de produção. O deploy não deve gerar cobranças reais de teste.

## Operação

- Healthcheck: `GET /api/health`, sem dados pessoais ou segredos.
- Configure limites por IP e de tamanho do corpo no proxy. A API já limita tentativas por login, recuperação e matrícula.
- Configure backup criptografado do PostgreSQL e teste de restauração; essa infraestrutura não foi criada automaticamente.
- Publique política definitiva, contatos e termos antes de abrir matrículas reais.
- Não copie fixtures ou bancos locais para produção.
