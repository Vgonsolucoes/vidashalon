"use client";
import { useState } from "react";
import { siteMarkup } from "./site-markup";
export default function Site() {
  const [message, setMessage] = useState("");
  return (
    <>
      <div
        dangerouslySetInnerHTML={{ __html: siteMarkup }}
        onClick={(e) => {
          const target = (e.target as Element).closest<HTMLElement>(
            "[data-action]",
          );
          if (!target) return;
          const action = target.dataset.action;
          if (action === "toggle-nav") {
            document.getElementById("site-nav")?.classList.toggle("open");
            return;
          }
          if (action === "privacy") {
            location.href = "/privacidade";
            return;
          }
          setMessage(
            action === "contact"
              ? "Os canais oficiais de atendimento serão publicados pela equipe Vida Shalom."
              : action === "about"
                ? "A Vida Shalom conecta alunos e professores em uma jornada de autoconhecimento e desenvolvimento humano."
                : "Os instrumentos são disponibilizados aos alunos após a matrícula, o vínculo com uma turma e a liberação pelo professor.",
          );
        }}
      />
      {message && (
        <div className="modal-overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Vida Shalom"
          >
            <button
              className="close-modal"
              aria-label="Fechar"
              onClick={() => setMessage("")}
            >
              ×
            </button>
            <h2>Vida Shalom</h2>
            <p>{message}</p>
            <a className="gold full" href="/matricula">
              Quero me matricular
            </a>
          </section>
        </div>
      )}
    </>
  );
}
