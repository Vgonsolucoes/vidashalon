import { requireValue, text } from "./security.mjs";
export function validateInstrument(input) {
  requireValue(
    input && typeof input === "object",
    400,
    "Informe a definição do instrumento.",
  );
  const { questions, scales, interpretations } = input;
  requireValue(
    Array.isArray(questions) && questions.length > 0 && questions.length <= 200,
    400,
    "Informe entre 1 e 200 questões.",
  );
  requireValue(
    Array.isArray(scales) && scales.length > 0 && scales.length <= 20,
    400,
    "Informe de 1 a 20 escalas.",
  );
  const scalesSet = new Set();
  for (const scale of scales) {
    requireValue(
      /^[A-Za-z0-9_-]{1,30}$/.test(scale.id) && text(scale.label),
      400,
      "Escala inválida.",
    );
    scalesSet.add(scale.id);
  }
  requireValue(
    scalesSet.size === scales.length,
    400,
    "Identificadores de escala duplicados.",
  );
  const ids = new Set();
  for (const question of questions) {
    requireValue(
      /^[A-Za-z0-9_-]{1,40}$/.test(question.id) &&
        !ids.has(question.id) &&
        text(question.prompt, 1000),
      400,
      "Questão inválida ou duplicada.",
    );
    ids.add(question.id);
    requireValue(
      Array.isArray(question.options) &&
        question.options.length >= 2 &&
        question.options.length <= 10,
      400,
      "Cada questão precisa de 2 a 10 opções.",
    );
    const options = new Set();
    for (const option of question.options) {
      requireValue(
        /^[A-Za-z0-9_-]{1,40}$/.test(option.id) &&
          !options.has(option.id) &&
          text(option.label, 500),
        400,
        "Opção inválida ou duplicada.",
      );
      options.add(option.id);
      requireValue(
        option.scores &&
          Object.keys(option.scores).length > 0 &&
          Object.entries(option.scores).every(
            ([key, value]) =>
              scalesSet.has(key) &&
              Number.isFinite(value) &&
              value >= 0 &&
              value <= 1000,
          ),
        400,
        "Pontuação inválida.",
      );
    }
  }
  requireValue(
    Array.isArray(interpretations) &&
      interpretations.length === scales.length &&
      new Set(interpretations.map((i) => i.scale)).size === scales.length &&
      interpretations.every(
        (i) =>
          scalesSet.has(i.scale) && text(i.title, 200) && text(i.body, 10000),
      ),
    400,
    "Informe uma interpretação para cada escala.",
  );
  requireValue(
    text(input.source, 1000) && text(input.responsible, 200),
    400,
    "Informe a fonte e o responsável metodológico.",
  );
  requireValue(
    input.scoring === "weighted_sum_percent",
    400,
    "Este motor aceita somente soma ponderada normalizada. Outros métodos precisam ser implementados e validados antes do uso.",
  );
  return input;
}
export function validateAnswers(definition, answers, complete = false) {
  requireValue(
    answers && typeof answers === "object" && !Array.isArray(answers),
    400,
    "Respostas inválidas.",
  );
  const map = new Map(definition.questions.map((q) => [q.id, q]));
  requireValue(
    Object.entries(answers).every(([key, value]) =>
      map.get(key)?.options.some((o) => o.id === value),
    ),
    400,
    "Resposta não pertence ao questionário.",
  );
  if (complete)
    requireValue(
      Object.keys(answers).length === map.size,
      400,
      "Responda todas as questões antes de enviar.",
    );
  return answers;
}
export function calculate(definition, answers) {
  validateAnswers(definition, answers, true);
  const totals = Object.fromEntries(definition.scales.map((s) => [s.id, 0]));
  for (const q of definition.questions) {
    const option = q.options.find((o) => o.id === answers[q.id]);
    for (const [key, value] of Object.entries(option.scores))
      totals[key] += value;
  }
  const total = Object.values(totals).reduce((a, b) => a + b, 0);
  const sorted = definition.scales
    .map((s) => ({
      ...s,
      score: totals[s.id],
      percent: total ? Math.round((totals[s.id] / total) * 10000) / 100 : 0,
    }))
    .sort((a, b) => b.score - a.score);
  const predominant = total
    ? sorted
        .filter((s) => s.score === sorted[0].score)
        .map((s) => ({
          scale: s.id,
          ...definition.interpretations.find((i) => i.scale === s.id),
        }))
    : [];
  return {
    scales: sorted,
    predominant,
    source: definition.source,
    responsible: definition.responsible,
    scoring: definition.scoring,
    warning:
      "Ferramenta de desenvolvimento humano; não constitui diagnóstico clínico.",
  };
}
