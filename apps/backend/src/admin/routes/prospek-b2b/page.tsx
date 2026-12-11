import { useMemo, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Phone } from "../../components/icons"
import { Button, Text, Textarea, toast, usePrompt } from "@medusajs/ui"
import {
  EmptyNote,
  ErrorNote,
  Loader,
  PageShell,
  TextField,
  useApiData,
} from "../../components/ui"
import { apiDelete, apiFetch, errorMessage } from "../../lib/api"

type Lead = {
  id: string
  created_at: string
  name: string
  company_name: string | null
  city: string | null
  province: string | null
  buyer_type: string
  est_volume: string | null
  whatsapp: string
  email: string | null
  message: string | null
  source_page: string | null
  status: string
  notes: string | null
  download_count: number
  token_expires_at: string | null
}

const STATUSES = [
  { value: "baru", label: "Baru" },
  { value: "dihubungi", label: "Sudah dihubungi" },
  { value: "sampel_dikirim", label: "Sampel dikirim" },
  { value: "mitra_aktif", label: "Mitra aktif" },
  { value: "tidak_lanjut", label: "Tidak lanjut" },
]

const STATUS_LABEL: Record<string, string> = Object.fromEntries(
  STATUSES.map((status) => [status.value, status.label])
)

const formatDate = (value: string) =>
  new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })

const ProspekB2bPage = () => {
  const { data, loading, error, refresh } = useApiData<{ leads: Lead[] }>(
    "/admin/b2b-leads"
  )
  const prompt = usePrompt()
  const [statusFilter, setStatusFilter] = useState("")
  const [cityFilter, setCityFilter] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  const leads = useMemo(() => {
    const list = data?.leads || []
    return list.filter(
      (lead) =>
        (!statusFilter || lead.status === statusFilter) &&
        (!cityFilter ||
          (lead.city || "").toLowerCase().includes(cityFilter.toLowerCase()))
    )
  }, [data, statusFilter, cityFilter])

  const patch = async (lead: Lead, body: Record<string, unknown>) => {
    setBusyId(lead.id)
    try {
      await apiFetch(`/admin/b2b-leads/${lead.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      })
      toast.success("Prospek diperbarui.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (lead: Lead) => {
    const confirmed = await prompt({
      title: "Hapus prospek?",
      description: `Data "${lead.name}" akan dihapus permanen. Gunakan hanya untuk data uji atau duplikat.`,
      confirmText: "Hapus",
      cancelText: "Batal",
    })
    if (!confirmed) return
    setBusyId(lead.id)
    try {
      await apiDelete(`/admin/b2b-leads/${lead.id}`)
      toast.success("Prospek dihapus.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusyId(null)
    }
  }

  if (loading && !data) return <Loader />
  if (error) return <ErrorNote message={error} />

  return (
    <PageShell
      title="Prospek B2B"
      description="Permintaan harga grosir dari formulir publik. Hubungi lewat WhatsApp, ubah status, dan catat hasilnya."
      actions={
        <Button size="small" variant="secondary" asChild>
          <a href="/admin/b2b-leads/export">Unduh CSV</a>
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1">
          <Text size="xsmall" className="text-ui-fg-subtle">
            Status
          </Text>
          <select
            className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">Semua status</option>
            {STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        <TextField
          label="Kota"
          value={cityFilter}
          onChange={setCityFilter}
          placeholder="Cari kota"
        />
        <div className="flex items-end">
          <Text size="small" className="text-ui-fg-subtle">
            {leads.length} prospek
          </Text>
        </div>
      </div>

      {leads.length === 0 ? <EmptyNote>Belum ada prospek.</EmptyNote> : null}

      <div className="flex flex-col gap-3">
        {leads.map((lead) => (
          <div
            key={lead.id}
            className="flex flex-col gap-3 rounded-lg border border-ui-border-base p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Text size="small" weight="plus">
                  {lead.name}
                  {lead.company_name ? ` — ${lead.company_name}` : ""}
                </Text>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {[
                    lead.buyer_type,
                    [lead.city, lead.province].filter(Boolean).join(", "),
                    lead.est_volume,
                    formatDate(lead.created_at),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  Unduhan daftar harga: {lead.download_count}
                  {lead.token_expires_at
                    ? ` · tautan berlaku sampai ${formatDate(lead.token_expires_at)}`
                    : ""}
                </Text>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-ui-border-base px-2 py-0.5 text-xs">
                  {STATUS_LABEL[lead.status] || lead.status}
                </span>
                <Button size="small" variant="secondary" asChild>
                  <a
                    href={`https://wa.me/${lead.whatsapp.replace(/^0/, "62").replace(/[^0-9]/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Buka WhatsApp
                  </a>
                </Button>
              </div>
            </div>

            {lead.message ? (
              <Text size="small" className="whitespace-pre-line">
                {lead.message}
              </Text>
            ) : null}

            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                <Text size="xsmall" className="text-ui-fg-subtle">
                  Status
                </Text>
                <select
                  className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
                  value={lead.status}
                  disabled={busyId === lead.id}
                  onChange={(event) =>
                    patch(lead, { status: event.target.value })
                  }
                >
                  {STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                size="small"
                variant="transparent"
                disabled={busyId === lead.id}
                onClick={() => remove(lead)}
              >
                Hapus
              </Button>
            </div>

            <div className="flex flex-col gap-2">
              <Textarea
                rows={2}
                placeholder="Catatan internal (tidak terlihat pembeli)"
                value={notes[lead.id] ?? lead.notes ?? ""}
                onChange={(event) =>
                  setNotes({ ...notes, [lead.id]: event.target.value })
                }
              />
              <div>
                <Button
                  size="small"
                  variant="secondary"
                  isLoading={busyId === lead.id}
                  onClick={() =>
                    patch(lead, { notes: notes[lead.id] ?? lead.notes ?? "" })
                  }
                >
                  Simpan catatan
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Prospek B2B",
  icon: Phone,
  rank: 9,
})

export default ProspekB2bPage
