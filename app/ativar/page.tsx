"use client";
import { useEffect, useState } from "react";
import { api, Brand, Navigation } from "../../components/ui";
export default function Activate() {
  const [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [done, setDone] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setToken(new URLSearchParams(location.hash.slice(1)).get("token") || "");
    history.replaceState(null, "", "/ativar");
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (data.get("password") !== data.get("confirm")) {
      setError("As senhas precisam ser iguais.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("auth/activate", { token, password: data.get("password") });
      setToken("");
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Navigation />
      <main className="enrollment-stage">
        <section className="login-card">
          <Brand />
          <h1>{done ? "Acesso ativado" : "Defina sua senha"}</h1>
          {done ? (
            <>
              <p>
                Sua senha foi definida. Alunos entram pelo CPF no aplicativo;
                professores entram pelo e-mail no painel.
              </p>
              <a className="primary full" href="/estudante">
                Sou estudante
              </a>
              <a className="outline full" href="/painel">
                Sou professor / administrador
              </a>
            </>
          ) : (
            <form onSubmit={submit}>
              <p>
                Use pelo menos 12 caracteres. Este link só pode ser usado uma
                vez.
              </p>
              <label>
                Nova senha
                <input
                  type="password"
                  name="password"
                  minLength={12}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </label>
              <label>
                Confirmar senha
                <input
                  type="password"
                  name="confirm"
                  minLength={12}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </label>
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <button className="primary full" disabled={busy || !token}>
                {busy ? "Salvando…" : "Definir senha"}
              </button>
              {!token && (
                <p className="notice">
                  Abra o link completo recebido por e-mail ou solicite um novo
                  acesso.
                </p>
              )}
            </form>
          )}
        </section>
      </main>
    </>
  );
}
