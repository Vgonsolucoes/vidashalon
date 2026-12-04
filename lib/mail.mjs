import { randomUUID } from "node:crypto";
import { query, one, transaction } from "./db.mjs";
import { token, hash, encrypt, decrypt } from "./security.mjs";
export async function queueAccess(user) {
  const raw = token();
  await query("UPDATE access_tokens SET used=1 WHERE user_id=$1", [user.id]);
  await query(
    "UPDATE mail_jobs SET status='cancelled',payload='' WHERE user_id=$1 AND status IN ('pending','sending','failed')",
    [user.id],
  );
  await query(
    "INSERT INTO access_tokens(token_hash,user_id,expires_at) VALUES($1,$2,$3)",
    [hash(raw), user.id, Date.now() + 86400000],
  );
  const url = `${process.env.APP_URL || "http://localhost:3200"}/ativar#token=${raw}`;
  await query(
    "INSERT INTO mail_jobs(id,user_id,payload,next_attempt) VALUES($1,$2,$3,$4)",
    [
      randomUUID(),
      user.id,
      await encrypt({
        to: user.email,
        name: user.name,
        login: user.role === "student" ? user.cpf : user.email,
        url,
      }),
      Date.now(),
    ],
  );
  return url;
}
const htmlEscape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export async function deliverMailJobs() {
  if (!process.env.SMTP_HOST || !process.env.MAIL_FROM)
    return { configured: false, sent: 0 };
  const { default: nodemailer } = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    requireTLS: process.env.SMTP_SECURE !== "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  let sent = 0;
  for (let i = 0; i < 20; i++) {
    const job = await transaction(() =>
      one(
        `UPDATE mail_jobs SET status='sending',next_attempt=$1,attempts=attempts+1 WHERE id=(SELECT id FROM mail_jobs WHERE (status='pending' OR status='sending') AND next_attempt<=$2 AND attempts<6 ORDER BY next_attempt LIMIT 1) AND next_attempt<=$2 RETURNING *`,
        [Date.now() + 300000, Date.now()],
      ),
    );
    if (!job) break;
    try {
      const payload = await decrypt(job.payload);
      await transport.sendMail({
        from: process.env.MAIL_FROM,
        to: payload.to,
        subject: "Ative seu acesso — Vida Shalom",
        text: `Olá, ${payload.name}! Seu login é ${payload.login}. Defina sua senha neste link de uso único, válido por 24 horas: ${payload.url}. Alunos acessam somente o aplicativo do estudante. Se o link expirar, solicite outro na tela de acesso.`,
        html: `<h1 style="color:#193f29">Vida Shalom</h1><p>Olá, ${htmlEscape(payload.name)}!</p><p>Seu login é <strong>${htmlEscape(payload.login)}</strong>.</p><p><a href="${htmlEscape(payload.url)}">Definir minha senha</a></p><p>Link de uso único válido por 24 horas. Alunos acessam somente o aplicativo do estudante.</p>`,
      });
      await query(
        "UPDATE mail_jobs SET status='sent',payload='',last_error=NULL WHERE id=$1",
        [job.id],
      );
      sent++;
    } catch (error) {
      await query(
        "UPDATE mail_jobs SET status=$1,next_attempt=$2,last_error=$3 WHERE id=$4",
        [
          job.attempts >= 6 ? "failed" : "pending",
          Date.now() + Math.min(3600000, 60000 * 2 ** job.attempts),
          "Falha no envio SMTP. Verifique a configuração e reenvie o acesso.",
          job.id,
        ],
      );
    }
  }
  await transport.close();
  return { configured: true, sent };
}
