# Estado da entrega — 4 de dezembro de 2026

Site publicado: https://vidashalon-web.54myeq.easypanel.host

Painel: https://vidashalon-web.54myeq.easypanel.host/painel

Estudante: https://vidashalon-web.54myeq.easypanel.host/estudante

Matrícula: https://vidashalon-web.54myeq.easypanel.host/matricula

## Verificado

- Build Docker do serviço web no EasyPanel concluído.
- Build separado do worker de e-mail concluído.
- API de saúde respondeu `ok: true` conectada ao banco real.
- Login do painel publicado exige autenticação.
- Conta administrativa inicial criada, sem senha padrão e com ativação de uso único.
- CI web/API, mobile e PostgreSQL concluídos com sucesso.
- 17 testes automatizados de API, TypeScript e build web passando.
- Bundles Android e iOS gerados; APK Android de homologação em compilação no workflow correspondente.

## Dependências para operação completa

- O proprietário precisa definir sua senha pelo link de ativação.
- Configurar SMTP no ambiente web e worker para enviar ativações e recuperações.
- Configurar e homologar Mercado Pago com credenciais de teste antes de usar produção.
- Receber/importar os questionários, regras e interpretações autorizados.
- Implementar as regras específicas de 360 com avaliadores e cruzamento quando fornecidas.
- Confirmar contatos institucionais, política definitiva e operação de backup.
- Assinatura/distribuição de produção Android/iOS e testes em dispositivos.

Nenhuma senha, token de ativação, conexão de banco ou chave de criptografia está neste documento ou no Git. Não foram feitas cobranças reais ou envios de e-mail com sucesso, pois os provedores ainda não foram configurados.
