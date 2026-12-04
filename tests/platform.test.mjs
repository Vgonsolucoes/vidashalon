import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import path from "node:path";
process.env.DATA_DIR = path.resolve("data", "test-" + randomUUID());
process.env.APP_URL = "http://localhost:3200";
process.env.MERCADO_PAGO_WEBHOOK_SECRET = "test-only-webhook-secret";
process.env.MERCADO_PAGO_SANDBOX = "true";
const { handleAPI } = await import("../lib/api.mjs");
const { migrate, query, one } = await import("../lib/db.mjs");
const { passwordHash, hash } = await import("../lib/security.mjs");
const { queueAccess } = await import("../lib/mail.mjs");
const { syncPayment } = await import("../lib/payments.mjs");
await migrate();
const password = "Test-only-password-37!";
const admin = {
  id: randomUUID(),
  name: "Administrador de teste",
  email: "admin@example.com",
  role: "admin",
};
const teacher = {
  id: randomUUID(),
  name: "Professor de teste",
  email: "teacher@example.com",
  role: "teacher",
};
const other = {
  id: randomUUID(),
  name: "Outro professor",
  email: "other@example.com",
  role: "teacher",
};
const encoded = await passwordHash(password);
for (const user of [admin, teacher, other])
  await query(
    "INSERT INTO users(id,name,email,role,password_hash,created_at) VALUES($1,$2,$3,$4,$5,$6)",
    [user.id, user.name, user.email, user.role, encoded, Date.now()],
  );
