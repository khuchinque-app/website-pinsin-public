import type { MedusaContainer } from "@medusajs/framework/types"
import cancelUnpaidOrders from "../jobs/cancel-unpaid-orders"

/**
 * Manual trigger for the auto-cancel job, used in tests and for operations:
 *   pnpm exec medusa exec src/scripts/cancel-unpaid-orders-now.ts
 * The scheduled job runs from the worker every 15 minutes.
 */
export default async function runNow({ container }: { container: MedusaContainer }) {
  await cancelUnpaidOrders(container)
}
