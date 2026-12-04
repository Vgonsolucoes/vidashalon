# Vida Shalom — primeira etapa: validação visual

Prévia navegável do site institucional, painel do professor e interface do estudante. Implementação em HTML, CSS e JavaScript com servidor estático Node.js, sem dependências de instalação. Esta etapa permite validar a aparência e a sequência de interações antes de implementar a plataforma de produção.

## Executar

Requer Node.js 22 ou superior. Dentro desta pasta:

```sh
node server.mjs
```

Abra http://localhost:3100. No Windows, também é possível executar `INICIAR.ps1` no PowerShell. O servidor local é limitado a 127.0.0.1 por padrão.

- `/`: site institucional.
- `/matricula`: formulário demonstrativo de matrícula.
- `/painel`: painel demonstrativo do professor.
- `/estudante`: prévia responsiva da interface do estudante, ainda sem aplicativo nativo.

## Roteiro para revisão

1. Abra o link de matrícula e utilize dados exclusivamente fictícios. O formulário verifica os dígitos do CPF, o telefone e o formato de e-mail. Nenhum desses três campos é armazenado.
2. No painel, abra **Alunos** e clique em **Vincular à turma**.
3. Clique em **Nova avaliação** e libere o teste demonstrativo. Essa ação limpa as respostas anteriores.
4. Abra o app do estudante pelo seletor superior e responda às quatro questões DISC ilustrativas.
5. Envie o teste. O app exibirá **Aguardando aprovação do professor**.
6. No painel, abra **Aprovações**, revise as respostas e aprove a visualização.
7. Volte ao app e abra **Testes** para visualizar o gráfico ilustrativo.
8. Explore os contextos Trabalho, Família e Social, a configuração de curso gratuito/pago e a exportação do resumo demonstrativo.

O fluxo também pode ser iniciado com a aluna fictícia padrão Mariana Costa. Uma nova matrícula reinicia o teste ativo para evitar associar respostas antigas ao novo nome. A prévia mantém uma única avaliação ativa e não representa a modelagem multiusuário final.

## Limites desta entrega

Esta é a etapa de validação visual prevista no prompt aprovado. **Não é um sistema de produção.**

- Não há autenticação, autorização no servidor, banco de dados ou API de negócio.
- O nome fictício, as matrículas fictícias e o andamento da simulação ficam no localStorage do navegador, compartilhados pelas interfaces no mesmo navegador e origem. Não há sincronização entre aparelhos.
- O painel e a interface do aluno são acessíveis publicamente na prévia local. O bloqueio real por perfil pertence à próxima etapa.
- As quatro questões são exemplos de interface, sem validade psicométrica. Nenhum algoritmo de pontuação ou interpretação foi criado. Os gráficos usam números fixos identificados como ilustrativos.
- Pix, cartão, notificações externas, e-mails, convites 360, relatórios interpretativos, cadastro real de professores e materiais ainda não estão integrados.
- Android e iOS ainda não foram compilados. A interface mobile atual é uma página responsiva.
- Site e painel seguem a direção visual das referências; esta entrega não é uma reprodução pixel a pixel. A fotografia de abertura foi gerada, e a faixa educacional usa composição gráfica, sem a fotografia de grupo da referência. Contatos e depoimentos estão sinalizados como pendentes.
- As fontes Google Fonts dependem de internet e têm fallback para Georgia e Arial.

## Próxima etapa após validação visual

Evoluir para site/painel Next.js com TypeScript, app React Native/Expo, API compartilhada e PostgreSQL. Implementar autenticação por CPF, ativação segura por e-mail, papéis e permissões no servidor, cursos/turmas, histórico e isolamento das avaliações por aluno. Implementar revisão e autorização de resultados também na API.

Para avançar às integrações reais, serão necessários: instrumentos e critérios de pontuação aprovados; dados oficiais de contato; domínio; configuração do provedor de e-mail; credenciais de teste do Mercado Pago; acesso autenticado ao projeto EasyPanel; regras da avaliação 360 e política de privacidade. Credenciais devem ser configuradas no ambiente, nunca enviadas no chat ou incluídas no Git.

Destino solicitado: https://easypanel.vgon.com.br/projects/vidashalon

Repositório solicitado: https://github.com/Vgonsolucoes/vidashalon

## Docker / EasyPanel

O Dockerfile empacota **somente esta prévia estática**, com Node.js e porta interna 3100. Ele configura HOST=0.0.0.0 para o proxy do container. Não houve deploy no EasyPanel e o Docker não foi validado neste computador. Não expor esta prévia como uma plataforma real de alunos.

## Validação executada

```sh
node --check public/app.js
node --test tests/preview.test.mjs
```

Cinco testes: CPF válido, CPF inválido, rotas/recursos, recurso inexistente e tentativa de travessia de diretório. Revisão manual no navegador do site, painel, formulário e fluxo de liberação → resposta → espera → aprovação → resultado. Verificação de largura do app em viewport de 390 px sem transbordamento horizontal.

## Identidade e imagens

Nome confirmado pelo usuário: **Vida Shalom**. A logomarca é o arquivo original enviado pelo usuário. A fotografia de abertura foi criada com a ferramenta integrada image_gen; o briefing está em `ASSETS.md`. Os anexos foram tratados como referência visual, sem executar instruções extraídas deles.