async function call(route, body, session, method) {
  const headers = { Origin: process.env.APP_URL };
  if (body) headers["Content-Type"] = "application/json";
  if (session) headers.Cookie = session;
  const response = await handleAPI(
    new Request(process.env.APP_URL + "/api/" + route, {
      method: method || (body ? "POST" : "GET"),
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  );
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
    headers: response.headers,
  };
}
async function login(user, channel = "panel") {
  const response = await call("auth/login", {
    login: user.email,
    password,
    channel,
  });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  return response.cookie;
}
const adminCookie = await login(admin),
  teacherCookie = await login(teacher),
  otherCookie = await login(other);
const definition = {
  scoring: "weighted_sum_percent",
  source: "Fixture de teste automatizado — sem validade avaliativa",
  responsible: "Equipe de teste",
  questions: [
    {
      id: "q1",
      prompt: "Questão sintética A",
      options: [
        { id: "a", label: "Alternativa A", scores: { D: 2 } },
        { id: "b", label: "Alternativa B", scores: { I: 2 } },
      ],
    },
    {
      id: "q2",
      prompt: "Questão sintética B",
      options: [
        { id: "a", label: "Alternativa A", scores: { D: 1 } },
        { id: "b", label: "Alternativa B", scores: { I: 1 } },
      ],
    },
  ],
  scales: [
    { id: "D", label: "Escala sintética D" },
    { id: "I", label: "Escala sintética I" },
  ],
  interpretations: [
    {
      scale: "D",
      title: "Texto de teste D",
      body: "Interpretação sintética D",
    },
    {
      scale: "I",
      title: "Texto de teste I",
      body: "Interpretação sintética I",
    },
  ],
};
let courseId,
  paidId,
  enrollmentId,
  studentId,
  studentCookie,
  groupId,
  instrumentId,
  assessmentId,
  revision = 0;
await test("API rejeita acessos anônimos e origem externa", async () => {
  assert.equal((await call("panel/data")).status, 401);
  assert.equal((await call("student/data")).status, 401);
  const r = await handleAPI(
    new Request(process.env.APP_URL + "/api/auth/login", {
      method: "POST",
      headers: { Origin: "https://external.invalid" },
      body: "{}",
    }),
  );
  assert.equal(r.status, 403);
});
await test("Administrador cria curso gratuito e curso pago; professor não altera cursos", async () => {
  let result = await call(
    "panel/courses",
    { name: "Curso de testes", description: "Somente fixture", price_cents: 0 },
    adminCookie,
  );
  assert.equal(result.status, 201);
  courseId = result.data.id;
  result = await call(
    "panel/courses",
    { name: "Curso pago", description: "Somente fixture", price_cents: 19900 },
    adminCookie,
  );
  paidId = result.data.id;
  assert.equal(result.status, 201);
  assert.equal(
    (
      await call(
        "panel/courses",
        { name: "Inválido", price_cents: 0 },
        teacherCookie,
      )
    ).status,
    403,
  );
});
await test("Matrícula valida CPF/contato e registra uma única vez; e-mail fica criptografado", async () => {
  assert.equal(
    (
      await call("enroll", {
        name: "Aluno teste",
        cpf: "11111111111",
        phone: "11999990000",
        email: "student@example.com",
        course_id: courseId,
        consent: true,
      })
    ).status,
    400,
  );
  const response = await call("enroll", {
    name: "Aluno de teste",
    cpf: "52998224725",
    phone: "11999990000",
    email: "student@example.com",
    course_id: courseId,
    consent: true,
  });
  assert.equal(response.status, 201, JSON.stringify(response.data));
  const user = await one("SELECT * FROM users WHERE email=$1", [
    "student@example.com",
  ]);
  studentId = user.id;
  enrollmentId = (
    await one("SELECT id FROM enrollments WHERE user_id=$1", [studentId])
  ).id;
  const job = await one("SELECT * FROM mail_jobs WHERE user_id=$1", [
    studentId,
  ]);
  assert.ok(!job.payload.includes("student@example.com"));
  assert.ok(!job.payload.includes("http"));
  assert.equal(
    (
      await call("enroll", {
        name: "Aluno teste",
        cpf: "52998224725",
        phone: "11999990000",
        email: "duplicate@example.com",
        course_id: courseId,
        consent: true,
      })
    ).status,
    409,
  );
});
await test("Ativação é de uso único e revoga sessões anteriores", async () => {
  const user = await one("SELECT * FROM users WHERE id=$1", [studentId]);
  const url = await queueAccess(user);
  const raw = new URLSearchParams(new URL(url).hash.slice(1)).get("token");
  const response = await call("auth/activate", { token: raw, password });
  assert.equal(response.status, 200);
  assert.equal(
    Number(
      (
        await one(
          "SELECT COUNT(*) AS count FROM mail_jobs WHERE user_id=$1 AND status='pending'",
          [studentId],
        )
      ).count,
    ),
    0,
  );
  assert.equal(
    (await call("auth/activate", { token: raw, password })).status,
    400,
  );
  assert.equal(
    (await call("auth/activate", { token: "invalid", password })).status,
    400,
  );
});
await test("Aluno entra por CPF, sem acesso ao painel; sessões são HttpOnly e separadas", async () => {
  const response = await call("auth/login", {
    channel: "student",
    login: "52998224725",
    password,
    native: true,
  });
  assert.equal(response.status, 200);
  studentCookie = response.cookie;
  assert.ok(response.headers.get("set-cookie").includes("HttpOnly"));
  assert.ok(response.data.token);
  assert.equal(
    (await call("panel/data", undefined, studentCookie)).status,
    401,
  );
  assert.equal(
    (
      await call("auth/login", {
        channel: "panel",
        login: "student@example.com",
        password,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call("auth/login", {
        channel: "student",
        login: "student@example.com",
        password,
      })
    ).status,
    401,
  );
  assert.equal(
    (await call("student/data", undefined, teacherCookie)).status,
    401,
  );
});
await test("Professor cria turma própria e matrícula só pode ser vinculada ao mesmo curso", async () => {
  let result = await call(
    "panel/groups",
    { name: "Turma de testes", course_id: courseId, teacher_id: other.id },
    teacherCookie,
  );
  assert.equal(result.status, 201);
  groupId = result.data.id;
  assert.equal(
    (await one("SELECT teacher_id FROM groups_table WHERE id=$1", [groupId]))
      .teacher_id,
    teacher.id,
  );
  result = await call(
    "panel/enrollments/" + enrollmentId,
    { group_id: groupId },
    teacherCookie,
    "PUT",
  );
  assert.equal(result.status, 200);
  const group = (
    await call(
      "panel/groups",
      { name: "Turma paga", course_id: paidId },
      teacherCookie,
    )
  ).data.id;
  assert.equal(
    (
      await call(
        "panel/enrollments/" + enrollmentId,
        { group_id: group },
        teacherCookie,
        "PUT",
      )
    ).status,
    403,
  );
});
await test("Instrumento exige regras válidas e aprovação explícita antes da liberação", async () => {
  assert.equal(
    (
      await call(
        "panel/instruments",
        { name: "Inválido", kind: "DISC", version: "1", definition: {} },
        adminCookie,
      )
    ).status,
    400,
  );
  let r = await call(
    "panel/instruments",
    {
      name: "Instrumento sintético",
      kind: "DISC",
      version: "teste-1",
      definition,
    },
    adminCookie,
  );
  assert.equal(r.status, 201);
  instrumentId = r.data.id;
  assert.equal(
    (
      await call(
        "panel/assessments",
        {
          enrollment_id: enrollmentId,
          instrument_id: instrumentId,
          context: "Trabalho",
        },
        teacherCookie,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        `panel/instruments/${instrumentId}/approve`,
        { confirm: false },
        adminCookie,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        `panel/instruments/${instrumentId}/approve`,
        { confirm: true },
        teacherCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        `panel/instruments/${instrumentId}/approve`,
        { confirm: true },
        adminCookie,
      )
    ).status,
    200,
  );
});
await test("Professor libera avaliação somente da própria turma", async () => {
  assert.equal(
    (
      await call(
        "panel/assessments",
        {
          enrollment_id: enrollmentId,
          instrument_id: instrumentId,
          context: "Trabalho",
        },
        otherCookie,
      )
    ).status,
    404,
  );
  const response = await call(
    "panel/assessments",
    {
      enrollment_id: enrollmentId,
      instrument_id: instrumentId,
      context: "Trabalho",
    },
    teacherCookie,
  );
  assert.equal(response.status, 201);
  assessmentId = response.data.id;
  const otherData = (await call("panel/data", undefined, otherCookie)).data;
  assert.equal(otherData.assessments.length, 0);
  assert.equal(otherData.enrollments.length, 0);
  assert.equal(
    (await call("panel/assessments/" + assessmentId, undefined, otherCookie))
      .status,
    404,
  );
});
await test("Resposta de aluno não expõe pesos, definição ou resultado antes da aprovação", async () => {
  const r = await call(
    "student/assessments/" + assessmentId,
    undefined,
    studentCookie,
  );
  assert.equal(r.status, 200);
  assert.equal(r.data.result, undefined);
  assert.equal(r.data.definition, undefined);
  assert.equal(r.data.questions[0].options[0].scores, undefined);
  const list = (await call("student/data", undefined, studentCookie)).data;
  assert.equal(list.assessments[0].result, undefined);
});
await test("Respostas são validadas e salvamento usa revisão otimista", async () => {
  let r = await call(
    "student/assessments/" + assessmentId,
    { answers: { q1: "invalid" }, revision },
    studentCookie,
    "PUT",
  );
  assert.equal(r.status, 400);
  r = await call(
    "student/assessments/" + assessmentId,
    { answers: { q1: "a" }, revision },
    studentCookie,
    "PUT",
  );
  assert.equal(r.status, 200);
  revision = r.data.revision;
  assert.equal(
    (
      await call(
        "student/assessments/" + assessmentId,
        { answers: { q1: "b" }, revision: 0 },
        studentCookie,
        "PUT",
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        `student/assessments/${assessmentId}/submit`,
        {},
        studentCookie,
      )
    ).status,
    400,
  );
});
await test("Envio completo calcula no servidor e mantém resultado oculto", async () => {
  let r = await call(
    "student/assessments/" + assessmentId,
    { answers: { q1: "a", q2: "b" }, revision },
    studentCookie,
    "PUT",
  );
  assert.equal(r.status, 200);
  revision = r.data.revision;
  r = await call(
    `student/assessments/${assessmentId}/submit`,
    {},
    studentCookie,
  );
  assert.equal(r.status, 200);
  const a = (
    await call("student/assessments/" + assessmentId, undefined, studentCookie)
  ).data;
  assert.equal(a.status, "pending");
  assert.equal(a.result, undefined);
  assert.equal(
    (
      await call(
        "student/assessments/" + assessmentId,
        { answers: { q1: "b" }, revision },
        studentCookie,
        "PUT",
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        `student/assessments/${assessmentId}/submit`,
        {},
        studentCookie,
      )
    ).status,
    409,
  );
});
await test("Professor aprova e só então aluno visualiza resultado", async () => {
  assert.equal(
    (await call(`panel/assessments/${assessmentId}/approve`, {}, otherCookie))
      .status,
    404,
  );
  const r = await call(
    `panel/assessments/${assessmentId}/approve`,
    { feedback: "Devolutiva de teste" },
    teacherCookie,
  );
  assert.equal(r.status, 200);
  const a = (
    await call("student/assessments/" + assessmentId, undefined, studentCookie)
  ).data;
  assert.equal(a.status, "approved");
  assert.ok(a.result);
  assert.equal(a.result.scales[0].percent, 66.67);
  assert.equal(a.feedback, "Devolutiva de teste");
  assert.equal(
    (await call(`panel/assessments/${assessmentId}/approve`, {}, teacherCookie))
      .status,
    409,
  );
});
await test("Outro aluno não pode consultar avaliação alheia", async () => {
  const id = randomUUID();
  await query(
    "INSERT INTO users(id,name,cpf,email,role,password_hash,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [
      id,
      "Outro aluno",
      "11144477735",
      "other-student@example.com",
      "student",
      encoded,
      Date.now(),
    ],
  );
  const cookie = (
    await call("auth/login", {
      channel: "student",
      login: "11144477735",
      password,
    })
  ).cookie;
  assert.equal(
    (await call("student/assessments/" + assessmentId, undefined, cookie))
      .status,
    404,
  );
});
await test("Pagamento pendente bloqueia liberação e financeiro é exclusivo do administrador", async () => {
  const e = randomUUID();
  await query(
    "INSERT INTO enrollments(id,user_id,course_id,amount_cents,payment_status,created_at) VALUES($1,$2,$3,$4,$5,$6)",
    [e, studentId, paidId, 19900, "pending", Date.now()],
  );
  assert.equal(
    (
      await call(
        "panel/assessments",
        { enrollment_id: e, instrument_id: instrumentId, context: "Trabalho" },
        adminCookie,
      )
    ).status,
    409,
  );
  assert.equal(
    (await call("panel/finance", undefined, teacherCookie)).status,
    403,
  );
  assert.equal(
    (
      await call(
        "panel/ledger",
        {
          type: "expense",
          description: "Despesa de teste",
          amount_cents: 2000,
          date: "2026-12-04",
        },
        adminCookie,
      )
    ).status,
    201,
  );
  assert.equal(
    (await call("panel/finance", undefined, adminCookie)).data.ledger.length,
    1,
  );
});
await test("Webhook rejeita assinatura falsa e confirma apenas dados autenticados", async () => {
  let r = await handleAPI(
    new Request(process.env.APP_URL + "/api/webhooks/mercadopago?data.id=123", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-signature": "ts=1,v1=" + "0".repeat(64),
        "x-request-id": "test",
      },
      body: JSON.stringify({ type: "payment", data: { id: "123" } }),
    }),
  );
  assert.equal(r.status, 401);
  const { verifySignature } = await import("../lib/payments.mjs");
  const ts = String(Date.now()),
    id = "123",
    requestId = "test";
  const v1 = createHmac("sha256", process.env.MERCADO_PAGO_WEBHOOK_SECRET)
    .update(`id:${id};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  const req = new Request(
    process.env.APP_URL + "/api/webhooks/mercadopago?data.id=123",
    {
      headers: {
        "x-signature": `ts=${ts},v1=${v1}`,
        "x-request-id": requestId,
      },
    },
  );
  assert.equal(verifySignature(req, new URL(req.url)), "123");
});
await test("Pagamento é idempotente, valida valor/moeda e estorno revoga quitação", async () => {
  const e = await one(
    "SELECT * FROM enrollments WHERE user_id=$1 AND course_id=$2",
    [studentId, paidId],
  );
  const payment = {
    id: 123,
    external_reference: e.id,
    currency_id: "BRL",
    transaction_amount: 199,
    status: "approved",
    live_mode: false,
    payment_type_id: "bank_transfer",
    date_last_updated: new Date().toISOString(),
  };
  await assert.rejects(() =>
    syncPayment({ ...payment, transaction_amount: 1 }),
  );
  await syncPayment(payment);
  await syncPayment(payment);
  assert.equal(
    Number((await one("SELECT COUNT(*) AS count FROM payments")).count),
    1,
  );
  assert.equal(
    (await one("SELECT payment_status FROM enrollments WHERE id=$1", [e.id]))
      .payment_status,
    "approved",
  );
  await syncPayment({
    ...payment,
    transaction_amount_refunded: 50,
    date_last_updated: new Date(Date.now() + 1000).toISOString(),
  });
  assert.equal(
    (await one("SELECT payment_status FROM enrollments WHERE id=$1", [e.id]))
      .payment_status,
    "partial_refund",
  );
  assert.equal(
    (await one("SELECT refunded_cents FROM payments WHERE id=$1", ["123"]))
      .refunded_cents,
    5000,
  );
  await syncPayment({
    ...payment,
    status: "refunded",
    date_last_updated: new Date(Date.now() + 2000).toISOString(),
  });
  assert.equal(
    (await one("SELECT payment_status FROM enrollments WHERE id=$1", [e.id]))
      .payment_status,
    "refunded",
  );
  await syncPayment(payment);
  assert.equal(
    (await one("SELECT payment_status FROM enrollments WHERE id=$1", [e.id]))
      .payment_status,
    "refunded",
  );
});
await test("Sessão revogada deixa de funcionar e ação crítica foi auditada", async () => {
  assert.ok(
    (await query("SELECT id FROM audit WHERE action='assessment.approved'"))
      .length,
  );
  assert.equal(
    (await call("auth/logout", { channel: "student" }, studentCookie)).status,
    200,
  );
  assert.equal(
    (await call("student/data", undefined, studentCookie)).status,
    401,
  );
  assert.equal(
    (await one("SELECT COUNT(*) AS count FROM mail_jobs")).count >= 1,
    true,
  );
});
