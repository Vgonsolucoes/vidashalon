import { migrate, one, query, transaction } from "../lib/db.mjs";
import { queueAccess } from "../lib/mail.mjs";
import { randomUUID } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
await migrate();
const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  throw new Error("Defina ADMIN_EMAIL no ambiente para criar o administrador.");
const name = process.env.ADMIN_NAME || "Administrador Vida Shalom";
if (await one("SELECT id FROM users WHERE email=$1", [email]))
  throw new Error("Administrador já cadastrado. Use a recuperação de acesso.");
const url = await transaction(async () => {
  const user = { id: randomUUID(), name, email, role: "admin" };
  await query(
    "INSERT INTO users(id,name,email,role,created_at) VALUES($1,$2,$3,$4,$5)",
    [user.id, name, email, "admin", Date.now()],
  );
  return queueAccess(user);
});
if (process.env.NODE_ENV !== "production") {
  const dir = path.resolve(process.env.DATA_DIR || "data");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "admin-activation.txt"), url, { mode: 0o600 });
  console.log(
    "Administrador criado. Ativação local salva em data/admin-activation.txt (ignorado pelo Git).",
  );
} else
  console.log(
    "Administrador criado. Execute o worker de e-mail para enviar a ativação.",
  );
process.exit(0);
