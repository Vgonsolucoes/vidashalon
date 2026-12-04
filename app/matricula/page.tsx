"use client";
import { useEffect, useState } from "react";
import { api, Brand, Navigation, money, Data } from "../../components/ui";
export default function Enrollment() {
  const [courses, setCourses] = useState<Data[]>([]),
    [error, setError] = useState(""),
    [done, setDone] = useState<Data | null>(null),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api("courses")
      .then(setCourses)
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true));
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    try {
      setDone(
        await api("enroll", { ...fields, consent: fields.consent === "on" }),
      );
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
        <section className="login-card enrollment-card">
          <Brand />
          {done ? (
            <>
              <h1>Matrícula registrada!</h1>
              <p>{done.message}</p>
              {done.email_status === "configuration_pending" && (
                <div className="notice">
                  O envio de e-mail aguarda a configuração da equipe. Seu
                  cadastro foi salvo; você poderá solicitar um novo link na tela
                  de acesso.
                </div>
              )}
              <a className="primary full" href="/estudante">
                Acessar área do estudante
              </a>
            </>
          ) : (
            <>
              <span className="eyebrow">COMECE SUA JORNADA</span>
              <h1>Sua matrícula</h1>
              <p>
                Preencha os dados para iniciar seu caminho de autoconhecimento.
              </p>
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              {loaded && !courses.length ? (
                <div className="notice">
                  As matrículas serão abertas assim que a equipe publicar os
                  cursos.
                </div>
              ) : (
                <form onSubmit={submit}>
                  <label>
                    Nome completo
                    <input
                      name="name"
                      required
                      minLength={3}
                      maxLength={100}
                      autoComplete="name"
                    />
                  </label>
                  <div className="form-grid">
                    <label>
                      CPF
                      <input
                        name="cpf"
                        required
                        inputMode="numeric"
                        maxLength={14}
                        placeholder="000.000.000-00"
                      />
                    </label>
                    <label>
                      Telefone com DDD
                      <input
                        name="phone"
                        required
                        inputMode="tel"
                        maxLength={20}
                        autoComplete="tel"
                      />
                    </label>
                  </div>
                  <label>
                    E-mail
                    <input
                      name="email"
                      required
                      type="email"
                      maxLength={200}
                      autoComplete="email"
                    />
                  </label>
                  <label>
                    Curso
                    <select name="course_id" required>
                      {courses.map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.name} —{" "}
                          {c.price_cents ? money(c.price_cents) : "Gratuito"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="checkbox">
                    <input type="checkbox" name="consent" required />
                    <span>
                      Li as{" "}
                      <a href="/privacidade" target="_blank" rel="noreferrer">
                        informações de privacidade e uso da plataforma
                      </a>{" "}
                      e estou ciente do uso dos meus dados para matrícula,
                      acesso e acompanhamento.
                    </span>
                  </label>
                  <button
                    className="gold full"
                    disabled={busy || !courses.length}
                  >
                    {busy ? "Registrando…" : "Confirmar matrícula"}
                  </button>
                </form>
              )}
              <a className="text-link full" href="/estudante">
                Já sou aluno
              </a>
            </>
          )}
        </section>
      </main>
    </>
  );
}
