import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { PAYMENT_INSTRUCTIONS_MODULE } from "../../../modules/payment-instructions"
import type PaymentInstructionsService from "../../../modules/payment-instructions/service"
import { recordAudit } from "../../../lib/audit"
import { getActorId } from "../../../lib/roles"

const ALLOWED_FIELDS = [
  "bank_name",
  "bank_account_number",
  "bank_account_holder",
  "qris_image_url",
  "whatsapp_number",
  "unique_code_enabled",
  "payment_deadline_hours",
  "instructions_id",
  "instructions_en",
] as const

/**
 * GET/POST /admin/payment-instructions — bank details, QRIS image and the
 * WhatsApp number shown to customers. Superadmin only; every change audited and
 * alerted. A compromised plain admin cannot redirect customer payments.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: PaymentInstructionsService = req.scope.resolve(
    PAYMENT_INSTRUCTIONS_MODULE
  )
  const settings = await service.getSettings()
  res.json({
    payment_instructions: settings,
    // Shown as a warning banner on the Kontak & Pembayaran screen so the owner
    // knows whether an alert leaves the server at all.
    alert_channels: {
      telegram: Boolean(
        process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID
      ),
      webhook: Boolean(process.env.PAYMENT_ALERT_WEBHOOK_URL),
    },
  })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const patch: Record<string, unknown> = {}

  for (const field of ALLOWED_FIELDS) {
    if (body[field] !== undefined) {
      patch[field] = body[field]
    }
  }

  if (!Object.keys(patch).length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Tidak ada perubahan yang dikirim."
    )
  }

  if (patch.whatsapp_number !== undefined) {
    const digits = String(patch.whatsapp_number).replace(/[^0-9]/g, "")
    if (!/^62[0-9]{8,14}$/.test(digits)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Nomor WhatsApp harus format internasional tanpa tanda plus, contoh 6282115158383."
      )
    }
    patch.whatsapp_number = digits
  }

  if (patch.payment_deadline_hours !== undefined) {
    const hours = Number(patch.payment_deadline_hours)
    if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Batas waktu pembayaran harus antara 1 dan 168 jam."
      )
    }
    patch.payment_deadline_hours = hours
  }

  const service: PaymentInstructionsService = req.scope.resolve(
    PAYMENT_INSTRUCTIONS_MODULE
  )
  const actorId = getActorId(req) ?? "unknown"
  const before = (await service.getSettings()) as Record<string, unknown>
  const updated = (await service.saveSettings(patch, actorId)) as Record<
    string,
    unknown
  >

  const changes: Record<string, { from: unknown; to: unknown }> = {}
  for (const key of Object.keys(patch)) {
    if (String(before[key] ?? "") !== String(updated[key] ?? "")) {
      changes[key] = { from: before[key] ?? null, to: updated[key] ?? null }
    }
  }

  await recordAudit(req.scope, {
    actor_id: actorId,
    action: "payment_instructions.updated",
    entity: "payment_instruction",
    entity_id: String(updated.id ?? "default"),
    details: { changes },
    ip: req.ip ?? null,
  })

  // Best-effort alert to the owner. Configure ALERT_WEBHOOK_URL to receive it
  // (Slack/Discord/ntfy compatible JSON webhook).
  await sendPaymentAlert(req, changes)

  res.json({ payment_instructions: updated })
}

/**
 * Best-effort alert to the owner when payment details change.
 *
 * Order of preference: Telegram bot (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID),
 * then a Slack/Discord/ntfy style webhook (PAYMENT_ALERT_WEBHOOK_URL).
 * When neither is configured the audit log is still written and the admin
 * screen shows a warning banner; nothing is silently lost.
 */
async function sendPaymentAlert(
  req: MedusaRequest,
  changes: Record<string, unknown>
) {
  if (!Object.keys(changes).length) return
  const logger = req.scope.resolve("logger") as {
    error: (message: string) => void
  }
  const text = `PERINGATAN: detail pembayaran toko diubah oleh ${getActorId(req) ?? "unknown"}. Periksa Riwayat Perubahan.`

  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (token && chatId) {
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
      })
    } catch (error) {
      logger.error(`Telegram payment alert failed: ${(error as Error).message}`)
    }
  }

  const url = process.env.PAYMENT_ALERT_WEBHOOK_URL
  if (!url) return
  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, changes }),
    })
  } catch (error) {
    logger.error(`Payment alert failed: ${(error as Error).message}`)
  }
}
