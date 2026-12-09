import { MedusaService } from "@medusajs/framework/utils"
import PaymentInstruction from "./models/payment-instruction"

export const PAYMENT_INSTRUCTION_DEFAULTS = {
  id: "default",
  whatsapp_number: "6282115158383",
  unique_code_enabled: true,
  payment_deadline_hours: 24,
}

export type PublicPaymentInstruction = {
  bank_name: string | null
  bank_account_number: string | null
  bank_account_holder: string | null
  qris_image_url: string | null
  whatsapp_number: string
  unique_code_enabled: boolean
  payment_deadline_hours: number
  instructions_id: string | null
  instructions_en: string | null
}

class PaymentInstructionsService extends MedusaService({
  PaymentInstruction,
}) {
  /**
   * Returns the settings row, creating the default one on first use.
   */
  async getSettings() {
    const [existing] = await this.listPaymentInstructions({ id: "default" })
    if (existing) {
      return existing
    }
    return this.createPaymentInstructions(PAYMENT_INSTRUCTION_DEFAULTS)
  }

  async getPublicSettings(): Promise<PublicPaymentInstruction> {
    const settings = await this.getSettings()
    return {
      bank_name: settings.bank_name,
      bank_account_number: settings.bank_account_number,
      bank_account_holder: settings.bank_account_holder,
      qris_image_url: settings.qris_image_url,
      whatsapp_number: settings.whatsapp_number,
      unique_code_enabled: settings.unique_code_enabled,
      payment_deadline_hours: settings.payment_deadline_hours,
      instructions_id: settings.instructions_id,
      instructions_en: settings.instructions_en,
    }
  }

  async saveSettings(input: Record<string, unknown>, updatedBy: string) {
    const current = await this.getSettings()
    return this.updatePaymentInstructions({
      id: current.id,
      ...input,
      updated_by: updatedBy,
    })
  }
}

export default PaymentInstructionsService
