import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Storefront } from "../../components/icons"
import { Button, Text, toast } from "@medusajs/ui"
import {
  ErrorNote,
  Loader,
  PageShell,
  Section,
  TextArea,
  ToggleField,
  useApiData,
} from "../../components/ui"
import { apiPost, errorMessage } from "../../lib/api"

type StoreStatus = { is_closed: boolean; closed_message: string | null }

const TokoPage = () => {
  const { data, loading, error, refresh } = useApiData<{
    store_status: StoreStatus
  }>("/admin/store-status")
  const [status, setStatus] = useState<StoreStatus>({
    is_closed: false,
    closed_message: "",
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data?.store_status) {
      setStatus({
        is_closed: data.store_status.is_closed,
        closed_message: data.store_status.closed_message || "",
      })
    }
  }, [data])

  const save = async () => {
    setBusy(true)
    try {
      await apiPost("/admin/store-status", {
        is_closed: status.is_closed,
        closed_message: status.closed_message,
      })
      toast.success(
        status.is_closed
          ? "Toko ditutup. Pembeli masih bisa melihat produk, tetapi tidak bisa checkout."
          : "Toko dibuka. Pembeli sudah bisa checkout lagi."
      )
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Loader />
  if (error) return <ErrorNote message={error} />

  return (
    <PageShell
      title="Toko Buka / Tutup"
      description="Tutup toko saat libur atau kehabisan stok. Katalog tetap terlihat."
      actions={
        <Button size="small" isLoading={busy} onClick={save}>
          Simpan
        </Button>
      }
    >
      <Section title="Status toko">
        <div
          className={
            status.is_closed
              ? "rounded-lg border border-ui-tag-red-border bg-ui-tag-red-bg px-4 py-3"
              : "rounded-lg border border-ui-tag-green-border bg-ui-tag-green-bg px-4 py-3"
          }
        >
          <Text size="small" weight="plus">
            {status.is_closed ? "TOKO SEDANG DITUTUP" : "TOKO BUKA"}
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {status.is_closed
              ? "Pembeli tidak dapat menyelesaikan pesanan."
              : "Pembeli dapat memesan seperti biasa."}
          </Text>
        </div>
        <ToggleField
          label="Tutup toko"
          description="Checkout dinonaktifkan. Keranjang dan produk tetap bisa dilihat."
          checked={status.is_closed}
          onChange={(value) => setStatus({ ...status, is_closed: value })}
        />
        <TextArea
          label="Pesan yang tampil saat toko tutup"
          value={status.closed_message || ""}
          rows={3}
          placeholder="Mohon maaf, toko sedang tutup sampai 5 Januari. Pesanan akan diproses setelah toko buka kembali."
          onChange={(value) => setStatus({ ...status, closed_message: value })}
        />
      </Section>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Toko Buka/Tutup",
  icon: Storefront,
  rank: 7,
})

export default TokoPage
