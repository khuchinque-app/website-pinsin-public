import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PAYMENT_INSTRUCTIONS_MODULE } from "../../../modules/payment-instructions"
import type PaymentInstructionsService from "../../../modules/payment-instructions/service"

/**
 * GET /store/payment-instructions — public: what the checkout/confirmation page
 * needs to show (bank account, QRIS image, WhatsApp number). No actor ids, no
 * audit data.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: PaymentInstructionsService = req.scope.resolve(
    PAYMENT_INSTRUCTIONS_MODULE
  )
  const settings = await service.getPublicSettings()
  res.json({ payment_instructions: settings })
}
