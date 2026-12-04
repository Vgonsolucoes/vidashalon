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
const menu = [
  ["home", "Dashboard"],
  ["chart", "DISC"],
  ["flower", "Temperamentos"],
  ["leaf", "Cruzamento de Temperamentos"],
  ["users", "Perfil Comportamental"],
  ["users", "Avaliação 360"],
  ["book", "Ambiente de Trabalho"],
  ["home", "Família"],
  ["users", "Social"],
  ["users", "Alunos"],
  ["users", "Professores"],
  ["book", "Cursos e Turmas"],
  ["check", "Aprovações"],
  ["book", "Conteúdos"],
  ["chart", "Relatórios"],
  ["wallet", "Financeiro"],
  ["settings", "Configurações"],
];
export default function Panel() {
  const [data, setData] = useState<Data | null>(null),
    [loaded, setLoaded] = useState(false),
    [section, setSection] = useState("Dashboard"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [dialog, setDialog] = useState(""),
    [selected, setSelected] = useState<Data | null>(null),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [finance, setFinance] = useState<Data | null>(null),
    [context, setContext] = useState("Trabalho");
  const refresh = useCallback(async () => {
    try {
      setData(await api("panel/data"));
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
  useEffect(() => {
    if (data && section === "Financeiro")
      api("panel/finance")
        .then(setFinance)
        .catch((e) => setError(e.message));
  }, [section, data]);
  const close = useCallback(() => {
    setDialog("");
    setSelected(null);
  }, []);
  async function action(path: string, body: Data = {}, method = "POST") {
    setBusy(true);
    setError("");
    try {
      const result = await api(path, body, method);
      close();
      await refresh();
      setNotice("Operação concluída.");
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function review(a: Data) {
    try {
      setSelected(await api("panel/assessments/" + a.id));
      setDialog("review");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!loaded) return <div className="loading">Carregando Vida Shalom…</div>;
  if (!data) return <Login channel="panel" onLogin={() => refresh()} />;
  const admin = data.user.role === "admin";
  const visibleMenu = menu.filter(
    ([, name]) =>
      admin || !["Financeiro", "Professores", "Configurações"].includes(name),
  );
  const approved = data.assessments.filter(
      (a: Data) => a.status === "approved",
    ),
    pending = data.assessments.filter((a: Data) => a.status === "pending");
  function metric(
    i: string,
    label: string,
    value: string | number,
    sub: string,
  ) {
    return (
      <article className="metric" key={label}>
        <span className="metric-icon">
          <Icon name={i} />
        </span>
        <div>
          <strong>{value}</strong>
          <span>{label}</span>
          <small>{sub}</small>
        </div>
      </article>
    );
  }
  function assessmentTable(rows: Data[]) {
    return rows.length ? (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Aluno</th>
              <th>Avaliação</th>
              <th>Contexto</th>
              <th>Status</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>{a.student_name}</td>
                <td>{a.name}</td>
                <td>{a.context}</td>
                <td>
                  <Badge status={a.status} />
                </td>
                <td>
                  <button className="outline small" onClick={() => review(a)}>
                    Abrir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty
        title="Nenhuma avaliação"
        body="As avaliações liberadas para suas turmas aparecerão aqui."
        icon="check"
      />
    );
  }
  function contents() {
    if (section === "Dashboard")
      return (
        <>
          <div className="metrics">
            {metric(
              "users",
              "Alunos matriculados",
              new Set(data!.enrollments.map((e: Data) => e.user_id)).size,
              "Na sua área de acompanhamento",
            )}
            {metric(
              "check",
              "Avaliações enviadas",
              pending.length + approved.length,
              "Aguardando revisão ou aprovadas",
            )}
            {metric(
              "chart",
              "Taxa de conclusão",
              data!.assessments.length
                ? Math.round(
                    ((pending.length + approved.length) /
                      data!.assessments.length) *
                      100,
                  ) + "%"
                : "—",
              "Das avaliações liberadas",
            )}
            {metric(
              "flower",
              "Resultados aprovados",
              approved.length,
              "Disponíveis aos alunos",
            )}
          </div>
          <div className="dashboard-charts">
            <section className="card">
              <h2>Avaliações por ferramenta</h2>
              {data!.assessments.length ? (
                <div className="real-chart">
                  {["DISC", "TEMPERAMENT", "PROFILE", "360", "CROSS"].map(
                    (kind) => {
                      const count = data!.assessments.filter(
                        (a: Data) => a.kind === kind,
                      ).length;
                      return (
                        <div key={kind}>
                          <span>{kind}</span>
                          <div className="bar">
                            <i
                              style={{
                                width:
                                  (count / data!.assessments.length) * 100 +
                                  "%",
                              }}
                            />
                          </div>
                          <b>{count}</b>
                        </div>
                      );
                    },
                  )}
                </div>
              ) : (
                <Empty
                  title="Uma nova jornada"
                  body="Libere o primeiro instrumento aprovado para começar."
                />
              )}
            </section>
            <section className="card">
              <h2>Acompanhamento</h2>
              <div className="progress-summary">
                <span className="big-number">{pending.length}</span>
                <h3>avaliações aguardando sua revisão</h3>
                <button
                  className="outline small"
                  onClick={() => setSection("Aprovações")}
                >
                  Ver aprovações
                </button>
              </div>
            </section>
            <section className="card">
              <h2>Resultados e desenvolvimento</h2>
              <Empty
                title={
                  approved.length
                    ? `${approved.length} resultado(s) aprovado(s)`
                    : "Conhecer para desenvolver"
                }
                body="Os gráficos de perfil serão formados a partir dos instrumentos aprovados e das avaliações concluídas."
                icon="chart"
              />
            </section>
          </div>
          <section className="card overview360">
            <div className="card-heading">
              <h2>
                <span className="gold-text">360°</span> Sua avaliação em
                contexto
              </h2>
              <div className="segmented">
                {["Trabalho", "Família", "Social"].map((c) => (
                  <button
                    key={c}
                    className={context === c ? "active" : ""}
                    onClick={() => setContext(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <p>
              {context === "Trabalho"
                ? "Comunicação, colaboração e desenvolvimento da equipe."
                : context === "Família"
                  ? "Escuta, convivência e fortalecimento de vínculos."
                  : "Conexões e relações interpessoais."}
            </p>
            <span className="subtle">
              Avaliações por múltiplos avaliadores aguardam definição
              metodológica e regras de confidencialidade.
            </span>
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Avaliações recentes</h2>
              <button
                className="text-link"
                onClick={() => setSection("Aprovações")}
              >
                Ver aprovações
              </button>
            </div>
            {assessmentTable(data!.assessments.slice(0, 8))}
          </section>
        </>
      );
    if (section === "Alunos")
      return (
        <section className="card">
          <div className="card-heading">
            <h2>Alunos matriculados</h2>
            <a
              className="outline small"
              href="/matricula"
              target="_blank"
              rel="noreferrer"
            >
              Link de matrícula
            </a>
          </div>
          <input
            className="search-input"
            aria-label="Buscar aluno"
            placeholder="Buscar por nome ou e-mail"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {data!.enrollments.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Aluno</th>
                    <th>Contato</th>
                    <th>Curso / Turma</th>
                    <th>Pagamento</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.enrollments
                    .filter((e: Data) =>
                      (e.name + " " + e.email)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((e: Data) => (
                      <tr key={e.id}>
                        <td>
                          <strong>{e.name}</strong>
                          <small>CPF {e.cpf}</small>
                        </td>
                        <td>
                          {e.email}
                          <small>{e.phone}</small>
                        </td>
                        <td>
                          {e.course_name}
                          <small>{e.group_name || "Sem turma"}</small>
                        </td>
                        <td>
                          <Badge status={e.payment_status} />
                        </td>
                        <td>
                          <button
                            className="outline small"
                            onClick={() => {
                              setSelected(e);
                              setDialog("assign");
                            }}
                          >
                            Vincular turma
                          </button>
                          {admin && (
                            <button
                              className="text-link small"
                              onClick={() =>
                                action("panel/mail", { user_id: e.user_id })
                              }
                            >
                              Reenviar acesso
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="Nenhum aluno matriculado"
              body="Compartilhe o link de matrícula para receber seus alunos."
              icon="users"
            />
          )}
        </section>
      );
    if (section === "Professores")
      return (
        <section className="card">
          <div className="card-heading">
            <h2>Equipe de professores</h2>
            <button
              className="primary small"
              onClick={() => setDialog("teacher")}
            >
              Cadastrar professor
            </button>
          </div>
          {data!.teachers.map((t: Data) => (
            <div className="setting" key={t.id}>
              <div>
                <h3>{t.name}</h3>
                <p>{t.email}</p>
              </div>
              <Badge
                status={t.role === "admin" ? "Administrador" : "Professor"}
              />
            </div>
          ))}
        </section>
      );
    if (section === "Cursos e Turmas")
      return (
        <>
          <div className="actions section-actions">
            <button className="primary" onClick={() => setDialog("group")}>
              Criar turma
            </button>
            {admin && (
              <button className="outline" onClick={() => setDialog("course")}>
                Cadastrar curso
              </button>
            )}
          </div>
          <div className="two-columns">
            <section className="card">
              <h2>Cursos</h2>
              {data!.courses.map((c: Data) => (
                <div className="setting" key={c.id}>
                  <div>
                    <h3>{c.name}</h3>
                    <p>{c.description}</p>
                    <span className="badge">
                      {c.price_cents ? money(c.price_cents) : "Gratuito"}
                      {!c.active ? " · Inativo" : ""}
                    </span>
                  </div>
                  {admin && (
                    <button
                      className="text-link"
                      onClick={() => {
                        setSelected(c);
                        setDialog("course");
                      }}
                    >
                      Editar
                    </button>
                  )}
                </div>
              ))}
              {!data!.courses.length && (
                <Empty
                  title="Cadastre seu primeiro curso"
                  body="Cursos podem ser gratuitos ou pagos."
                  icon="book"
                />
              )}
            </section>
            <section className="card">
              <h2>Turmas</h2>
              {data!.groups.map((g: Data) => (
                <div className="setting" key={g.id}>
                  <div>
                    <h3>{g.name}</h3>
                    <p>
                      {g.course_name}
                      <br />
                      {g.teacher_name}
                    </p>
                  </div>
                  <span className="badge">
                    {
                      data!.enrollments.filter((e: Data) => e.group_id === g.id)
                        .length
                    }{" "}
                    alunos
                  </span>
                </div>
              ))}
              {!data!.groups.length && (
                <Empty
                  title="Nenhuma turma"
                  body="Crie uma turma e atribua seu professor."
                  icon="users"
                />
              )}
            </section>
          </div>
        </>
      );
    if (section === "Aprovações")
      return (
        <section className="card">
          <div className="card-heading">
            <h2>Resultados para revisão</h2>
            <span className="badge amber">{pending.length} pendente(s)</span>
          </div>
          {assessmentTable(pending)}
        </section>
      );
    if (section === "Conteúdos")
      return (
        <section className="card">
          <h2>Materiais de apoio</h2>
          <p>Publique textos e links para os alunos da sua turma.</p>
          <button className="primary" onClick={() => setDialog("content")}>
            Publicar conteúdo
          </button>
        </section>
      );
    if (section === "Relatórios")
      return (
        <section className="card">
          <div className="card-heading">
            <h2>Relatórios de acompanhamento</h2>
            <button
              className="outline small"
              onClick={() => {
                const rows = [
                  [
                    "Aluno",
                    "Avaliação",
                    "Contexto",
                    "Status",
                    "Enviada",
                    "Aprovada",
                  ],
                  ...data!.assessments.map((a: Data) => [
                    a.student_name,
                    a.name,
                    a.context,
                    a.status,
                    date(a.submitted_at),
                    date(a.approved_at),
                  ]),
                ];
                const csv =
                  "\ufeff" +
                  rows
                    .map((r) =>
                      r
                        .map(
                          (v: string) =>
                            '"' +
                            String(v)
                              .replace(/^[=+@-]/, "'")
                              .replace(/"/g, '""') +
                            '"',
                        )
                        .join(";"),
                    )
                    .join("\r\n");
                const url = URL.createObjectURL(
                  new Blob([csv], { type: "text/csv;charset=utf-8" }),
                );
                const link = document.createElement("a");
                link.href = url;
                link.download = "vida-shalom-avaliacoes.csv";
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Exportar CSV
            </button>
          </div>
          {assessmentTable(data!.assessments)}
        </section>
      );
    if (section === "Financeiro")
      return finance ? (
        <>
          <div className="metrics">
            {metric(
              "wallet",
              "Recebido via Mercado Pago",
              money(
                finance.payments
                  .filter((p: Data) => p.status === "approved")
                  .reduce(
                    (n: number, p: Data) =>
                      n + p.amount_cents - (p.refunded_cents || 0),
                    0,
                  ),
              ),
              "Pagamentos confirmados",
            )}
            {metric(
              "clock",
              "A receber",
              money(
                finance.pending.reduce(
                  (n: number, e: Data) => n + e.amount_cents,
                  0,
                ),
              ),
              "Matrículas pendentes",
            )}
            {metric(
              "chart",
              "Entradas manuais",
              money(
                finance.ledger
                  .filter((l: Data) => l.type === "income")
                  .reduce((n: number, l: Data) => n + l.amount_cents, 0),
              ),
              "Lançamentos internos",
            )}
            {metric(
              "wallet",
              "Despesas",
              money(
                finance.ledger
                  .filter((l: Data) => l.type === "expense")
                  .reduce((n: number, l: Data) => n + l.amount_cents, 0),
              ),
              "Lançamentos internos",
            )}
          </div>
          <section className="card">
            <div className="card-heading">
              <h2>Movimentações</h2>
              <button
                className="primary small"
                onClick={() => setDialog("ledger")}
              >
                Novo lançamento
              </button>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Descrição</th>
                    <th>Tipo / Status</th>
                    <th>Valor</th>
                    <th>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {finance.ledger.map((l: Data) => (
                    <tr key={l.id}>
                      <td>{l.description}</td>
                      <td>{l.type === "income" ? "Receita" : "Despesa"}</td>
                      <td>{money(l.amount_cents)}</td>
                      <td>{date(l.occurred_at)}</td>
                    </tr>
                  ))}
                  {finance.payments.map((p: Data) => (
                    <tr key={p.id}>
                      <td>
                        {p.name} · {p.course_name}
                      </td>
                      <td>
                        <Badge status={p.status} />
                      </td>
                      <td>
                        {money(
                          p.status === "approved"
                            ? p.amount_cents - (p.refunded_cents || 0)
                            : 0,
                        )}
                        {p.refunded_cents > 0 && (
                          <small>Estornado: {money(p.refunded_cents)}</small>
                        )}
                      </td>
                      <td>{date(p.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!finance.ledger.length && !finance.payments.length && (
              <Empty
                title="Nenhuma movimentação"
                body="Pagamentos confirmados e lançamentos financeiros aparecerão aqui."
                icon="wallet"
              />
            )}
          </section>
          <section className="card">
            <h2>Contas a receber</h2>
            {finance.pending.map((e: Data) => (
              <div className="setting" key={e.id}>
                <div>
                  <h3>{e.name}</h3>
                  <p>{e.course_name}</p>
                </div>
                <strong>{money(e.amount_cents)}</strong>
              </div>
            ))}
          </section>
        </>
      ) : (
        <p>Carregando financeiro…</p>
      );
    if (section === "Configurações")
      return (
        <>
          <section className="card">
            <h2>Integrações e acesso</h2>
            {[
              ["E-mail transacional", data!.integrations.email],
              ["Mercado Pago", data!.integrations.payments],
              ["PostgreSQL", data!.integrations.postgres],
            ].map(([label, configured]) => (
              <div className="setting" key={String(label)}>
                <h3>{String(label)}</h3>
                <Badge status={configured ? "Configurado" : "A configurar"} />
              </div>
            ))}
            <p className="subtle">
              E-mails:{" "}
              {data!.integrations.mail_queue
                .map((q: Data) => `${q.status}: ${q.count}`)
                .join(" · ") || "Sem envios"}
            </p>
            <button
              className="outline"
              disabled={busy}
              onClick={() => action("panel/mail")}
            >
              Processar fila de e-mails
            </button>
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Instrumentos versionados</h2>
              <button
                className="primary small"
                onClick={() => setDialog("instrument")}
              >
                Importar instrumento
              </button>
            </div>
            <p>
              Importe apenas materiais autorizados e confirme a metodologia
              antes da liberação.
            </p>
            {data!.instruments.map((i: Data) => (
              <div className="setting" key={i.id}>
                <div>
                  <h3>{i.name}</h3>
                  <p>
                    {i.kind} · versão {i.version}
                  </p>
                </div>
                {i.approved_at ? (
                  <Badge status="Aprovado" />
                ) : (
                  <button
                    className="outline small"
                    onClick={async () => {
                      try {
                        setSelected(await api("panel/instruments/" + i.id));
                        setDialog("approve-instrument");
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Revisar metodologia
                  </button>
                )}
              </div>
            ))}
          </section>
        </>
      );
    const kind: Record<string, string> = {
      DISC: "DISC",
      Temperamentos: "TEMPERAMENT",
      "Cruzamento de Temperamentos": "CROSS",
      "Perfil Comportamental": "PROFILE",
      "Avaliação 360": "360",
    };
    return (
      <section className="card module-intro">
        <span className="round-icon">
          <Icon name={section === "DISC" ? "chart" : "flower"} />
        </span>
        <h2>{section}</h2>
        <p>
          Conheça as formas de agir e se relacionar nos contextos de trabalho,
          família e vida social.
        </p>
        {["Avaliação 360", "Cruzamento de Temperamentos"].includes(section) ? (
          <div className="notice">
            Esta ferramenta aguarda os materiais e as regras metodológicas
            específicos. Não está disponível para aplicação nesta versão.
          </div>
        ) : (
          <>
            <button className="primary" onClick={() => setDialog("release")}>
              Liberar avaliação
            </button>
            <div style={{ marginTop: 25 }}>
              {assessmentTable(
                data!.assessments.filter((a: Data) =>
                  kind[section]
                    ? a.kind === kind[section]
                    : a.context ===
                      {
                        "Ambiente de Trabalho": "Trabalho",
                        Família: "Família",
                        Social: "Social",
                      }[section],
                ),
              )}
            </div>
          </>
        )}
      </section>
    );
  }
  async function formSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    let body: Data = { ...fields };
    let path = "";
    let method = "POST";
    if (dialog === "teacher") path = "panel/teachers";
    if (dialog === "course") {
      path = "panel/courses" + (selected ? "/" + selected.id : "");
      method = selected ? "PUT" : "POST";
      body = {
        ...body,
        price_cents: Math.round(Number(fields.price) * 100),
        active: fields.active === "on",
      };
    }
    if (dialog === "group") path = "panel/groups";
    if (dialog === "assign") {
      path = "panel/enrollments/" + selected!.id;
      method = "PUT";
    }
    if (dialog === "release") path = "panel/assessments";
    if (dialog === "content") path = "panel/contents";
    if (dialog === "ledger") {
      path = "panel/ledger";
      body = { ...body, amount_cents: Math.round(Number(fields.amount) * 100) };
    }
    if (dialog === "instrument") {
      path = "panel/instruments";
      try {
        body = { ...body, definition: JSON.parse(String(fields.definition)) };
      } catch {
        setError("A definição precisa ser um JSON válido.");
        return;
      }
    }
    if (dialog === "approve-instrument") {
      path = `panel/instruments/${selected!.id}/approve`;
      body = { confirm: fields.confirm === "on" };
    }
    if (path) await action(path, body, method);
  }
  const dialogTitles: Record<string, string> = {
    teacher: "Cadastrar professor",
    course: selected ? "Editar curso" : "Cadastrar curso",
    group: "Criar turma",
    assign: "Vincular à turma",
    release: "Liberar avaliação",
    content: "Publicar conteúdo",
    ledger: "Lançamento financeiro",
    instrument: "Importar instrumento",
    review: "Revisar avaliação",
    "approve-instrument": "Aprovar metodologia",
  };
  return (
    <>
      <Navigation />
      <div className="admin-shell">
        <header className="admin-header">
          <Brand />
          <span className="header-tagline">
            DESENVOLVIMENTO HUMANO
            <br />E SAÚDE EMOCIONAL
          </span>
          <div className="header-right">
            <span className="avatar">
              {data.user.name.slice(0, 2).toUpperCase()}
            </span>
            <span>
              <strong>{data.user.name}</strong>
              <small>{admin ? "Administrador" : "Professor"}</small>
            </span>
            <button
              className="icon-button"
              aria-label="Sair"
              onClick={async () => {
                await api("auth/logout", { channel: "panel" });
                setData(null);
              }}
            >
              <Icon name="logout" />
            </button>
          </div>
        </header>
        <aside className="sidebar">
          <nav aria-label="Menu administrativo">
            {visibleMenu.map(([i, name]) => (
              <button
                aria-label={name}
                title={name}
                className={section === name ? "selected" : ""}
                onClick={() => {
                  setSection(name);
                  setNotice("");
                  setError("");
                }}
                key={name}
              >
                <Icon name={i} />
                <span>{name}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            Cuidar de pessoas.
            <br />
            Desenvolver potencial.
          </div>
        </aside>
        <main className="admin-main">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                VIDA SHALOM / {section.toUpperCase()}
              </span>
              <h1>
                {section === "Dashboard" ? (
                  <>
                    Bem-vindo(a), <em>{data.user.name.split(" ")[0]}!</em>
                  </>
                ) : (
                  section
                )}
              </h1>
              <p>Acompanhe a jornada de desenvolvimento dos seus alunos.</p>
            </div>
            <button className="primary" onClick={() => setDialog("release")}>
              <Icon name="plus" /> Nova avaliação
            </button>
          </div>
          {error && !dialog && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          {contents()}
          <div className="panel-foot">
            <Icon name="leaf" /> Vida Shalom • Desenvolvimento humano e saúde
            emocional
          </div>
        </main>
      </div>
      {dialog && (
        <Modal title={dialogTitles[dialog]} onClose={close}>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {dialog === "review" && selected ? (
            <>
              <p>
                Instrumento: {selected.instrument.name} · versão{" "}
                {selected.instrument.version}
              </p>
              <div className="review-answers">
                {selected.instrument.definition.questions.map((q: Data) => (
                  <div key={q.id}>
                    <strong>{q.prompt}</strong>
                    <p>
                      {q.options.find(
                        (o: Data) => o.id === selected.answers[q.id],
                      )?.label || "Sem resposta"}
                    </p>
                  </div>
                ))}
              </div>
              {selected.result && <Result result={selected.result} />}
              <p>
                Status: <Badge status={selected.status} />
              </p>
              {selected.status === "pending" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    action(`panel/assessments/${selected.id}/approve`, {
                      feedback: fd.get("feedback"),
                    });
                  }}
                >
                  <label>
                    Devolutiva do professor
                    <textarea
                      name="feedback"
                      id="review-feedback"
                      maxLength={3000}
                    />
                  </label>
                  <button className="primary full" disabled={busy}>
                    Aprovar resultado
                  </button>
                  <button
                    type="button"
                    className="outline full"
                    disabled={busy}
                    onClick={() =>
                      action(`panel/assessments/${selected.id}/return`, {
                        feedback: (
                          document.getElementById(
                            "review-feedback",
                          ) as HTMLTextAreaElement
                        ).value,
                      })
                    }
                  >
                    Devolver para revisão
                  </button>
                </form>
              )}
            </>
          ) : (
            <form onSubmit={formSubmit}>
              {dialog === "teacher" && (
                <>
                  <label>
                    Nome completo
                    <input name="name" required minLength={3} maxLength={100} />
                  </label>
                  <label>
                    E-mail
                    <input name="email" type="email" required maxLength={200} />
                  </label>
                  <label>
                    Telefone
                    <input name="phone" maxLength={20} />
                  </label>
                  <p className="notice">
                    O professor receberá um link para definir sua senha.
                  </p>
                </>
              )}
              {dialog === "course" && (
                <>
                  <label>
                    Nome do curso
                    <input
                      name="name"
                      required
                      defaultValue={selected?.name}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Descrição
                    <textarea
                      name="description"
                      defaultValue={selected?.description}
                      maxLength={2000}
                    />
                  </label>
                  <label>
                    Valor (R$) — use zero para gratuito
                    <input
                      name="price"
                      type="number"
                      required
                      min="0"
                      max="1000000"
                      step="0.01"
                      defaultValue={selected ? selected.price_cents / 100 : 0}
                    />
                  </label>
                  <label className="checkbox">
                    <input
                      name="active"
                      type="checkbox"
                      defaultChecked={selected ? !!selected.active : true}
                    />{" "}
                    Curso ativo para matrículas
                  </label>
                </>
              )}
              {dialog === "group" && (
                <>
                  <label>
                    Nome da turma
                    <input name="name" required maxLength={100} />
                  </label>
                  <label>
                    Curso
                    <select name="course_id" required>
                      {data.courses
                        .filter((c: Data) => c.active)
                        .map((c: Data) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {admin && (
                    <label>
                      Professor
                      <select name="teacher_id" required>
                        {data.teachers.map((t: Data) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              {dialog === "assign" && (
                <>
                  <p>Aluno: {selected?.name}</p>
                  <label>
                    Turma
                    <select name="group_id" required>
                      {data.groups
                        .filter(
                          (g: Data) => g.course_id === selected?.course_id,
                        )
                        .map((g: Data) => (
                          <option value={g.id} key={g.id}>
                            {g.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <p className="subtle">
                    São exibidas somente turmas do curso da matrícula.
                  </p>
                </>
              )}
              {dialog === "release" && (
                <>
                  <label>
                    Aluno / matrícula
                    <select name="enrollment_id" required>
                      {data.enrollments
                        .filter(
                          (e: Data) =>
                            e.group_id &&
                            (e.amount_cents === 0 ||
                              e.payment_status === "approved"),
                        )
                        .map((e: Data) => (
                          <option value={e.id} key={e.id}>
                            {e.name} — {e.course_name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Instrumento aprovado
                    <select name="instrument_id" required>
                      {data.instruments
                        .filter((i: Data) => i.approved_at)
                        .map((i: Data) => (
                          <option key={i.id} value={i.id}>
                            {i.name} · {i.version}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Contexto
                    <select name="context">
                      {["Trabalho", "Família", "Social"].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Prazo (opcional)
                    <input name="deadline" type="datetime-local" />
                  </label>
                  {!data.instruments.some((i: Data) => i.approved_at) && (
                    <div className="notice">
                      Nenhum instrumento aprovado. O administrador deve importar
                      e aprovar os materiais metodológicos.
                    </div>
                  )}
                </>
              )}
              {dialog === "content" && (
                <>
                  <label>
                    Turma
                    <select name="group_id" required>
                      {data.groups.map((g: Data) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Título
                    <input name="title" required maxLength={150} />
                  </label>
                  <label>
                    Conteúdo
                    <textarea name="body" required maxLength={10000} rows={6} />
                  </label>
                  <label>
                    Link HTTPS (opcional)
                    <input name="url" type="url" maxLength={2000} />
                  </label>
                </>
              )}
              {dialog === "ledger" && (
                <>
                  <label>
                    Tipo
                    <select name="type">
                      <option value="income">Receita</option>
                      <option value="expense">Despesa</option>
                    </select>
                  </label>
                  <label>
                    Descrição
                    <input name="description" required maxLength={200} />
                  </label>
                  <label>
                    Valor (R$)
                    <input
                      name="amount"
                      type="number"
                      step="0.01"
                      required
                      min="0.01"
                      max="1000000"
                    />
                  </label>
                  <label>
                    Data
                    <input name="date" type="date" required />
                  </label>
                </>
              )}
              {dialog === "instrument" && (
                <>
                  <label>
                    Nome
                    <input name="name" required maxLength={150} />
                  </label>
                  <label>
                    Ferramenta
                    <select name="kind">
                      {["DISC", "TEMPERAMENT", "PROFILE", "CROSS", "360"].map(
                        (k) => (
                          <option key={k}>{k}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    Versão
                    <input name="version" required maxLength={30} />
                  </label>
                  <label>
                    Definição JSON
                    <textarea
                      name="definition"
                      required
                      rows={10}
                      spellCheck={false}
                    />
                  </label>
                  <p className="notice">
                    O formato e o método de cálculo estão documentados em
                    METODOLOGIA.md. Importar não aprova nem libera a aplicação.
                  </p>
                </>
              )}
              {dialog === "approve-instrument" && (
                <>
                  <p>
                    <strong>{selected?.name}</strong> · versão{" "}
                    {selected?.version}
                  </p>
                  <p>
                    Fonte: {selected?.definition.source}
                    <br />
                    Responsável: {selected?.definition.responsible}
                  </p>
                  <div className="review-answers">
                    {selected?.definition.questions.map((q: Data) => (
                      <div key={q.id}>
                        <strong>{q.prompt}</strong>
                        {q.options.map((o: Data) => (
                          <p key={o.id}>
                            {o.label} — {JSON.stringify(o.scores)}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="review-answers">
                    {selected?.definition.interpretations.map((i: Data) => (
                      <div key={i.scale}>
                        <strong>{i.title}</strong>
                        <p>{i.body}</p>
                      </div>
                    ))}
                  </div>
                  <label className="checkbox">
                    <input name="confirm" type="checkbox" required /> Confirmo a
                    autorização de uso e a validação da metodologia, das
                    pontuações e das interpretações por responsável habilitado.
                  </label>
                </>
              )}
              <button className="primary full" disabled={busy}>
                {busy
                  ? "Salvando…"
                  : dialog === "approve-instrument"
                    ? "Aprovar metodologia"
                    : "Salvar"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
