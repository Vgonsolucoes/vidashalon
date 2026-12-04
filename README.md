# Vida Shalom

Plataforma de desenvolvimento humano com site institucional, painel administrativo/professores, área responsiva do estudante e aplicativo React Native/Expo. O visual evolui a prévia aprovada, preservada na branch `codex/previa-visual`.

## Funcionalidades implementadas

- Matrícula pública com CPF, telefone e e-mail obrigatórios, validação no servidor e prevenção de duplicidade.
- Login de aluno por CPF, restrito ao canal do estudante. Professores e administradores entram no painel por e-mail.
- Ativação e recuperação por token de uso único, senhas com hash scrypt e sessões revogáveis. Cookies web HttpOnly; token nativo armazenado no SecureStore.
- Cadastro de professores, cursos gratuitos/pagos, turmas, vínculo de alunos e publicação de conteúdos.
- Instrumentos versionados com importação e aprovação metodológica explícita pelo administrador.
- Liberação por matrícula, respostas persistentes com controle de revisão, envio, devolução e aprovação do resultado no servidor.
- Alunos não recebem resultados antes da aprovação. Professores só revisam suas próprias turmas.
- Relatório de acompanhamento CSV, receitas/despesas e contas a receber.
- Integração de código com Checkout Pro para Pix/cartão, validação HMAC de webhook, consulta autenticada do pagamento e processamento idempotente.
- Fila criptografada de e-mails com worker, novas tentativas e auditoria.
- App Expo com login, avaliações, conteúdo, resultado aprovado e checkout externo.

## Pendências e limites

Os questionários reais ainda **não foram fornecidos**. Nenhum instrumento vem cadastrado ou aprovado. O motor atual suporta apenas soma de pesos não negativos, normalizada pelo total; outros métodos exigem implementação e validação contra os materiais oficiais.

Avaliação 360 com múltiplos avaliadores e cruzamento de temperamentos continuam **bloqueados**, aguardando as regras metodológicas. Não são funcionalidades concluídas.

SMTP e Mercado Pago precisam de credenciais no ambiente. Não houve envio real de e-mails, cobrança ou homologação ponta a ponta no provedor. Retornos do checkout nunca quitam a matrícula; somente a consulta autenticada acionada pelo webhook confirma o pagamento. Estornos integrais/parciais reduzem o recebido e bloqueiam o acesso quando o valor líquido não quita a matrícula. Novas cobranças após estorno ficam bloqueadas para tratamento pela equipe.

Contatos oficiais, política final de privacidade, retenção, bases legais e regras para menores precisam ser definidos antes da abertura ao público. A página atual informa as pendências e não substitui a revisão institucional.

O app teve TypeScript e exportação de bundle Android verificados. Não foram produzidos APK/AAB/IPA assinados nem realizados testes em dispositivo ou publicação em lojas.

## Desenvolvimento

Requer Node.js 24 e pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Abra http://localhost:3200. Sem `DATABASE_URL`, desenvolvimento usa SQLite persistente em `data/`. Produção exige PostgreSQL, domínio HTTPS e chave de criptografia; não existe fallback de produção para SQLite.

Rotas: `/`, `/matricula`, `/painel`, `/estudante`, `/ativar`, `/privacidade`. API: `/api/*`. Dados e respostas de alunos não ficam no localStorage.

### Administrador inicial

Configure `ADMIN_EMAIL` e opcionalmente `ADMIN_NAME` em `.env.local`, fora do Git, e execute `pnpm admin:create`. Nenhuma senha padrão é criada. Em desenvolvimento, abra o link em `data/admin-activation.txt` e defina a senha. Em produção, a ativação é enviada pelo worker SMTP. O link expira em 24 horas; recuperar o acesso invalida links anteriores.

### E-mail e mobile

Configure as variáveis SMTP do `.env.example` e execute `pnpm mail:work` em processo separado. Sem SMTP, as matrículas são salvas e os envios ficam pendentes. O administrador vê a fila e pode reenviar o acesso.

Para o aplicativo, entre em `mobile/`, instale as dependências, configure `EXPO_PUBLIC_API_URL` e execute `pnpm start`. Em um celular, localhost refere-se ao próprio celular. Consulte `mobile/README.md`.

## Validação

```sh
pnpm test
pnpm typecheck
pnpm build
cd mobile
pnpm typecheck
pnpm export:check
```

Os testes cobrem permissões, origem, matrícula, tokens, isolamento por turma/aluno, aprovação metodológica, respostas, proteção de resultados, revisão otimista, pagamentos e auditoria. As fixtures são sintéticas e só existem em bancos isolados de teste.

O CI verifica web, mobile e API em PostgreSQL 17. Consulte os resultados remotos no GitHub. O Dockerfile está preparado; Docker não está disponível neste computador.

## Infraestrutura e segurança operacional

Consulte `DEPLOY.md` e `METODOLOGIA.md`. Segredos ficam no ambiente. Bancos, links de ativação, `.env*`, caches e dependências não são versionados nem incluídos na entrega.

Sessões duram até sete dias. Recuperação revoga sessões do usuário; logout revoga as do canal. CPF e contatos exigem proteção no banco/backup e acesso operacional restrito. Criptografia da fila de e-mail não substitui criptografia do volume de dados.

## Referências oficiais

- [Next.js standalone](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).
- [Notificações Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications).
- [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).
