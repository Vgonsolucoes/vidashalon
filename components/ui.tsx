"use client";
import { useEffect, useState } from "react";
export type Data = Record<string, any>;
export async function api(path: string, body?: unknown, method?: string) {
  const response = await fetch("/api/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: body ? { "Content-Type": "application/json" } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir.");
  return data;
}
export const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
export const date = (stamp: number | string) =>
  stamp ? new Date(Number(stamp)).toLocaleDateString("pt-BR") : "—";
export function Brand({ mobile = false }: { mobile?: boolean }) {
  return (
    <a href="/" className={"brand " + (mobile ? "mobile-logo" : "")}>
      <img
        src="/assets/logo.png"
        alt="Vida Shalom — desenvolvimento humano e saúde emocional"
      />
    </a>
  );
}
const icons: Record<string, string> = {
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87",
  leaf: "M20 3C8 1 1 9 5 16s16 3 15-13Z M4 21 16 8",
  chart: "M4 21V13h4v8 M10 21V7h4v14 M16 21V3h4v18",
  book: "M12 5v16 M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-3-1-7-2-10 1Z",
  check: "m6 12 4 4 8-8 M22 12a10 10 0 1 1-5-9",
  clock: "M12 8v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  flower:
    "M12 12C3 12 3 0 9 3l3 9c0-12 12-12 9-6l-9 6c12 0 12 12 6 9l-6-9c0 12-12 12-9 6z",
  wallet: "M3 6h17v15H3z M3 6V3h14 M15 11h6v5h-6z",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M9 2h6l1 4 4 1 2 5-3 3v4l-5 3-3-2-4 1-4-5 2-4-1-3 5-3Z",
  logout: "M9 4H3v16h6 M9 12h12 m-4-4 4 4-4 4",
  plus: "M12 4v16 M4 12h16",
  heart:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
};
export function Icon({ name }: { name: string }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name] || icons.leaf} />
    </svg>
  );
}
export function Navigation() {
  return (
    <div className="reviewbar">
      <span>
        VIDA SHALOM{" "}
        <span className="review-detail">
          • Desenvolvimento humano e saúde emocional
        </span>
      </span>
      <nav aria-label="Áreas">
        <a href="/">Site</a>
        <a href="/painel">Painel do professor</a>
        <a href="/estudante">App do estudante</a>
      </nav>
    </div>
  );
}
export function Empty({
  title,
  body,
  icon = "leaf",
}: {
  title: string;
  body: string;
  icon?: string;
}) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  );
}
export function Badge({ status }: { status: string }) {
  const map: Record<string, string> = {
    available: "Disponível",
    progress: "Em andamento",
    pending: "Aguardando aprovação",
    approved: "Aprovado",
    returned: "Revisão solicitada",
    free: "Gratuito",
    rejected: "Recusado",
    refunded: "Reembolsado",
    partial_refund: "Estorno parcial",
    charged_back: "Contestação",
    cancelled: "Cancelado",
  };
  return (
    <span className={"badge " + (status === "pending" ? "amber" : "")}>
      {map[status] || status}
    </span>
  );
}
export function Result({ result }: { result: Data }) {
  return (
    <div className="result-card">
      <h3>Seu resultado</h3>
      {result.scales.map((s: Data, i: number) => (
        <div className="result-bar" key={s.id}>
          <span>{s.label}</span>
          <div>
            <b
              style={{
                width: s.percent + "%",
                background: ["#c9594a", "#d4aa37", "#6b9544", "#428bac"][i % 4],
              }}
            />
          </div>
          <strong>{s.percent}%</strong>
        </div>
      ))}
      {result.predominant.map((p: Data) => (
        <div className="notice" key={p.scale}>
          <strong>{p.title}</strong>
          <p>{p.body}</p>
        </div>
      ))}
      <p className="subtle">{result.warning}</p>
      <p className="subtle">
        Responsável: {result.responsible} · Fonte: {result.source}
      </p>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = [
          ...document.querySelectorAll<HTMLElement>(
            ".modal button,.modal input,.modal select,.modal textarea,.modal a",
          ),
        ].filter((n) => !(n as HTMLInputElement).disabled);
        if (e.shiftKey && document.activeElement === nodes[0]) {
          e.preventDefault();
          nodes.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
          e.preventDefault();
          nodes[0]?.focus();
        }
      }
    };
    document.body.classList.add("modal-open");
    document.addEventListener("keydown", onKey);
    document.querySelector<HTMLElement>(".modal button")?.focus();
    return () => {
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-overlay">
      <section
        className="modal wide"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          ×
        </button>
        <span className="eyebrow">VIDA SHALOM</span>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}
export function Login({
  channel,
  onLogin,
}: {
  channel: "panel" | "student";
  onLogin: (user: Data) => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [recover, setRecover] = useState(false),
    [notice, setNotice] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const fields = new FormData(e.currentTarget);
    try {
      if (recover) {
        const result = await api("auth/request-access", {
          channel,
          login: fields.get("login"),
        });
        setNotice(result.message);
      } else {
        const result = await api("auth/login", {
          channel,
          login: fields.get("login"),
          password: fields.get("password"),
        });
        onLogin(result.user);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Navigation />
      <main className="login-stage">
        <section className="login-brand">
          <span className="eyebrow">VIDA SHALOM</span>
          <h1>
            Conhecer a si.
            <br />
            <em>Desenvolver a vida.</em>
          </h1>
          <p>Um espaço para aprender, crescer e fortalecer suas relações.</p>
        </section>
        <section className="login-card">
          <Brand />
          <h2>
            {recover
              ? "Recuperar acesso"
              : channel === "panel"
                ? "Acesso do professor"
                : "Acesso do estudante"}
          </h2>
          <p>
            {recover
              ? "Enviaremos um link para você definir uma nova senha."
              : channel === "panel"
                ? "Entre com seu e-mail e senha."
                : "Seu login é o CPF informado na matrícula."}
          </p>
          <form onSubmit={submit}>
            <label>
              {channel === "panel" ? "E-mail" : "CPF"}
              <input
                name="login"
                type={channel === "panel" ? "email" : "text"}
                required
                autoComplete="username"
                maxLength={200}
              />
            </label>
            {!recover && (
              <label>
                Senha
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  maxLength={128}
                />
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? "Aguarde…" : recover ? "Enviar link de acesso" : "Entrar"}
            </button>
          </form>
          <button
            className="text-link full"
            onClick={() => {
              setRecover(!recover);
              setNotice("");
              setError("");
            }}
          >
            {recover
              ? "Voltar ao acesso"
              : "Esqueci minha senha / Primeiro acesso"}
          </button>
          {channel === "student" && (
            <a href="/matricula" className="outline full">
              Quero me matricular
            </a>
          )}
          <a className="privacy-link" href="/privacidade">
            Privacidade e uso dos dados
          </a>
        </section>
      </main>
    </>
  );
}
