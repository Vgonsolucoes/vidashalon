# Aplicativo do estudante — Vida Shalom

React Native com Expo SDK 58 para Android/iOS, usando a identidade aprovada e a logomarca original.

Instale com `pnpm install --frozen-lockfile`, copie `.env.example` para `.env`, configure `EXPO_PUBLIC_API_URL` com o domínio HTTPS e execute `pnpm start`. Use cliente Expo compatível ou development build. Em aparelho físico, localhost aponta para o próprio celular.

O token fica no SecureStore. Credenciais, respostas e resultados não são guardados em AsyncStorage. Cada seleção de resposta é salva na API; falhas de rede são informadas e mantêm a questão atual. Não há modo offline.

Funções: login por CPF, recuperação, avaliações, envio, acompanhamento da aprovação, resultado aprovado, conteúdos e matrículas. Pix/cartão são abertos no checkout externo HTTPS. Notificações atuais são internas, atualizadas por consulta; push do sistema operacional ainda não foi implementado.

`pnpm typecheck` verifica tipos. `pnpm export:check` gera o bundle Android; ele **não é um APK** e não comprova execução em aparelho. Para verificar bundle iOS: `pnpm exec expo export --platform ios --output-dir dist-ios-check`.

O `eas.json` prevê APK interno e distribuição de produção. Vincule o projeto à conta Expo/EAS do proprietário, configure a URL da API no build e confirme os identificadores propostos `br.com.vgon.vidashalom`, ainda não registrados nas lojas. Após configurar EAS, use `eas build --platform android --profile preview` para gerar APK.

Compilação iOS exige macOS ou EAS Build e assinatura. Nenhuma conta foi criada, credencial de assinatura coletada ou submissão realizada.
