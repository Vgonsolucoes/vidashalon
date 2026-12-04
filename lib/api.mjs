import { randomUUID } from "node:crypto";
import { migrate, query, one, transaction } from "./db.mjs";
import {
  ApiError,
  requireValue,
  text,
  validatePerson,
  passwordHash,
  passwordMatches,
  hash,
  token,
  session,
  publicUser,
  originCheck,
  limit,
} from "./security.mjs";
import { queueAccess, deliverMailJobs } from "./mail.mjs";
import {
  validateInstrument,
  validateAnswers,
  calculate,
} from "./instruments.mjs";
import {
  checkout,
  verifySignature,
  mpFetch,
  syncPayment,
} from "./payments.mjs";
const now = () => Date.now();
async function audit(actor, action, entity) {
  await query(
    "INSERT INTO audit(id,actor_id,action,entity_id,created_at) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), actor, action, entity, now()],
  );
}
async function notify(user, message) {
  await query(
    "INSERT INTO notifications(id,user_id,message,created_at) VALUES($1,$2,$3,$4)",
    [randomUUID(), user, message, now()],
  );
}
const cleanCourse = (c) => ({ ...c, price_cents: Number(c.price_cents) });
const writable = (user) =>
  requireValue(
    user.role === "admin",
    403,
    "Esta ação é exclusiva do administrador.",
  );
