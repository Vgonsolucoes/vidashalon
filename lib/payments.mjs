import { createHmac, timingSafeEqual } from "node:crypto";
import { query, one, transaction, db } from "./db.mjs";
import { requireValue, ApiError } from "./security.mjs";
export async function mpFetch(path, init = {}) {
  requireValue(
    process.env.MERCADO_PAGO_ACCESS_TOKEN,
    503,
    "Pagamentos ainda não configurados. Entre em contato com a equipe.",
  );
  const response = await fetch("https://api.mercadopago.com" + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new ApiError(
      502,
      "Não foi possível comunicar com o Mercado Pago. Tente novamente.",
    );
  return response.json();
}
export async function checkout(enrollmentId, userId) {
  const enrollment = await one(
    `SELECT e.*,c.name,u.email FROM enrollments e JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=e.user_id WHERE e.id=$1 AND e.user_id=$2`,
    [enrollmentId, userId],
  );
  requireValue(enrollment, 404, "Matrícula não encontrada.");
  requireValue(enrollment.status === "active", 409, "Matrícula inativa.");
  requireValue(
    enrollment.amount_cents > 0 && enrollment.payment_status !== "approved",
    409,
    "Esta matrícula não possui pagamento pendente.",
  );
  requireValue(
    !["refunded", "partial_refund", "charged_back"].includes(
      enrollment.payment_status,
    ),
    409,
    "Há um estorno nesta matrícula. Fale com a equipe antes de gerar um novo pagamento.",
  );
  if (enrollment.checkout_url) return { url: enrollment.checkout_url };
  const base = process.env.APP_URL;
  requireValue(
    base?.startsWith("https://"),
    503,
    "Configure o domínio HTTPS para habilitar pagamentos.",
  );
  const preference = await mpFetch("/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": `enrollment-${enrollment.id}` },
    body: JSON.stringify({
      items: [
        {
          id: enrollment.id,
          title: enrollment.name,
          quantity: 1,
          currency_id: "BRL",
          unit_price: enrollment.amount_cents / 100,
        },
      ],
      payer: { email: enrollment.email },
      external_reference: enrollment.id,
      notification_url: base + "/api/webhooks/mercadopago",
      back_urls: {
        success: base + "/estudante?pagamento=retorno",
        pending: base + "/estudante?pagamento=pendente",
        failure: base + "/estudante?pagamento=falha",
      },
      auto_return: "approved",
      payment_methods: {
        excluded_payment_types: [
          { id: "ticket" },
          { id: "atm" },
          { id: "debit_card" },
          { id: "digital_currency" },
        ],
      },
    }),
  });
  const url =
    process.env.MERCADO_PAGO_SANDBOX === "false"
      ? preference.init_point
      : preference.sandbox_init_point;
  requireValue(
    typeof url === "string" &&
      /^https:\/\/(sandbox\.)?mercadopago\.com(\.br)?\//.test(url),
    502,
    "Link de pagamento inválido.",
  );
  await query(
    "UPDATE enrollments SET payment_preference=$1,checkout_url=$2 WHERE id=$3",
    [preference.id, url, enrollment.id],
  );
  return { url };
}
export function verifySignature(request, url) {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  requireValue(secret, 503, "Webhook não configurado.");
  const parts = Object.fromEntries(
    (request.headers.get("x-signature") || "")
      .split(",")
      .map((v) => v.trim().split("=")),
  );
  const id = url.searchParams.get("data.id")?.toLowerCase();
  const requestId = request.headers.get("x-request-id");
  requireValue(
    id &&
      requestId &&
      /^\d+$/.test(parts.ts || "") &&
      /^[a-f0-9]{64}$/i.test(parts.v1 || ""),
    401,
    "Assinatura inválida.",
  );
  const timestamp = Number(parts.ts) * (parts.ts.length <= 10 ? 1000 : 1);
  requireValue(
    Math.abs(Date.now() - timestamp) < 300000,
    401,
    "Notificação expirada.",
  );
  const expected = createHmac("sha256", secret)
    .update(`id:${id};request-id:${requestId};ts:${parts.ts};`)
    .digest();
  requireValue(
    timingSafeEqual(expected, Buffer.from(parts.v1, "hex")),
    401,
    "Assinatura inválida.",
  );
  return id;
}
export async function syncPayment(payment) {
  return transaction(async () => {
    const enrollment = await one(
      "SELECT * FROM enrollments WHERE id=$1" +
        ((await db()).kind === "postgres" ? " FOR UPDATE" : ""),
      [String(payment.external_reference || "")],
    );
    requireValue(
      enrollment &&
        payment.currency_id === "BRL" &&
        Number.isFinite(payment.transaction_amount) &&
        Math.round(payment.transaction_amount * 100) ===
          enrollment.amount_cents,
      422,
      "Pagamento não corresponde à matrícula.",
    );
    requireValue(
      payment.live_mode === (process.env.MERCADO_PAGO_SANDBOX === "false"),
      422,
      "Ambiente de pagamento divergente.",
    );
    const updated = Date.parse(payment.date_last_updated);
    requireValue(Number.isFinite(updated), 422, "Data do pagamento inválida.");
    const current = await one("SELECT * FROM payments WHERE id=$1", [
      String(payment.id),
    ]);
    if (current && Number(current.provider_updated_at) >= updated)
      return { received: true };
    const refunded =
      payment.status === "refunded"
        ? enrollment.amount_cents
        : Math.round(Number(payment.transaction_amount_refunded || 0) * 100);
    requireValue(
      Number.isFinite(refunded) &&
        refunded >= 0 &&
        refunded <= enrollment.amount_cents,
      422,
      "Valor do reembolso inválido.",
    );
    await query(
      `INSERT INTO payments(id,enrollment_id,status,amount_cents,method,provider_updated_at,updated_at,refunded_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET status=$3,provider_updated_at=$6,updated_at=$7,refunded_cents=$8`,
      [
        String(payment.id),
        enrollment.id,
        payment.status,
        enrollment.amount_cents,
        String(payment.payment_type_id || "unknown"),
        updated,
        Date.now(),
        refunded,
      ],
    );
    const paid = await one(
      "SELECT COALESCE(SUM(amount_cents-refunded_cents),0) AS total FROM payments WHERE enrollment_id=$1 AND status='approved'",
      [enrollment.id],
    );
    const latest = await one(
      "SELECT status FROM payments WHERE enrollment_id=$1 ORDER BY provider_updated_at DESC LIMIT 1",
      [enrollment.id],
    );
    const status =
      Number(paid.total) >= enrollment.amount_cents
        ? "approved"
        : Number(paid.total) > 0
          ? "partial_refund"
          : latest.status;
    await query("UPDATE enrollments SET payment_status=$1 WHERE id=$2", [
      status,
      enrollment.id,
    ]);
    return { received: true };
  });
}
