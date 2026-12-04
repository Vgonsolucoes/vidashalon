"use client";
import { useCallback, useEffect, useState } from "react";
import {
  api,
  Brand,
  Navigation,
  Icon,
  Login,
  Modal,
  Empty,
  Badge,
  Result,
  money,
  date,
  Data,
} from "./ui";
export default function Student() {
  const [data, setData] = useState<Data | null>(null),
    [loaded, setLoaded] = useState(false),
    [page, setPage] = useState("Início"),
    [error, setError] = useState(""),
    [assessment, setAssessment] = useState<Data | null>(null),
    [q, setQ] = useState(0),
    [busy, setBusy] = useState(false),
    [send, setSend] = useState(false),
    [filter, setFilter] = useState("Todos");
  const refresh = useCallback(async () => {
    try {
      setData(await api("student/data"));
      setError("");
    } catch (e) {
      if (
        (e as Error).message.includes("Entre") ||
        (e as Error).message.includes("sessão")
      )
        setData(null);
      else setError((e as Error).message);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  async function open(id: string) {
    setBusy(true);
    setError("");
    try {
      const a = await api("student/assessments/" + id);
      setAssessment(a);
      setQ(
        Math.max(
          0,
          a.questions.findIndex((x: Data) => !a.answers[x.id]),
        ),
      );
      setPage("Avaliação");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function choose(value: string) {
    if (!assessment || busy) return;
    setBusy(true);
    setError("");
    const answers = {
      ...assessment.answers,
      [assessment.questions[q].id]: value,
    };
    try {
      const result = await api(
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
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!assessment) return;
    setBusy(true);
    setError("");
    try {
      await api(`student/assessments/${assessment.id}/submit`, {});
      setSend(false);
      setAssessment(null);
      setPage("Testes");
      await refresh();
    } catch (e) {
      setSend(false);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!loaded) return <div className="loading">Carregando Vida Shalom…</div>;
  if (!data) return <Login channel="student" onLogin={() => refresh()} />;
  const first = data.assessments.find((a: Data) =>
    ["available", "progress", "returned"].includes(a.status),
  );
  function list() {
    const rows = data!.assessments.filter(
      (a: Data) =>
        filter === "Todos" ||
        (filter === "Concluídos"
          ? ["pending", "approved"].includes(a.status)
          : ["available", "progress", "returned"].includes(a.status)),
    );
    return (
      <>
        <div className="mobile-top">
          <h2>Meus Testes</h2>
          <Icon name="leaf" />
        </div>
        <div className="mobile-tabs">
          {["Todos", "Em andamento", "Concluídos"].map((t) => (
            <button
              key={t}
              className={filter === t ? "active" : ""}
              onClick={() => setFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {rows.map((a: Data) => (
          <button
            className="mobile-card assessment-card"
            onClick={() => open(a.id)}
            key={a.id}
            disabled={busy}
          >
            <div className="card-heading">
              <h3>{a.name}</h3>
              <Badge status={a.status} />
            </div>
            <p>
              {a.context} · versão {a.version}
            </p>
            {a.deadline && <p>Prazo: {date(a.deadline)}</p>}
            <span className="text-link">
              {a.status === "approved"
                ? "Ver resultado"
                : a.status === "pending"
                  ? "Acompanhar aprovação"
                  : a.status === "progress"
                    ? "Continuar teste"
                    : "Abrir avaliação"}
            </span>
          </button>
        ))}
        {!rows.length && (
          <Empty
            title="Nenhuma avaliação nesta etapa"
            body="Seu professor liberará os testes para você por aqui."
            icon="check"
          />
        )}
        <button className="outline full" onClick={() => refresh()}>
          Atualizar avaliações
        </button>
      </>
    );
  }
  function body() {
    if (page === "Avaliação" && assessment) {
      const a = assessment;
      return (
        <>
          <div className="mobile-top">
            <button
              className="text-link"
              onClick={() => {
                setAssessment(null);
                setPage("Testes");
                refresh();
              }}
            >
              Voltar
            </button>
            <h3>{a.name}</h3>
          </div>
          {a.feedback && (
            <div className="notice">
              <strong>Orientação do professor</strong>
              <p>{a.feedback}</p>
            </div>
          )}
          {a.status === "pending" ? (
            <div className="waiting-card">
              <Icon name="clock" />
              <h2>
                Aguardando aprovação
                <br />
                do professor
              </h2>
              <p>
                Suas respostas foram enviadas. Aguarde a análise e aprovação
                para acessar seu resultado.
              </p>
            </div>
          ) : a.status === "approved" ? (
            <div className="mobile-card">
              <div className="approved-line">
                <Icon name="check" />
                <strong>Resultado aprovado</strong>
              </div>
              <Result result={a.result} />
            </div>
          ) : (
            <>
              <div className="progress-heading">
                <span>
                  Questão {q + 1} de {a.questions.length}
                </span>
                <strong>
                  {Math.round(
                    (Object.keys(a.answers).length / a.questions.length) * 100,
                  )}
                  %
                </strong>
              </div>
              <div className="progress-track">
                <i
                  style={{
                    width:
                      (Object.keys(a.answers).length / a.questions.length) *
                        100 +
                      "%",
                  }}
                />
              </div>
              <div className="question-card">
                <span className="round-icon">
                  <Icon name="users" />
                </span>
                <h2>{a.questions[q].prompt}</h2>
                <fieldset disabled={busy}>
                  <legend className="sr-only">Selecione uma resposta</legend>
                  {a.questions[q].options.map((o: Data) => (
                    <label
                      className={
                        "answer " +
                        (a.answers[a.questions[q].id] === o.id ? "chosen" : "")
                      }
                      key={o.id}
                    >
                      <input
                        type="radio"
                        name="answer"
                        value={o.id}
                        checked={a.answers[a.questions[q].id] === o.id}
                        onChange={() => choose(o.id)}
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </fieldset>
              </div>
              <div className="question-actions">
                <button
                  className="outline"
                  disabled={busy || q === 0}
                  onClick={() => setQ(q - 1)}
                >
                  Anterior
                </button>
                <button
                  className="primary"
                  disabled={busy || !a.answers[a.questions[q].id]}
                  onClick={() =>
                    q < a.questions.length - 1 ? setQ(q + 1) : setSend(true)
                  }
                >
                  {busy
                    ? "Salvando…"
                    : q === a.questions.length - 1
                      ? "Enviar teste"
                      : "Próxima"}
                </button>
              </div>
              <span className="mobile-disclaimer">
                Respostas salvas automaticamente após cada seleção.
              </span>
            </>
          )}
        </>
      );
    }
    if (page === "Testes") return list();
    if (page === "Conteúdos")
      return (
        <>
          <div className="mobile-top">
            <h2>Conteúdos</h2>
            <Icon name="book" />
          </div>
          {data!.contents.map((c: Data) => (
            <article className="mobile-card" key={c.id}>
              <h3>{c.title}</h3>
              <p className="preserve-text">{c.body}</p>
              {c.url && (
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="outline full"
                >
                  Abrir material
                </a>
              )}
            </article>
          ))}
          {!data!.contents.length && (
            <Empty
              title="Aprender e crescer"
              body="Os materiais publicados pelo professor ficarão disponíveis neste espaço."
              icon="book"
            />
          )}
        </>
      );
    if (page === "Perfil")
      return (
        <>
          <div className="mobile-top">
            <h2>Meu Perfil</h2>
            <Icon name="users" />
          </div>
          <div className="profile-card">
            <span className="avatar large">
              {data!.user.name.slice(0, 2).toUpperCase()}
            </span>
            <h2>{data!.user.name}</h2>
            <p>{data!.user.email}</p>
            <span className="badge">Estudante</span>
          </div>
          <h3>Minhas matrículas</h3>
          {data!.enrollments.map((e: Data) => (
            <div className="mobile-card" key={e.id}>
              <h3>{e.course_name}</h3>
              <p>
                {e.group_name || "Aguardando vínculo com turma"}
                <br />
                {e.teacher_name}
              </p>
              <Badge status={e.payment_status} />
              {e.amount_cents > 0 && e.payment_status !== "approved" && (
                <>
                  <p>{money(e.amount_cents)}</p>
                  <button
                    className="gold full"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const result = await api("student/checkout", {
                          enrollment_id: e.id,
                        });
                        location.href = result.url;
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Pagar com Pix ou cartão
                  </button>
                </>
              )}
            </div>
          ))}
          <button
            className="outline full"
            onClick={async () => {
              await api("auth/logout", { channel: "student" });
              setData(null);
            }}
          >
            Sair da minha conta
          </button>
          <a className="privacy-link" href="/privacidade">
            Privacidade e uso dos dados
          </a>
        </>
      );
    return (
      <>
        <div className="mobile-top">
          <button
            className="icon-button"
            aria-label="Meu perfil"
            onClick={() => setPage("Perfil")}
          >
            <Icon name="users" />
          </button>
          <span className="subtle">Seu espaço de desenvolvimento</span>
        </div>
        <Brand mobile />
        <div className="mobile-welcome">
          <h2>Olá, {data!.user.name.split(" ")[0]}!</h2>
          <p>
            Bem-vindo(a) ao seu espaço de autoconhecimento e desenvolvimento
            comportamental.
          </p>
        </div>
        <div className="mobile-wave" />
        <div className="mobile-home-cards">
          {[
            ["chart", "DISC", "Descubra seu estilo comportamental."],
            [
              "flower",
              "Temperamentos",
              "Conheça seus padrões e possibilidades.",
            ],
            [
              "users",
              "Perfil Comportamental",
              "Tenha uma visão integrada do seu perfil.",
            ],
            ["check", "Meus Testes", "Acompanhe suas avaliações e resultados."],
          ].map(([i, title, description]) => (
            <button
              className="mobile-card mobile-link"
              key={title}
              onClick={() => {
                setPage("Testes");
                setFilter("Todos");
              }}
            >
              <span className="round-icon green">
                <Icon name={i} />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </button>
          ))}
        </div>
        {first && (
          <div className="notice">
            Você tem uma avaliação disponível: <strong>{first.name}</strong>.
          </div>
        )}
        {data!.notifications.slice(0, 3).map((n: Data) => (
          <p className="student-notification" key={n.id}>
            {n.message}
          </p>
        ))}
      </>
    );
  }
  return (
    <>
      <Navigation />
      <main className="mobile-stage">
        <div className="mobile-description">
          <span className="eyebrow">SEU ESPAÇO DE DESENVOLVIMENTO</span>
          <h1>
            Uma jornada.
            <br />
            Muitas <em>descobertas.</em>
          </h1>
          <p>
            Autoconhecimento e aprendizagem,
            <br />
            no seu ritmo e com acompanhamento.
          </p>
          <div className="mobile-feature">
            <Icon name="check" /> Testes liberados pelo professor
          </div>
          <div className="mobile-feature">
            <Icon name="chart" /> Resultados após aprovação
          </div>
          <div className="mobile-feature">
            <Icon name="heart" /> Um olhar para o seu desenvolvimento
          </div>
        </div>
        <div className="phone-wrap">
          <div className="phone">
            <div className="phone-status">
              <span>Vida Shalom</span>
              <span className="phone-island" />
              <span>▮▮▮ ▰</span>
            </div>
            <div className="mobile-content">
              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}
              {body()}
            </div>
            <nav className="mobile-nav" aria-label="Menu do estudante">
              {[
                ["home", "Início"],
                ["chart", "Testes"],
                ["book", "Conteúdos"],
                ["users", "Perfil"],
              ].map(([i, t]) => (
                <button
                  onClick={() => {
                    setPage(t);
                    setError("");
                    if (t === "Testes") refresh();
                  }}
                  className={page === t ? "active" : ""}
                  key={t}
                >
                  <Icon name={i} />
                  <span>{t}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>
      </main>
      {send && (
        <Modal title="Enviar seu teste?" onClose={() => setSend(false)}>
          <p>
            Suas respostas serão enviadas para análise do professor. Você poderá
            visualizar o resultado após a aprovação.
          </p>
          <button className="primary full" disabled={busy} onClick={submit}>
            {busy ? "Enviando…" : "Confirmar envio"}
          </button>
        </Modal>
      )}
    </>
  );
}
