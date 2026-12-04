import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Image,
  StyleSheet,
  Alert,
  Linking,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import * as SecureStore from "expo-secure-store";
type Data = Record<string, any>;
const BASE = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
const labels: Record<string, string> = {
  available: "Disponível",
  progress: "Em andamento",
  pending: "Aguardando aprovação",
  approved: "Resultado aprovado",
  returned: "Revisão solicitada",
  free: "Gratuito",
};
export default function App() {
  const [session, setSession] = useState(""),
    [ready, setReady] = useState(false),
    [login, setLogin] = useState(""),
    [password, setPassword] = useState(""),
    [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState("Início"),
    [assessment, setAssessment] = useState<Data | null>(null),
    [q, setQ] = useState(0);
  useEffect(() => {
    SecureStore.getItemAsync("vida-shalom-session")
      .then((value) => {
        if (value) setSession(value);
      })
      .catch(() =>
        setError("Não foi possível recuperar sua sessão com segurança."),
      )
      .finally(() => setReady(true));
  }, []);
  async function call(
    route: string,
    body?: unknown,
    method?: string,
    tokenValue = session,
  ) {
    if (!BASE || (!BASE.startsWith("https://") && !__DEV__))
      throw new Error(
        "O aplicativo precisa de um endereço HTTPS válido para a plataforma.",
      );
    const response = await fetch(BASE + "/api/" + route, {
      method: method || (body ? "POST" : "GET"),
      headers: {
        "Content-Type": "application/json",
        Origin: BASE,
        ...(tokenValue ? { Authorization: "Bearer " + tokenValue } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401 && tokenValue) {
        await SecureStore.deleteItemAsync("vida-shalom-session");
        setSession("");
        setData(null);
      }
      throw new Error(result.error || "Não foi possível concluir.");
    }
    return result;
  }
  async function refresh() {
    try {
      setData(await call("student/data"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (session) refresh();
  }, [session]);
  async function signIn() {
    setBusy(true);
    setError("");
    try {
      const response = await call(
        "auth/login",
        {
          channel: "student",
          login: login.replace(/\D/g, ""),
          password,
          native: true,
        },
        "POST",
        "",
      );
      await SecureStore.setItemAsync("vida-shalom-session", response.token);
      setPassword("");
      setSession(response.token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await call("student/assessments/" + id);
      setAssessment(result);
      setQ(
        Math.max(
          0,
          result.questions.findIndex((item: Data) => !result.answers[item.id]),
        ),
      );
      setPage("Avaliação");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function choose(id: string) {
    if (busy || !assessment) return;
    setBusy(true);
    const answers = { ...assessment.answers, [assessment.questions[q].id]: id };
    try {
      const result = await call(
        "student/assessments/" + assessment.id,
        { answers, revision: assessment.revision },
        "PUT",
      );
      setAssessment({
        ...assessment,
        answers,
        revision: result.revision,
        status: "progress",
      });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!assessment) return;
    setBusy(true);
    try {
      await call(`student/assessments/${assessment.id}/submit`, {});
      setAssessment(null);
      setPage("Testes");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const button = (
    label: string,
    onPress: () => void,
    secondary = false,
    disabled = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={busy || disabled}
      style={[
        s.button,
        secondary ? s.outline : null,
        busy || disabled ? s.disabled : null,
      ]}
    >
      <Text style={[s.buttonText, secondary ? s.outlineText : null]}>
        {label}
      </Text>
    </Pressable>
  );
  const brand = (
    <Image
      source={require("./assets/logo-mentoria-transparente.png")}
      style={s.logo}
      resizeMode="contain"
      accessibilityLabel="Vida Shalom"
    />
  );
  function resultView(result: Data) {
    return (
      <>
        {result.scales.map((scale: Data, i: number) => (
          <View key={scale.id} style={s.scale}>
            <Text style={s.scaleLabel}>{scale.label}</Text>
            <View style={[s.track, { flex: 1 }]}>
              <View
                style={[
                  s.fill,
                  {
                    width: `${Math.max(0, Math.min(100, scale.percent))}%`,
                    backgroundColor: [
                      "#bd5548",
                      "#d1a839",
                      "#6d9448",
                      "#438cab",
                    ][i % 4],
                  },
                ]}
              />
            </View>
            <Text style={s.scaleValue}>{scale.percent}%</Text>
          </View>
        ))}
        {result.predominant.map((item: Data) => (
          <View key={item.scale} style={s.notice}>
            <Text style={s.cardTitle}>{item.title}</Text>
            <Text style={s.body}>{item.body}</Text>
          </View>
        ))}
        <Text style={s.small}>{result.warning}</Text>
        <Text style={s.small}>
          Fonte: {result.source} · Responsável: {result.responsible}
        </Text>
      </>
    );
  }
  function content() {
    if (page === "Avaliação" && assessment) {
      const a = assessment;
      return (
        <>
          {button(
            "Voltar aos testes",
            () => {
              setAssessment(null);
              setPage("Testes");
              refresh();
            },
            true,
          )}
          <Text style={s.heading}>{a.name}</Text>
          {a.feedback && (
            <View style={s.notice}>
              <Text style={s.cardTitle}>Orientação do professor</Text>
              <Text style={s.body}>{a.feedback}</Text>
            </View>
          )}
          {a.status === "pending" ? (
            <View style={s.waiting}>
              <Text style={s.symbol}>◷</Text>
              <Text style={s.heading}>Aguardando aprovação do professor</Text>
              <Text style={s.body}>
                Suas respostas foram enviadas. Seu resultado ficará disponível
                após a aprovação.
              </Text>
            </View>
          ) : a.status === "approved" ? (
            <View style={s.card}>
              <Text style={s.badge}>Resultado aprovado</Text>
              {resultView(a.result)}
            </View>
          ) : (
            <>
              <Text style={s.small}>
                Questão {q + 1} de {a.questions.length}
              </Text>
              <View style={[s.track, { flex: 1 }]}>
                <View
                  style={[
                    s.fill,
                    {
                      width: `${(Object.keys(a.answers).length / a.questions.length) * 100}%`,
                    },
                  ]}
                />
              </View>
              <View style={s.question}>
                <Text style={s.heading}>{a.questions[q].prompt}</Text>
                {a.questions[q].options.map((o: Data) => (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: a.answers[a.questions[q].id] === o.id,
                      disabled: busy,
                    }}
                    disabled={busy}
                    key={o.id}
                    onPress={() => choose(o.id)}
                    style={[
                      s.answer,
                      a.answers[a.questions[q].id] === o.id ? s.chosen : null,
                    ]}
                  >
                    <Text style={s.radio}>
                      {a.answers[a.questions[q].id] === o.id ? "●" : "○"}
                    </Text>
                    <Text style={s.answerText}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={s.actions}>
                {button("Anterior", () => setQ(q - 1), true, q === 0)}
                {button(
                  q === a.questions.length - 1 ? "Enviar teste" : "Próxima",
                  () =>
                    q < a.questions.length - 1
                      ? setQ(q + 1)
                      : Alert.alert(
                          "Enviar teste?",
                          "Suas respostas serão encaminhadas para revisão do professor.",
                          [
                            { text: "Cancelar", style: "cancel" },
                            { text: "Enviar", onPress: submit },
                          ],
                        ),
                  false,
                  !a.answers[a.questions[q].id],
                )}
              </View>
              <Text style={s.small}>Respostas salvas automaticamente.</Text>
            </>
          )}
        </>
      );
    }
    if (page === "Testes")
      return (
        <>
          <Text style={s.heading}>Meus Testes</Text>
          {data!.assessments.map((a: Data) => (
            <Pressable
              accessibilityRole="button"
              key={a.id}
              onPress={() => open(a.id)}
              style={s.card}
            >
              <Text style={s.cardTitle}>{a.name}</Text>
              <Text style={s.badge}>{labels[a.status] || a.status}</Text>
              <Text style={s.body}>
                {a.context} · versão {a.version}
              </Text>
              <Text style={s.link}>
                {a.status === "approved"
                  ? "Ver resultado"
                  : a.status === "pending"
                    ? "Acompanhar aprovação"
                    : "Abrir avaliação"}
              </Text>
            </Pressable>
          ))}
          {!data!.assessments.length && (
            <Text style={s.notice}>
              Seu professor ainda não liberou avaliações.
            </Text>
          )}
          {button("Atualizar avaliações", refresh, true)}
        </>
      );
    if (page === "Conteúdos")
      return (
        <>
          <Text style={s.heading}>Conteúdos</Text>
          {data!.contents.map((c: Data) => (
            <View style={s.card} key={c.id}>
              <Text style={s.cardTitle}>{c.title}</Text>
              <Text style={s.body}>{c.body}</Text>
              {c.url &&
                button("Abrir material", () => Linking.openURL(c.url), true)}
            </View>
          ))}
          {!data!.contents.length && (
            <Text style={s.notice}>
              Os materiais publicados pelo professor aparecerão aqui.
            </Text>
          )}
        </>
      );
    if (page === "Perfil")
      return (
        <>
          <Text style={s.heading}>{data!.user.name}</Text>
          <Text style={s.body}>{data!.user.email}</Text>
          {data!.enrollments.map((e: Data) => (
            <View style={s.card} key={e.id}>
              <Text style={s.cardTitle}>{e.course_name}</Text>
              <Text style={s.body}>
                {e.group_name || "Aguardando turma"}
                {e.teacher_name ? " · " + e.teacher_name : ""}
              </Text>
              <Text style={s.badge}>
                {labels[e.payment_status] || e.payment_status}
              </Text>
              {e.amount_cents > 0 &&
                e.payment_status !== "approved" &&
                button("Pagar com Pix ou cartão", async () => {
                  try {
                    const r = await call("student/checkout", {
                      enrollment_id: e.id,
                    });
                    await Linking.openURL(r.url);
                  } catch (err) {
                    setError((err as Error).message);
                  }
                })}
            </View>
          ))}
          {button(
            "Sair da minha conta",
            async () => {
              try {
                await call("auth/logout", { channel: "student" });
              } finally {
                await SecureStore.deleteItemAsync("vida-shalom-session");
                setSession("");
                setData(null);
              }
            },
            true,
          )}
          {button(
            "Privacidade",
            () => Linking.openURL(BASE + "/privacidade"),
            true,
          )}
        </>
      );
    return (
      <>
        {brand}
        <Text style={s.heading}>Olá, {data!.user.name.split(" ")[0]}!</Text>
        <Text style={s.body}>
          Bem-vindo(a) ao seu espaço de autoconhecimento e desenvolvimento
          comportamental.
        </Text>
        <View style={s.goldLine} />
        {[
          ["◉", "DISC", "Descubra seu estilo comportamental."],
          ["❧", "Temperamentos", "Conheça seus padrões e possibilidades."],
          [
            "♧",
            "Perfil Comportamental",
            "Tenha uma visão integrada do seu perfil.",
          ],
          ["✓", "Meus Testes", "Acompanhe seus testes e resultados."],
        ].map(([glyph, title, body]) => (
          <Pressable
            accessibilityRole="button"
            key={title}
            style={[s.card, s.homeCard]}
            onPress={() => {
              setPage("Testes");
              refresh();
            }}
          >
            <Text style={s.homeSymbol}>{glyph}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{title}</Text>
              <Text style={s.body}>{body}</Text>
            </View>
            <Text style={s.chevron}>›</Text>
          </Pressable>
        ))}
        {data!.notifications.slice(0, 3).map((n: Data) => (
          <Text style={s.notice} key={n.id}>
            {n.message}
          </Text>
        ))}
      </>
    );
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.safe}>
        <StatusBar style="dark" />
        {!ready ? (
          <ActivityIndicator color="#365d31" />
        ) : !session ? (
          <ScrollView contentContainerStyle={s.login}>
            {brand}
            <Text style={s.heading}>App do Estudante</Text>
            <Text style={s.body}>Entre com seu CPF e senha.</Text>
            <Text style={s.label}>CPF</Text>
            <TextInput
              style={s.input}
              value={login}
              onChangeText={setLogin}
              keyboardType="number-pad"
              maxLength={14}
              autoCapitalize="none"
              accessibilityLabel="CPF"
            />
            <Text style={s.label}>Senha</Text>
            <TextInput
              style={s.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              maxLength={128}
              accessibilityLabel="Senha"
            />
            {error && (
              <Text style={s.error} accessibilityRole="alert">
                {error}
              </Text>
            )}
            {button(busy ? "Entrando…" : "Entrar", signIn)}
            {button(
              "Esqueci minha senha / Primeiro acesso",
              async () => {
                try {
                  const result = await call(
                    "auth/request-access",
                    { channel: "student", login: login.replace(/\D/g, "") },
                    "POST",
                    "",
                  );
                  Alert.alert("Recuperar acesso", result.message);
                } catch (e) {
                  setError((e as Error).message);
                }
              },
              true,
            )}
            {button(
              "Quero me matricular",
              () => Linking.openURL(BASE + "/matricula"),
              true,
            )}
          </ScrollView>
        ) : !data ? (
          <View style={s.login}>
            <ActivityIndicator color="#365d31" />
            {error && <Text style={s.error}>{error}</Text>}
            {button("Tentar novamente", refresh, true)}
            {button(
              "Sair",
              async () => {
                await SecureStore.deleteItemAsync("vida-shalom-session");
                setSession("");
              },
              true,
            )}
          </View>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={s.content}
              keyboardShouldPersistTaps="handled"
            >
              {error && (
                <Text style={s.error} accessibilityRole="alert">
                  {error}
                </Text>
              )}
              {content()}
            </ScrollView>
            <LinearGradient colors={["#3b5e2c", "#133522"]} style={s.nav}>
              {[
                ["⌂", "Início"],
                ["▥", "Testes"],
                ["▤", "Conteúdos"],
                ["♙", "Perfil"],
              ].map(([glyph, name]) => (
                <Pressable
                  key={name}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: page === name }}
                  onPress={() => {
                    setPage(name);
                    setError("");
                    if (name === "Testes") refresh();
                  }}
                  style={s.navButton}
                >
                  <Text style={[s.navIcon, page === name ? s.navActive : null]}>
                    {glyph}
                  </Text>
                  <Text style={[s.navText, page === name ? s.navActive : null]}>
                    {name}
                  </Text>
                </Pressable>
              ))}
            </LinearGradient>
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const serif = Platform.OS === "ios" ? "Georgia" : "serif";
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fbf7ec" },
  login: { padding: 28, paddingTop: 35, flexGrow: 1, justifyContent: "center" },
  content: { padding: 22, paddingBottom: 35 },
  logo: { width: 240, height: 170, alignSelf: "center", marginBottom: 20 },
  heading: {
    fontFamily: serif,
    fontSize: 29,
    color: "#183e27",
    marginVertical: 16,
    lineHeight: 35,
  },
  body: { fontSize: 14, color: "#4d5846", lineHeight: 21, marginTop: 6 },
  small: { fontSize: 12, color: "#7a806d", marginVertical: 12, lineHeight: 18 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#35512f",
    marginTop: 20,
    marginBottom: 8,
  },
  input: {
    padding: 15,
    borderWidth: 1,
    borderColor: "#d9d2ba",
    backgroundColor: "#fffdf7",
    borderRadius: 11,
    fontSize: 16,
    color: "#203a26",
  },
  button: {
    backgroundColor: "#315a2b",
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 26,
    alignItems: "center",
    marginTop: 15,
    minHeight: 50,
  },
  buttonText: { fontSize: 14, color: "#fff9df", fontWeight: "600" },
  outline: {
    backgroundColor: "transparent",
    borderColor: "#75885b",
    borderWidth: 1,
  },
  outlineText: { color: "#35542b" },
  disabled: { opacity: 0.5 },
  card: {
    padding: 19,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#e0d8bd",
    backgroundColor: "#fffdf4",
    marginVertical: 7,
    boxShadow: "0 3px 8px #60532610",
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#183e27",
    marginBottom: 3,
  },
  badge: {
    fontSize: 12,
    color: "#6b7e37",
    fontWeight: "600",
    marginVertical: 9,
  },
  link: { color: "#a17e24", fontSize: 13, marginTop: 10 },
  notice: {
    fontSize: 13,
    lineHeight: 20,
    padding: 15,
    backgroundColor: "#f1ebd5",
    color: "#6e714e",
    borderRadius: 10,
    marginVertical: 12,
  },
  error: {
    fontSize: 13,
    lineHeight: 20,
    color: "#a24832",
    backgroundColor: "#fae9df",
    padding: 14,
    borderRadius: 9,
    marginVertical: 10,
  },
  track: {
    height: 10,
    backgroundColor: "#e3ddca",
    borderRadius: 8,
    overflow: "hidden",
  },
  fill: { height: "100%", backgroundColor: "#71934a", borderRadius: 8 },
  question: {
    padding: 17,
    borderRadius: 20,
    backgroundColor: "#fffdf5",
    marginTop: 22,
  },
  answer: {
    borderWidth: 1,
    borderColor: "#d9d5c7",
    borderRadius: 13,
    padding: 16,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    marginVertical: 6,
    backgroundColor: "#faf8ef",
  },
  chosen: { borderColor: "#789a50", backgroundColor: "#ebf0d9" },
  radio: { color: "#4d7738", fontSize: 22 },
  answerText: { fontSize: 15, color: "#2f412d", lineHeight: 22, flex: 1 },
  actions: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  waiting: {
    padding: 25,
    borderWidth: 1,
    borderColor: "#cfb358",
    borderRadius: 20,
    marginVertical: 25,
    backgroundColor: "#faf2dc",
  },
  symbol: { fontSize: 45, textAlign: "center", color: "#b4902f" },
  scale: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginVertical: 10,
  },
  scaleLabel: { fontSize: 12, width: 100, color: "#365332" },
  scaleValue: { fontSize: 12, width: 45, textAlign: "right", color: "#365332" },
  nav: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderColor: "#c8ab51",
  },
  navButton: { flex: 1, alignItems: "center" },
  navIcon: { fontSize: 25, color: "#e5e7ce" },
  navText: { fontSize: 10, color: "#e5e7ce", marginTop: 3 },
  navActive: { color: "#e2c35b" },
  goldLine: {
    height: 3,
    backgroundColor: "#c7aa50",
    marginTop: 20,
    marginBottom: 15,
    borderRadius: 5,
  },
  homeCard: { flexDirection: "row", alignItems: "center", gap: 13 },
  homeSymbol: {
    fontSize: 31,
    color: "#6b853a",
    width: 42,
    textAlign: "center",
  },
  chevron: { fontSize: 28, color: "#7d8a56" },
});
