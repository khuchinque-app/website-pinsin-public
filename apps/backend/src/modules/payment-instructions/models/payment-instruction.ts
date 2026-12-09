import { model } from "@medusajs/framework/utils"

/**
 * Singleton-ish settings row for the manual (WhatsApp / bank transfer / QRIS)
 * payment flow. The row id is fixed to "default" so the API can always fetch it
 * without a lookup. Only a superadmin may change these values, and every change
 * is written to the audit log — a compromised plain admin must not be able to
 * redirect customer payments.
 */
const PaymentInstruction = model.define("payment_instruction", {
  id: model.id().primaryKey(),
  bank_name: model.text().nullable(),
  bank_account_number: model.text().nullable(),
  bank_account_holder: model.text().nullable(),
  qris_image_url: model.text().nullable(),
  whatsapp_number: model.text().default("6282115158383"),
  unique_code_enabled: model.boolean().default(true),
  payment_deadline_hours: model.number().default(24),
  instructions_id: model.text().nullable(),
  instructions_en: model.text().nullable(),
  updated_by: model.text().nullable(),
})

export default PaymentInstruction