async function ownedEnrollment(user, id) {
  const e = await one(
    "SELECT e.*,g.teacher_id FROM enrollments e LEFT JOIN groups_table g ON g.id=e.group_id WHERE e.id=$1",
    [id],
  );
  requireValue(
    e && (user.role === "admin" || e.teacher_id === user.id),
    404,
    "Matrícula não encontrada na sua turma.",
  );
  return e;
}
async function ownedAssessment(user, id) {
  const a = await one("SELECT * FROM assessments WHERE id=$1", [id]);
  requireValue(a, 404, "Avaliação não encontrada.");
  await ownedEnrollment(user, a.enrollment_id);
  return a;
}
async function studentAssessment(user, id) {
  const a = await one(
    `SELECT a.*,i.definition,i.name,i.version,i.kind,e.user_id,e.payment_status,e.amount_cents,e.status AS enrollment_status FROM assessments a JOIN instruments i ON i.id=a.instrument_id JOIN enrollments e ON e.id=a.enrollment_id WHERE a.id=$1 AND e.user_id=$2`,
    [id, user.id],
  );
  requireValue(a, 404, "Avaliação não encontrada.");
  requireValue(
    a.enrollment_status === "active" &&
      (a.amount_cents === 0 || a.payment_status === "approved"),
    403,
    "Regularize sua matrícula para acessar esta avaliação.",
  );
  return a;
}
export async function handleAPI(request) {
  let headers = {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  };
  try {
    if (process.env.NODE_ENV === "production") {
      requireValue(
        process.env.APP_URL?.startsWith("https://") &&
          /^[a-fA-F0-9]{64}$/.test(process.env.DATA_ENCRYPTION_KEY || ""),
        503,
        "Configure o domínio HTTPS e a chave de criptografia antes de iniciar a plataforma.",
      );
    }
    await migrate();
    const url = new URL(request.url),
      path = url.pathname
        .replace(/^\/api\/?/, "")
        .split("/")
        .filter(Boolean),
      method = request.method;
    if (path.join("/") !== "webhooks/mercadopago") originCheck(request);
    let body = {};
    if (!["GET", "HEAD"].includes(method)) {
      requireValue(
        Number(request.headers.get("content-length") || 0) <= 262144,
        413,
        "Solicitação muito grande.",
      );
      const raw = await request.text();
      requireValue(raw.length <= 262144, 413, "Solicitação muito grande.");
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          throw new ApiError(400, "JSON inválido.");
        }
        requireValue(
          body && typeof body === "object" && !Array.isArray(body),
          400,
          "Corpo inválido.",
        );
      }
    }
    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers });
    if (path[0] === "health" && method === "GET") {
      await one("SELECT 1 AS ok");
      return reply({ ok: true });
    }
    if (path[0] === "courses" && method === "GET")
      return reply(
        await query(
          "SELECT id,name,description,price_cents FROM courses WHERE active=1 ORDER BY name",
        ),
      );
    if (path[0] === "enroll" && method === "POST") {
      const person = validatePerson(body);
      requireValue(
        body.consent === true,
        400,
        "Confirme a ciência dos termos e do uso dos dados para matrícula.",
      );
      await limit("enrollment:" + person.cpf, 4, 3600000);
      const result = await transaction(async () => {
        const course = await one(
          "SELECT * FROM courses WHERE id=$1 AND active=1",
          [text(body.course_id)],
        );
        requireValue(course, 404, "Curso indisponível.");
        const existing = await one(
          "SELECT id FROM users WHERE cpf=$1 OR email=$2",
          [person.cpf, person.email],
        );
        requireValue(
          !existing,
          409,
          "Já existe um cadastro com esses dados. Use a recuperação de acesso para entrar e solicitar outra matrícula.",
        );
        const user = { id: randomUUID(), ...person, role: "student" };
        await query(
          "INSERT INTO users(id,name,cpf,email,phone,role,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [
            user.id,
            person.name,
            person.cpf,
            person.email,
            person.phone,
            "student",
            now(),
          ],
        );
        const id = randomUUID();
        await query(
          "INSERT INTO enrollments(id,user_id,course_id,amount_cents,payment_status,created_at) VALUES($1,$2,$3,$4,$5,$6)",
          [
            id,
            user.id,
            course.id,
            course.price_cents,
            course.price_cents ? "pending" : "free",
            now(),
          ],
        );
        await queueAccess(user);
        await audit(user.id, "enrollment.created", id);
        await audit(user.id, "privacy.enrollment_consent", id);
        return {
          message:
            "Matrícula registrada. Você receberá as instruções de ativação por e-mail. O professor fará o vínculo com a turma.",
          email_status: process.env.SMTP_HOST
            ? "queued"
            : "configuration_pending",
        };
      });
      return reply(result, 201);
    }
    if (path[0] === "auth") {
      const channel =
        body.channel || url.searchParams.get("channel") || "panel";
      requireValue(
        ["panel", "student"].includes(channel),
        400,
        "Canal inválido.",
      );
      if (path[1] === "login" && method === "POST") {
        const login = text(body.login).toLowerCase();
        await limit("login:" + login, 10);
        requireValue(
          channel !== "student" ||
            (/^\d{11}$/.test(login.replace(/\D/g, "")) && !login.includes("@")),
          401,
          "No aplicativo do estudante, utilize seu CPF como login.",
        );
        const user = await one("SELECT * FROM users WHERE email=$1 OR cpf=$2", [
          login,
          login.replace(/\D/g, ""),
        ]);
        const matches = await passwordMatches(
          body.password,
          user?.password_hash,
        );
        requireValue(
          user && matches && user.active === 1,
          401,
          "Login ou senha inválidos.",
        );
        requireValue(
          channel === "panel"
            ? user.role !== "student"
            : user.role === "student",
          403,
          "Alunos acessam somente o aplicativo do estudante; professores e administradores acessam o painel.",
        );
        const raw = token();
        await query(
          "INSERT INTO sessions(token_hash,user_id,channel,expires_at) VALUES($1,$2,$3,$4)",
          [hash(raw), user.id, channel, now() + 7 * 86400000],
        );
        headers["Set-Cookie"] =
          `${channel === "panel" ? "vs_panel" : "vs_student"}=${raw}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
        await audit(user.id, "auth.login", user.id);
        return reply({
          user: publicUser(user),
          ...(channel === "student" && body.native === true
            ? { token: raw }
            : {}),
        });
      }
      if (path[1] === "request-access" && method === "POST") {
        const login = text(body.login).toLowerCase();
        await limit("recover:" + login, 3, 3600000);
        const user = await one(
          "SELECT * FROM users WHERE (email=$1 OR cpf=$2) AND active=1",
          [login, login.replace(/\D/g, "")],
        );
        if (
          user &&
          (channel === "student"
            ? user.role === "student"
            : user.role !== "student")
        )
          await transaction(() => queueAccess(user));
        return reply({
          message:
            "Se os dados estiverem cadastrados, você receberá um novo link de acesso por e-mail.",
        });
      }
      if (path[1] === "activate" && method === "POST") {
        await limit("activate:" + hash(text(body.token, 100)), 8);
        const pass = await passwordHash(body.password);
        await transaction(async () => {
          const access = await one(
            "UPDATE access_tokens SET used=1 WHERE token_hash=$1 AND used=0 AND expires_at>$2 RETURNING user_id",
            [hash(text(body.token, 100)), now()],
          );
          requireValue(
            access,
            400,
            "Link inválido ou expirado. Solicite um novo link de acesso.",
          );
          await query("UPDATE users SET password_hash=$1 WHERE id=$2", [
            pass,
            access.user_id,
          ]);
          await query("DELETE FROM sessions WHERE user_id=$1", [
            access.user_id,
          ]);
          await query("UPDATE access_tokens SET used=1 WHERE user_id=$1", [
            access.user_id,
          ]);
          await query(
            "UPDATE mail_jobs SET status='cancelled',payload='' WHERE user_id=$1 AND status IN ('pending','sending','failed')",
            [access.user_id],
          );
          await audit(
            access.user_id,
            "auth.password_activated",
            access.user_id,
          );
        });
        return reply({
          message:
            "Senha definida. Entre no aplicativo ou painel com seu login.",
        });
      }
      if (path[1] === "me" && method === "GET")
        return reply({ user: publicUser(await session(request, channel)) });
      if (path[1] === "logout" && method === "POST") {
        const user = await session(request, channel);
        await query("DELETE FROM sessions WHERE user_id=$1 AND channel=$2", [
          user.id,
          channel,
        ]);
        headers["Set-Cookie"] =
          `${channel === "panel" ? "vs_panel" : "vs_student"}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
        return reply({ ok: true });
      }
    }
    if (
      path[0] === "webhooks" &&
      path[1] === "mercadopago" &&
      method === "POST"
    ) {
      const id = verifySignature(request, url);
      requireValue(
        body.type === "payment" && String(body.data?.id).toLowerCase() === id,
        400,
        "Notificação inválida.",
      );
      const payment = await mpFetch("/v1/payments/" + encodeURIComponent(id));
      return reply(await syncPayment(payment));
    }
    if (path[0] === "student") {
      const user = await session(request, "student");
      if (path[1] === "data" && method === "GET") {
        const enrollments = await query(
          `SELECT e.id,e.course_id,e.payment_status,e.amount_cents,e.status,c.name AS course_name,g.name AS group_name,u.name AS teacher_name FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN groups_table g ON g.id=e.group_id LEFT JOIN users u ON u.id=g.teacher_id WHERE e.user_id=$1`,
          [user.id],
        );
        const assessments = await query(
          `SELECT a.id,a.status,a.context,a.released_at,a.deadline,a.submitted_at,a.approved_at,i.name,i.kind,i.version FROM assessments a JOIN instruments i ON i.id=a.instrument_id JOIN enrollments e ON e.id=a.enrollment_id WHERE e.user_id=$1 AND e.status='active' AND (e.amount_cents=0 OR e.payment_status='approved') ORDER BY a.released_at DESC`,
          [user.id],
        );
        const contents = await query(
          `SELECT c.id,c.title,c.body,c.url,c.created_at FROM content_items c WHERE c.group_id IN (SELECT group_id FROM enrollments WHERE user_id=$1 AND status='active' AND (amount_cents=0 OR payment_status='approved')) ORDER BY c.created_at DESC`,
          [user.id],
        );
        const notifications = await query(
          "SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30",
          [user.id],
        );
        return reply({
          user: publicUser(user),
          enrollments,
          assessments,
          contents,
          notifications,
        });
      }
      if (path[1] === "enroll" && method === "POST") {
        const course = await one(
          "SELECT * FROM courses WHERE id=$1 AND active=1",
          [text(body.course_id)],
        );
        requireValue(course, 404, "Curso indisponível.");
        await query(
          "INSERT INTO enrollments(id,user_id,course_id,amount_cents,payment_status,created_at) VALUES($1,$2,$3,$4,$5,$6)",
          [
            randomUUID(),
            user.id,
            course.id,
            course.price_cents,
            course.price_cents ? "pending" : "free",
            now(),
          ],
        );
        return reply({ ok: true }, 201);
      }
      if (path[1] === "checkout" && method === "POST")
        return reply(await checkout(text(body.enrollment_id), user.id));
      if (path[1] === "assessments" && path[2]) {
        const a = await studentAssessment(user, path[2]);
        if (method === "GET") {
          const definition = JSON.parse(a.definition);
          const safe = {
            id: a.id,
            name: a.name,
            version: a.version,
            kind: a.kind,
            context: a.context,
            status: a.status,
            revision: a.revision,
            deadline: a.deadline,
            answers: JSON.parse(a.answers),
            feedback: a.feedback,
            questions: definition.questions.map((q) => ({
              id: q.id,
              prompt: q.prompt,
              options: q.options.map((o) => ({ id: o.id, label: o.label })),
            })),
          };
          if (a.status === "approved") safe.result = JSON.parse(a.result);
          return reply(safe);
        }
        if (method === "PUT") {
          requireValue(
            ["available", "progress", "returned"].includes(a.status),
            409,
            "Esta avaliação já foi enviada.",
          );
          requireValue(
            !a.deadline || Number(a.deadline) > now(),
            409,
            "O prazo desta avaliação encerrou.",
          );
          const answers = validateAnswers(
            JSON.parse(a.definition),
            body.answers,
          );
          requireValue(
            body.revision === a.revision,
            409,
            "A avaliação foi atualizada em outro dispositivo. Reabra para continuar.",
          );
          const updated = await one(
            "UPDATE assessments SET answers=$1,status='progress',revision=revision+1 WHERE id=$2 AND revision=$3 AND status IN ('available','progress','returned') RETURNING revision",
            [JSON.stringify(answers), a.id, a.revision],
          );
          requireValue(
            updated,
            409,
            "A avaliação foi atualizada. Reabra para continuar.",
          );
          return reply({ revision: updated.revision });
        }
        if (path[3] === "submit" && method === "POST")
          return reply(
            await transaction(async () => {
              const current = await studentAssessment(user, a.id);
              requireValue(
                ["progress", "available", "returned"].includes(current.status),
                409,
                "Esta avaliação já foi enviada.",
              );
              requireValue(
                !current.deadline || Number(current.deadline) > now(),
                409,
                "Prazo encerrado.",
              );
              const result = calculate(
                JSON.parse(current.definition),
                JSON.parse(current.answers),
              );
              const updated = await one(
                "UPDATE assessments SET status='pending',result=$1,submitted_at=$2,approved_by=NULL,approved_at=NULL,revision=revision+1 WHERE id=$3 AND revision=$4 AND status IN ('available','progress','returned') RETURNING id",
                [JSON.stringify(result), now(), a.id, current.revision],
              );
              requireValue(
                updated,
                409,
                "Avaliação atualizada. Reabra para continuar.",
              );
              const group = await one(
                "SELECT g.teacher_id FROM enrollments e JOIN groups_table g ON g.id=e.group_id WHERE e.id=$1",
                [a.enrollment_id],
              );
              if (group)
                await notify(
                  group.teacher_id,
                  `${user.name} enviou uma avaliação para revisão.`,
                );
              await audit(user.id, "assessment.submitted", a.id);
              return { ok: true, status: "pending" };
            }),
          );
      }
    }
    if (path[0] === "panel") {
      const user = await session(request, "panel");
      if (path[1] === "data" && method === "GET") {
        const admin = user.role === "admin";
        const enrollments = await query(
          `SELECT e.*,u.name,u.email,u.phone,u.cpf,c.name AS course_name,g.name AS group_name,g.teacher_id FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id LEFT JOIN groups_table g ON g.id=e.group_id ${admin ? "" : "WHERE g.teacher_id=$1 OR e.group_id IS NULL"} ORDER BY e.created_at DESC`,
          admin ? [] : [user.id],
        );
        const groups = await query(
          `SELECT g.*,c.name AS course_name,u.name AS teacher_name FROM groups_table g JOIN courses c ON c.id=g.course_id JOIN users u ON u.id=g.teacher_id ${admin ? "" : "WHERE g.teacher_id=$1"} ORDER BY g.name`,
          admin ? [] : [user.id],
        );
        const assessments = await query(
          `SELECT a.id,a.status,a.context,a.released_at,a.submitted_at,a.approved_at,a.deadline,i.name,i.kind,u.name AS student_name,e.user_id,e.group_id FROM assessments a JOIN instruments i ON i.id=a.instrument_id JOIN enrollments e ON e.id=a.enrollment_id JOIN users u ON u.id=e.user_id JOIN groups_table g ON g.id=e.group_id ${admin ? "" : "WHERE g.teacher_id=$1"} ORDER BY a.released_at DESC`,
          admin ? [] : [user.id],
        );
        const teachers = await query(
          `SELECT id,name,email,role,active FROM users WHERE role IN ('admin','teacher') ${admin ? "" : "AND id=$1"}`,
          admin ? [] : [user.id],
        );
        const courses = await query("SELECT * FROM courses ORDER BY name");
        const instruments = await query(
          "SELECT id,name,kind,version,approved_at,created_at FROM instruments ORDER BY created_at DESC",
        );
        const notifications = await query(
          "SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30",
          [user.id],
        );
        const integrations = admin
          ? {
              email: !!(process.env.SMTP_HOST && process.env.MAIL_FROM),
              payments: !!(
                process.env.MERCADO_PAGO_ACCESS_TOKEN &&
                process.env.MERCADO_PAGO_WEBHOOK_SECRET
              ),
              postgres: !!process.env.DATABASE_URL,
              mail_queue: await query(
                "SELECT status,COUNT(*) AS count FROM mail_jobs GROUP BY status",
              ),
            }
          : undefined;
        return reply({
          user: publicUser(user),
          enrollments,
          groups,
          assessments,
          teachers,
          courses: courses.map(cleanCourse),
          instruments,
          notifications,
          integrations,
        });
      }
      if (path[1] === "courses" && method === "POST") {
        writable(user);
        const name = text(body.name, 100),
          description = text(body.description, 2000);
        requireValue(
          name &&
            Number.isInteger(body.price_cents) &&
            body.price_cents >= 0 &&
            body.price_cents <= 100000000,
          400,
          "Nome e valor do curso inválidos.",
        );
        const id = randomUUID();
        await query(
          "INSERT INTO courses(id,name,description,price_cents) VALUES($1,$2,$3,$4)",
          [id, name, description, body.price_cents],
        );
        await audit(user.id, "course.created", id);
        return reply({ id }, 201);
      }
      if (path[1] === "courses" && path[2] && method === "PUT") {
        writable(user);
        requireValue(
          Number.isInteger(body.price_cents) &&
            body.price_cents >= 0 &&
            body.price_cents <= 100000000 &&
            text(body.name),
          400,
          "Curso inválido.",
        );
        await query(
          "UPDATE courses SET name=$1,description=$2,price_cents=$3,active=$4 WHERE id=$5",
          [
            text(body.name, 100),
            text(body.description, 2000),
            body.price_cents,
            body.active === false ? 0 : 1,
            path[2],
          ],
        );
        await audit(user.id, "course.updated", path[2]);
        return reply({ ok: true });
      }
      if (path[1] === "teachers" && method === "POST") {
        writable(user);
        const person = validatePerson(body, false),
          id = randomUUID();
        await transaction(async () => {
          await query(
            "INSERT INTO users(id,name,email,phone,role,created_at) VALUES($1,$2,$3,$4,$5,$6)",
            [id, person.name, person.email, person.phone, "teacher", now()],
          );
          await queueAccess({ id, ...person, role: "teacher" });
          await audit(user.id, "teacher.created", id);
        });
        return reply({ id }, 201);
      }
      if (path[1] === "groups" && method === "POST") {
        const teacherId =
          user.role === "admin" ? text(body.teacher_id) : user.id;
        const teacher = await one(
          "SELECT id FROM users WHERE id=$1 AND role IN ('teacher','admin') AND active=1",
          [teacherId],
        );
        requireValue(
          teacher && text(body.name, 100),
          400,
          "Turma ou professor inválidos.",
        );
        const course = await one(
          "SELECT id FROM courses WHERE id=$1 AND active=1",
          [text(body.course_id)],
        );
        requireValue(course, 400, "Curso indisponível.");
        const id = randomUUID();
        await query(
          "INSERT INTO groups_table(id,name,course_id,teacher_id) VALUES($1,$2,$3,$4)",
          [id, text(body.name, 100), course.id, teacherId],
        );
        await audit(user.id, "group.created", id);
        return reply({ id }, 201);
      }
      if (path[1] === "enrollments" && path[2] && method === "PUT") {
        await transaction(async () => {
          const group = await one("SELECT * FROM groups_table WHERE id=$1", [
            text(body.group_id),
          ]);
          requireValue(
            group && (user.role === "admin" || group.teacher_id === user.id),
            404,
            "Turma indisponível.",
          );
          const e = await one(
            "SELECT e.*,g.teacher_id FROM enrollments e LEFT JOIN groups_table g ON g.id=e.group_id WHERE e.id=$1",
            [path[2]],
          );
          requireValue(
            e &&
              e.course_id === group.course_id &&
              (user.role === "admin" ||
                !e.group_id ||
                e.teacher_id === user.id),
            403,
            "Não é possível vincular esta matrícula à turma.",
          );
          const has = await one(
            "SELECT id FROM assessments WHERE enrollment_id=$1",
            [e.id],
          );
          requireValue(
            !has || e.group_id === group.id,
            409,
            "Matrícula com avaliações não pode mudar de turma nesta versão.",
          );
          await query("UPDATE enrollments SET group_id=$1 WHERE id=$2", [
            group.id,
            e.id,
          ]);
          await notify(e.user_id, `Você foi vinculado à turma ${group.name}.`);
          await audit(user.id, "enrollment.group_assigned", e.id);
        });
        return reply({ ok: true });
      }
      if (path[1] === "instruments" && path.length === 2 && method === "POST") {
        writable(user);
        const definition = validateInstrument(body.definition);
        requireValue(
          text(body.name, 150) &&
            text(body.version, 30) &&
            ["DISC", "TEMPERAMENT", "CROSS", "PROFILE", "360"].includes(
              body.kind,
            ),
          400,
          "Dados do instrumento inválidos.",
        );
        const id = randomUUID();
        await query(
          "INSERT INTO instruments(id,name,kind,version,definition,created_at) VALUES($1,$2,$3,$4,$5,$6)",
          [
            id,
            text(body.name, 150),
            body.kind,
            text(body.version, 30),
            JSON.stringify(definition),
            now(),
          ],
        );
        await audit(user.id, "instrument.imported", id);
        return reply({ id }, 201);
      }
      if (path[1] === "instruments" && path[2] && method === "GET") {
        const instrument = await one("SELECT * FROM instruments WHERE id=$1", [
          path[2],
        ]);
        requireValue(instrument, 404, "Instrumento não encontrado.");
        return reply({
          ...instrument,
          definition: JSON.parse(instrument.definition),
        });
      }
      if (
        path[1] === "instruments" &&
        path[3] === "approve" &&
        method === "POST"
      ) {
        writable(user);
        requireValue(
          body.confirm === true,
          400,
          "Confirme a aprovação metodológica.",
        );
        const i = await one("SELECT * FROM instruments WHERE id=$1", [path[2]]);
        requireValue(
          i && !i.approved_at,
          409,
          "Instrumento indisponível ou já aprovado.",
        );
        validateInstrument(JSON.parse(i.definition));
        requireValue(
          i.kind !== "360" && i.kind !== "CROSS",
          409,
          "O fluxo de múltiplos avaliadores e o cruzamento dependem das regras metodológicas. Não é possível habilitar estas ferramentas ainda.",
        );
        await query(
          "UPDATE instruments SET approved_by=$1,approved_at=$2 WHERE id=$3",
          [user.id, now(), i.id],
        );
        await audit(user.id, "instrument.approved", i.id);
        return reply({ ok: true });
      }
      if (path[1] === "assessments" && path.length === 2 && method === "POST") {
        const e = await ownedEnrollment(user, text(body.enrollment_id));
        requireValue(
          e.group_id &&
            e.status === "active" &&
            (e.amount_cents === 0 || e.payment_status === "approved"),
          409,
          "Vincule o aluno à turma e regularize o pagamento antes de liberar o teste.",
        );
        const i = await one(
          "SELECT * FROM instruments WHERE id=$1 AND approved_at IS NOT NULL",
          [text(body.instrument_id)],
        );
        requireValue(i, 409, "Selecione um instrumento aprovado.");
        requireValue(
          ["Trabalho", "Família", "Social"].includes(body.context),
          400,
          "Contexto inválido.",
        );
        const deadline = body.deadline ? Date.parse(body.deadline) : null;
        requireValue(
          deadline === null || (Number.isFinite(deadline) && deadline > now()),
          400,
          "Prazo inválido.",
        );
        const id = randomUUID();
        await transaction(async () => {
          await query(
            "INSERT INTO assessments(id,enrollment_id,instrument_id,context,status,deadline,released_by,released_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
            [
              id,
              e.id,
              i.id,
              body.context,
              "available",
              deadline,
              user.id,
              now(),
            ],
          );
          await notify(e.user_id, `O teste ${i.name} está disponível.`);
          await audit(user.id, "assessment.released", id);
        });
        return reply({ id }, 201);
      }
      if (path[1] === "assessments" && path[2]) {
        const a = await ownedAssessment(user, path[2]);
        if (method === "GET") {
          const i = await one("SELECT * FROM instruments WHERE id=$1", [
            a.instrument_id,
          ]);
          return reply({
            ...a,
            answers: JSON.parse(a.answers),
            result: a.result ? JSON.parse(a.result) : null,
            instrument: {
              name: i.name,
              version: i.version,
              definition: JSON.parse(i.definition),
            },
          });
        }
        if (path[3] === "approve" && method === "POST") {
          await transaction(async () => {
            const updated = await one(
              "UPDATE assessments SET status='approved',approved_by=$1,approved_at=$2,feedback=$3,revision=revision+1 WHERE id=$4 AND status='pending' RETURNING enrollment_id",
              [user.id, now(), text(body.feedback, 3000), a.id],
            );
            requireValue(
              updated,
              409,
              "Somente avaliações pendentes podem ser aprovadas.",
            );
            const e = await one("SELECT user_id FROM enrollments WHERE id=$1", [
              a.enrollment_id,
            ]);
            await notify(
              e.user_id,
              "O resultado da sua avaliação foi aprovado.",
            );
            await audit(user.id, "assessment.approved", a.id);
          });
          return reply({ ok: true });
        }
        if (path[3] === "return" && method === "POST") {
          requireValue(
            text(body.feedback, 3000),
            400,
            "Informe a orientação para revisão.",
          );
          const updated = await one(
            "UPDATE assessments SET status='returned',feedback=$1,result=NULL,revision=revision+1 WHERE id=$2 AND status='pending' RETURNING id",
            [text(body.feedback, 3000), a.id],
          );
          requireValue(updated, 409, "A avaliação não está pendente.");
          await audit(user.id, "assessment.returned", a.id);
          return reply({ ok: true });
        }
      }
      if (path[1] === "contents" && method === "POST") {
        const group = await one("SELECT * FROM groups_table WHERE id=$1", [
          text(body.group_id),
        ]);
        requireValue(
          group && (user.role === "admin" || group.teacher_id === user.id),
          404,
          "Turma indisponível.",
        );
        const title = text(body.title, 150),
          content = text(body.body, 10000),
          url = text(body.url, 2000);
        requireValue(
          title && content && (!url || /^https:\/\//i.test(url)),
          400,
          "Informe título, conteúdo e link HTTPS válido quando necessário.",
        );
        await query(
          "INSERT INTO content_items(id,group_id,title,body,url,created_by,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [randomUUID(), group.id, title, content, url || null, user.id, now()],
        );
        return reply({ ok: true }, 201);
      }
      if (path[1] === "finance" && method === "GET") {
        writable(user);
        const payments = await query(
          "SELECT p.*,u.name,c.name AS course_name FROM payments p JOIN enrollments e ON e.id=p.enrollment_id JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id ORDER BY p.updated_at DESC",
        );
        const ledger = await query(
          "SELECT * FROM ledger ORDER BY occurred_at DESC",
        );
        const pending = await query(
          "SELECT e.id,u.name,c.name AS course_name,e.amount_cents,e.payment_status,e.created_at FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE e.amount_cents>0 AND e.payment_status NOT IN ('approved','refunded','partial_refund','charged_back') AND e.status='active'",
        );
        return reply({ payments, ledger, pending });
      }
      if (path[1] === "ledger" && method === "POST") {
        writable(user);
        requireValue(
          ["income", "expense"].includes(body.type) &&
            text(body.description, 200) &&
            Number.isInteger(body.amount_cents) &&
            body.amount_cents > 0 &&
            body.amount_cents <= 100000000,
          400,
          "Lançamento inválido.",
        );
        const date = Date.parse(body.date);
        requireValue(Number.isFinite(date), 400, "Data inválida.");
        const id = randomUUID();
        await query(
          "INSERT INTO ledger(id,type,description,amount_cents,occurred_at,created_by) VALUES($1,$2,$3,$4,$5,$6)",
          [
            id,
            body.type,
            text(body.description, 200),
            body.amount_cents,
            date,
            user.id,
          ],
        );
        await audit(user.id, "ledger.created", id);
        return reply({ id }, 201);
      }
      if (path[1] === "mail" && method === "POST") {
        writable(user);
        if (body.user_id) {
          const target = await one("SELECT * FROM users WHERE id=$1", [
            text(body.user_id),
          ]);
          requireValue(target, 404, "Usuário não encontrado.");
          await transaction(() => queueAccess(target));
          return reply({ ok: true });
        }
        return reply(await deliverMailJobs());
      }
      if (path[1] === "audit" && method === "GET") {
        writable(user);
        return reply(
          await query(
            "SELECT a.*,u.name AS actor FROM audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 200",
          ),
        );
      }
    }
    throw new ApiError(404, "Recurso não encontrado.");
  } catch (error) {
    let status = error instanceof ApiError ? error.status : 500;
    let message =
      error instanceof ApiError
        ? error.message
        : "Não foi possível concluir a operação.";
    if (
      error.code === "23505" ||
      error.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      error.message?.includes("UNIQUE constraint")
    ) {
      status = 409;
      message = "Este cadastro já existe.";
    }
    if (status === 500)
      console.error("API error:", error.code || error.constructor.name);
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers,
    });
  }
}
