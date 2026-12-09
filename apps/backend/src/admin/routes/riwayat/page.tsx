import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Clock } from "../../components/icons"
import { Badge, Button, Text, toast, usePrompt } from "@medusajs/ui"
import {
  ErrorNote,
  Loader,
  PageShell,
  Section,
  useApiData,
} from "../../components/ui"
import { apiPost, errorMessage } from "../../lib/api"

type AuditLog = {
  id: string
  created_at: string
  actor_id: string | null
  actor_email: string | null
  action: string
  entity: string | null
  entity_id: string | null
  details: Record<string, unknown> | null
}

type Dashboard = {
  unpaid_orders: number
  awaiting_payment_orders: number
  todays_orders: number
  low_stock: { id: string; title: string; sku: string | null; inventory_quantity: number }[]
  low_stock_threshold: number
}

const REVERTABLE = [
  "theme.updated",
  "page.updated",
  "page.published",
  "page.unpublished",
  "store_status.updated",
  "payment_instructions.updated",
]

const LABELS: Record<string, string> = {
  "theme.updated": "Tampilan diubah",
  "page.updated": "Halaman diubah",
  "page.published": "Halaman diterbitkan",
  "page.unpublished": "Halaman disembunyikan",
  "page.created": "Halaman dibuat",
  "page.deleted": "Halaman dihapus",
  "store_status.updated": "Toko dibuka/ditutup",
  "payment_instructions.updated": "Info pembayaran diubah",
  "payment_instructions": "Info pembayaran",
  "menu_item.created": "Menu ditambah",
  "menu_item.updated": "Menu diubah",
  "menu_item.deleted": "Menu dihapus",
  "media.uploaded": "Foto diunggah",
  "media.updated": "Keterangan foto diubah",
  "media.deleted": "Foto dihapus",
  "product_highlight.updated": "Produk unggulan diubah",
  "user.role_changed": "Peran pengguna diubah",
  "audit.reverted": "Perubahan dikembalikan",
  "storefront_content.updated": "Banner/promo diubah",
}

const formatDate = (value: string) =>
  new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  })

const RiwayatPage = () => {
  const logs = useApiData<{ audit_logs: AuditLog[] }>("/admin/audit-trail?limit=200")
  const dashboard = useApiData<Dashboard>("/admin/dashboard")
  const prompt = usePrompt()
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (logs.error) {
      // A plain admin gets 403 here: that is expected, not a crash.
    }
  }, [logs.error])

  const revert = async (entry: AuditLog) => {
    const confirmed = await prompt({
      title: "Kembalikan perubahan ini?",
      description:
        "Isi sebelum perubahan akan dipakai lagi dan tindakan ini dicatat di riwayat.",
      confirmText: "Kembalikan",
      cancelText: "Batal",
    })
    if (!confirmed) return
    setBusy(entry.id)
    try {
      await apiPost(`/admin/audit-trail/${entry.id}/revert`, {})
      toast.success("Perubahan dikembalikan.")
      logs.refresh()
      dashboard.refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const stats = dashboard.data

  return (
    <PageShell
      title="Beranda & Riwayat Perubahan"
      description="Angka penting hari ini dan catatan semua perubahan."
    >
      <Section title="Ringkasan hari ini">
        {dashboard.loading && !stats ? <Loader /> : null}
        <ErrorNote message={dashboard.error} />
        {stats ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Pesanan belum dibayar" value={stats.unpaid_orders + stats.awaiting_payment_orders} />
              <Stat label="Pesanan hari ini" value={stats.todays_orders} />
              <Stat
                label="Stok menipis"
                value={stats.low_stock.length}
                hint={`≤ ${stats.low_stock_threshold} unit`}
              />
            </div>
            {stats.low_stock.length ? (
              <div className="rounded-lg border border-ui-border-base">
                {stats.low_stock.map((variant) => (
                  <div
                    key={variant.id}
                    className="flex items-center justify-between border-b border-ui-border-base px-4 py-2 last:border-0"
                  >
                    <Text size="small">
                      {variant.title}
                      {variant.sku ? ` · ${variant.sku}` : ""}
                    </Text>
                    <Badge size="2xsmall" color="orange">
                      sisa {variant.inventory_quantity}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </Section>

      <Section
        title="Riwayat perubahan"
        description="Superadmin dapat mengembalikan perubahan tampilan, halaman, status toko dan info pembayaran."
        actions={
          <Button size="small" variant="secondary" onClick={() => logs.refresh()}>
            Muat ulang
          </Button>
        }
      >
        {logs.loading && !logs.data ? <Loader /> : null}
        {logs.error ? (
          <ErrorNote
            message={
              logs.error.toLowerCase().includes("superadmin")
                ? "Riwayat lengkap hanya untuk superadmin."
                : logs.error
            }
          />
        ) : null}
        {logs.data?.audit_logs?.length ? (
          <div className="divide-y divide-ui-border-base rounded-lg border border-ui-border-base">
            {logs.data.audit_logs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div>
                  <Text size="small" weight="plus">
                    {LABELS[entry.action] || entry.action}
                  </Text>
                  <Text size="xsmall" className="text-ui-fg-subtle">
                    {formatDate(entry.created_at)}
                    {entry.actor_id ? ` · oleh ${entry.actor_id}` : ""}
                    {entry.entity ? ` · ${entry.entity}` : ""}
                  </Text>
                </div>
                {REVERTABLE.includes(entry.action) ? (
                  <Button
                    size="small"
                    variant="secondary"
                    isLoading={busy === entry.id}
                    onClick={() => revert(entry)}
                  >
                    Kembalikan
                  </Button>
                ) : (
                  <Badge size="2xsmall">tercatat</Badge>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </Section>
    </PageShell>
  )
}

const Stat = ({
  label,
  value,
  hint,
}: {
  label: string
  value: number
  hint?: string
}) => (
  <div className="rounded-lg border border-ui-border-base px-4 py-3">
    <Text size="xsmall" className="text-ui-fg-subtle">
      {label}
    </Text>
    <Text size="xlarge" weight="plus">
      {value}
    </Text>
    {hint ? (
      <Text size="xsmall" className="text-ui-fg-subtle">
        {hint}
      </Text>
    ) : null}
  </div>
)

export const config = defineRouteConfig({
  label: "Riwayat & Ringkasan",
  icon: Clock,
  rank: 9,
})

export default RiwayatPage
