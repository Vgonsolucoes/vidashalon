import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { promisify } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { one, query } from "./db.mjs";
const scrypt = promisify(scryptCallback);
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireValue(condition, status, message) {
  if (!condition) throw new ApiError(status, message);
}
export const text = (value, max = 200) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
export function cpfValid(value) {
  const cpf = String(value).replace(/\D/g, "");
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  for (let n = 9; n <= 10; n++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(cpf[i]) * (n + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(cpf[n])) return false;
  }
  return true;
}
export function validatePerson(body, student = true) {
  const name = text(body.name, 100),
    email = text(body.email).toLowerCase(),
    phone = text(body.phone, 20).replace(/\D/g, ""),
    cpf = text(body.cpf, 20).replace(/\D/g, "");
  requireValue(
    name.length >= 3 && /^[^\r\n]+@[^\s@]+\.[^\s@]+$/.test(email),
    400,
    "Informe nome e e-mail válidos.",
  );
  if (student)
    requireValue(
      cpfValid(cpf) && /^\d{10,11}$/.test(phone),
      400,
      "Informe CPF válido e telefone com DDD.",
    );
  return { name, email, phone, cpf };
}
export async function passwordHash(password) {
  requireValue(
    typeof password === "string" &&
      password.length >= 12 &&
      password.length <= 128,
    400,
    "Use uma senha entre 12 e 128 caracteres.",
  );
  const salt = randomBytes(16).toString("hex");
  const result = await scrypt(password, salt, 64);
  return `${salt}:${result.toString("hex")}`;
}
const dummy =
  "00000000000000000000000000000000:" + Buffer.alloc(64).toString("hex");
export async function passwordMatches(password, encoded) {
  const [salt, expected] = (encoded || dummy).split(":");
  const value = await scrypt(String(password || "").slice(0, 128), salt, 64);
  return timingSafeEqual(value, Buffer.from(expected, "hex")) && !!encoded;
}
export async function limit(key, maximum = 10, windowMs = 900000) {
  const keyHash = hash(key),
    now = Date.now();
  const row = await one(
    `INSERT INTO rate_limits(key_hash,count,expires_at) VALUES($1,1,$2) ON CONFLICT(key_hash) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<$3 THEN 1 ELSE rate_limits.count+1 END, expires_at=CASE WHEN rate_limits.expires_at<$3 THEN $2 ELSE rate_limits.expires_at END RETURNING count`,
    [keyHash, now + windowMs, now],
  );
  requireValue(
    Number(row.count) <= maximum,
    429,
    "Muitas tentativas. Aguarde alguns minutos.",
  );
}
export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    cpf: user.role === "student" ? user.cpf : undefined,
  };
}
export async function session(request, channel) {
  const bearer = request.headers.get("authorization");
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) =>
      s.startsWith(channel === "panel" ? "vs_panel=" : "vs_student="),
    )
    ?.split("=")[1];
  const raw = bearer?.startsWith("Bearer ") ? bearer.slice(7) : cookie;
  requireValue(raw, 401, "Entre para continuar.");
  const user = await one(
    `SELECT u.*,s.channel FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>$2 AND u.active=1`,
    [hash(raw), Date.now()],
  );
  requireValue(
    user && user.channel === channel,
    401,
    "Sua sessão expirou. Entre novamente.",
  );
  requireValue(
    channel === "panel"
      ? ["admin", "teacher"].includes(user.role)
      : user.role === "student",
    403,
    "Este acesso não é permitido para seu perfil.",
  );
  return user;
}
let encryptionKey;
async function key() {
  if (encryptionKey) return encryptionKey;
  if (process.env.DATA_ENCRYPTION_KEY) {
    requireValue(
      /^[a-fA-F0-9]{64}$/.test(process.env.DATA_ENCRYPTION_KEY),
      500,
      "Chave de criptografia inválida.",
    );
    return (encryptionKey = Buffer.from(
      process.env.DATA_ENCRYPTION_KEY,
      "hex",
    ));
  }
  requireValue(
    process.env.NODE_ENV !== "production",
    503,
    "Configure a chave de criptografia no servidor.",
  );
  const dir = path.resolve(
    /*turbopackIgnore: true*/ process.env.DATA_DIR || "./data",
  );
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, ".encryption-key");
  try {
    return (encryptionKey = Buffer.from(
      (await readFile(file, "utf8")).trim(),
      "hex",
    ));
  } catch {
    encryptionKey = randomBytes(32);
    await writeFile(file, encryptionKey.toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
    return encryptionKey;
  }
}
export async function encrypt(value) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", await key(), iv);
  const content = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    content.toString("hex"),
  ].join(".");
}
export async function decrypt(value) {
  const [iv, tag, data] = value.split(".");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    await key(),
    Buffer.from(iv, "hex"),
  );
  cipher.setAuthTag(Buffer.from(tag, "hex"));
  return JSON.parse(
    Buffer.concat([
      cipher.update(Buffer.from(data, "hex")),
      cipher.final(),
    ]).toString("utf8"),
  );
}
export function originCheck(request) {
  if (
    ["GET", "HEAD", "OPTIONS"].includes(request.method) ||
    request.headers.get("authorization")?.startsWith("Bearer ")
  )
    return;
  const origin = request.headers.get("origin");
  const allowed = [
    new URL(process.env.APP_URL || "http://localhost:3200").origin,
    ...(process.env.ALLOWED_ORIGINS || "").split(",").filter(Boolean),
  ];
  requireValue(
    origin && allowed.includes(origin),
    403,
    "Origem da solicitação não permitida.",
  );
}
