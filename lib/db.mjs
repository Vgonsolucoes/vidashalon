import { mkdir } from "node:fs/promises";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
const context = new AsyncLocalStorage();
let connection;
let queue = Promise.resolve();
export async function db() {
  if (context.getStore()) return context.getStore();
  if (!connection) connection = open();
  return connection;
}
async function open() {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
    });
    return {
      kind: "postgres",
      query: async (sql, values = []) => (await pool.query(sql, values)).rows,
      pool,
    };
  }
  if (process.env.NODE_ENV === "production")
    throw new Error("DATABASE_URL é obrigatório em produção.");
  const { DatabaseSync } = await import("node:sqlite");
  const directory = path.resolve(
    /*turbopackIgnore: true*/ process.env.DATA_DIR || "./data",
  );
  await mkdir(directory, { recursive: true });
  const sqlite = new DatabaseSync(path.join(directory, "vida-shalom.sqlite"));
  sqlite.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;",
  );
  return {
    kind: "sqlite",
    query: async (sql, values = []) => {
      const parameters = [];
      const text = sql.replace(/\$(\d+)/g, (_, i) => {
        parameters.push(values[Number(i) - 1]);
        return "?";
      });
      const statement = sqlite.prepare(text);
      if (/^\s*(SELECT|WITH|PRAGMA)/i.test(sql) || /RETURNING/i.test(sql))
        return statement.all(...parameters);
      statement.run(...parameters);
      return [];
    },
    sqlite,
  };
}
export async function query(sql, values = []) {
  if (!context.getStore()) await queue;
  return (await db()).query(sql, values);
}
export async function one(sql, values = []) {
  return (await query(sql, values))[0] || null;
}
export async function transaction(fn) {
  if (context.getStore()) return fn();
  const database = await db();
  if (database.kind === "postgres") {
    const client = await database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await context.run(
        {
          kind: "postgres",
          query: async (sql, values = []) =>
            (await client.query(sql, values)).rows,
        },
        fn,
      );
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  const prior = queue;
  let release;
  queue = new Promise((resolve) => (release = resolve));
  await prior;
  try {
    await database.query("BEGIN IMMEDIATE");
    const result = await context.run(database, fn);
    await database.query("COMMIT");
    return result;
  } catch (error) {
    await database.query("ROLLBACK");
    throw error;
  } finally {
    release();
  }
}
let migrated;
export function migrate() {
  if (!migrated)
    migrated = (async () => {
      const statements = [
        `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, cpf TEXT UNIQUE, email TEXT NOT NULL UNIQUE, phone TEXT, role TEXT NOT NULL CHECK(role IN ('admin','teacher','student')), password_hash TEXT, active INTEGER NOT NULL DEFAULT 1, created_at BIGINT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), channel TEXT NOT NULL, expires_at BIGINT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS access_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at BIGINT NOT NULL, used INTEGER NOT NULL DEFAULT 0)`,
        `CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>=0), active INTEGER NOT NULL DEFAULT 1)`,
        `CREATE TABLE IF NOT EXISTS groups_table (id TEXT PRIMARY KEY, name TEXT NOT NULL, course_id TEXT NOT NULL REFERENCES courses(id), teacher_id TEXT NOT NULL REFERENCES users(id))`,
        `CREATE TABLE IF NOT EXISTS enrollments (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), course_id TEXT NOT NULL REFERENCES courses(id), group_id TEXT REFERENCES groups_table(id), status TEXT NOT NULL DEFAULT 'active', amount_cents INTEGER NOT NULL, payment_status TEXT NOT NULL, payment_preference TEXT, checkout_url TEXT, created_at BIGINT NOT NULL, UNIQUE(user_id,course_id))`,
        `CREATE TABLE IF NOT EXISTS instruments (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('DISC','TEMPERAMENT','CROSS','PROFILE','360')), version TEXT NOT NULL, definition TEXT NOT NULL, approved_by TEXT REFERENCES users(id), approved_at BIGINT, created_at BIGINT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS assessments (id TEXT PRIMARY KEY, enrollment_id TEXT NOT NULL REFERENCES enrollments(id), instrument_id TEXT NOT NULL REFERENCES instruments(id), context TEXT NOT NULL CHECK(context IN ('Trabalho','Família','Social')), status TEXT NOT NULL CHECK(status IN ('available','progress','pending','approved','returned')), answers TEXT NOT NULL DEFAULT '{}', result TEXT, feedback TEXT, deadline BIGINT, released_by TEXT NOT NULL REFERENCES users(id), released_at BIGINT NOT NULL, submitted_at BIGINT, approved_by TEXT REFERENCES users(id), approved_at BIGINT, revision INTEGER NOT NULL DEFAULT 0)`,
        `CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, enrollment_id TEXT NOT NULL REFERENCES enrollments(id), status TEXT NOT NULL, amount_cents INTEGER NOT NULL, refunded_cents INTEGER NOT NULL DEFAULT 0, method TEXT NOT NULL, provider_updated_at BIGINT NOT NULL, updated_at BIGINT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK(type IN ('income','expense')), description TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0), occurred_at BIGINT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id))`,
        `CREATE TABLE IF NOT EXISTS content_items (id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups_table(id), title TEXT NOT NULL, body TEXT NOT NULL, url TEXT, created_by TEXT NOT NULL REFERENCES users(id), created_at BIGINT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), message TEXT NOT NULL, created_at BIGINT NOT NULL, read_at BIGINT)`,
        `CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL, entity_id TEXT, created_at BIGINT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS mail_jobs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, next_attempt BIGINT NOT NULL, last_error TEXT)`,
        `CREATE TABLE IF NOT EXISTS rate_limits (key_hash TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at BIGINT NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_assessments_enrollment ON assessments(enrollment_id)`,
        `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
        `CREATE INDEX IF NOT EXISTS idx_enrollment_group ON enrollments(group_id)`,
      ];
      await transaction(async () => {
        const postgres = (await db()).kind === "postgres";
        if (postgres) await query("SELECT pg_advisory_xact_lock(881652)");
        for (const statement of statements) await query(statement);
        const columns = postgres
          ? await query(
              "SELECT column_name AS name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='payments'",
            )
          : await query("PRAGMA table_info(payments)");
        if (!columns.some((c) => c.name === "refunded_cents"))
          await query(
            "ALTER TABLE payments ADD COLUMN refunded_cents INTEGER NOT NULL DEFAULT 0",
          );
      });
    })().catch((error) => {
      migrated = null;
      throw error;
    });
  return migrated;
}
