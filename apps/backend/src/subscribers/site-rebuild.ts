import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { scheduleSiteRebuild } from "../lib/site-build"

/**
 * Product/category changes must reach the public HTML within about a minute.
 * The event is debounced (10 s), and the systemd timer is the safety net for
 * anything that does not emit an event (banners, theme, pages).
 */
export default async function siteRebuildHandler({
  event,
  container,
}: SubscriberArgs<Record<string, unknown>>) {
  const logger = container.resolve("logger")
  logger.info(`Content changed (${event.name}); scheduling public page rebuild`)
  scheduleSiteRebuild(logger as never)
}

export const config: SubscriberConfig = {
  event: [
    "product.created",
    "product.updated",
    "product.deleted",
    "product-variant.updated",
    "product-category.created",
    "product-category.updated",
    "product-category.deleted",
  ],
}
