import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { getActorId } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"

/**
 * Customer members are NOT admin users: a shop customer is a separate Medusa
 * entity (Modules.CUSTOMER) with its own login. This route lets a superadmin
 * create one with a group (Retail / Reseller / Grosir) from the same screen
 * where staff members are managed.
 */
const CUSTOMER_GROUPS = ["Retail", "Reseller", "Grosir"]
const MIN_PASSWORD = 12

/** GET /admin/rbac/customers — the three groups and how many customers each has. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const customerService = req.scope.resolve(Modules.CUSTOMER) as unknown as {
    listCustomerGroups: (
      filters: Record<string, unknown>,
      config?: Record<string, unknown>
    ) => Promise<{ id: string; name: string }[]>
    listCustomers: (
      filters: Record<string, unknown>,
      config?: Record<string, unknown>
    ) => Promise<{ id: string; email: string; first_name: string | null; groups?: { id: string }[] }[]>
  }

  const groups = await customerService.listCustomerGroups({}, { take: 100 })
  const customers = await customerService.listCustomers({}, { take: 200 })

  res.json({
    groups: CUSTOMER_GROUPS.map((name) => {
      const existing = groups.find(
        (group) => group.name.toLowerCase() === name.toLowerCase()
      )
      return { id: existing?.id ?? null, name }
    }),
    customers: customers.map((customer) => ({
      id: customer.id,
      email: customer.email,
      first_name: customer.first_name,
    })),
  })
}

/** POST /admin/rbac/customers  body: { email, first_name?, password, group } */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const firstName = typeof body.first_name === "string" ? body.first_name.trim() : ""
  const password = typeof body.password === "string" ? body.password : ""
  const groupName = typeof body.group === "string" ? body.group : "Retail"

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Email tidak valid.")
  }
  if (password.length < MIN_PASSWORD) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Password minimal ${MIN_PASSWORD} karakter.`
    )
  }
  if (!CUSTOMER_GROUPS.includes(groupName)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Grup harus salah satu dari: ${CUSTOMER_GROUPS.join(", ")}.`
    )
  }

  const customerService = req.scope.resolve(Modules.CUSTOMER) as unknown as {
    listCustomers: (
      filters: Record<string, unknown>,
      config?: Record<string, unknown>
    ) => Promise<{ id: string }[]>
    listCustomerGroups: (
      filters: Record<string, unknown>,
      config?: Record<string, unknown>
    ) => Promise<{ id: string; name: string }[]>
    createCustomerGroups: (data: { name: string }) => Promise<{ id: string; name: string }>
    createCustomers: (data: Record<string, unknown>) => Promise<{ id: string; email: string }>
  }

  const existing = await customerService.listCustomers({ email }, { take: 1 })
  if (existing.length) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Email pelanggan ini sudah terdaftar.")
  }

  let group = (
    await customerService.listCustomerGroups({}, { take: 100 })
  ).find((item) => item.name.toLowerCase() === groupName.toLowerCase())
  if (!group) {
    group = await customerService.createCustomerGroups({ name: groupName })
  }

  const customer = await customerService.createCustomers({
    email,
    first_name: firstName || null,
    groups: [{ id: group.id }],
    has_account: true,
  })

  const authService = req.scope.resolve(Modules.AUTH)
  const registered = await authService.register("emailpass", {
    body: { email, password },
  })
  if (!registered.success || !registered.authIdentity) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      `Pelanggan dibuat tetapi login gagal: ${registered.error ?? "unknown error"}`
    )
  }
  await authService.updateAuthIdentities({
    id: registered.authIdentity.id,
    app_metadata: { customer_id: customer.id },
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "customer.created",
    entity: "customer",
    entity_id: customer.id,
    details: { email, group: groupName },
    ip: req.ip ?? null,
  })

  res.status(201).json({
    customer: { id: customer.id, email: customer.email, group: groupName },
  })
}
