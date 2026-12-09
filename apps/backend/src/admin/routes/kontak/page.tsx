import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { LockClosedSolid, Phone } from "../../components/icons"
import { Button, Input, Text, toast } from "@medusajs/ui"
import {
  ErrorNote,
  Field,
  InfoNote,
  Loader,
  PageShell,
  Section,
  TextArea,
  useApiData,
} from "../../components/ui"
import { MediaPicker } from "../../components/media-picker"
import { apiPost, errorMessage } from "../../lib/api"

type Payment = {
  id: string
  bank_name: string | null
  bank_account_number: string | null
  bank_account_holder: string | null
  qris_image_url: string | null
  whatsapp_number: string | null
  unique_code_enabled: boolean
  payment_deadline_hours: number
  instructions_id: string | null
  instructions_en: string | null
}

const KontakPage = () => {
  const { data, loading, error, refresh } = useApiData<{
    payment_instructions: Payment
    alert_channels: { telegram: boolean; webhook: boolean }
  }>("/admin/payment-instructions")
  const [payment, setPayment] = useState<Payment | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data?.payment_instructions) setPayment(data.payment_instructions)
  }, [data])

  if (loading && !payment) return <Loader />
  if (error) {
    const forbidden = error.toLowerCase().includes("superadmin")
    return (
      <ErrorNote
        message={
          forbidden
            ? "Hanya superadmin yang boleh membuka halaman ini. Hubungi superadmin bila nomor WhatsApp atau rekening perlu diubah."
            : error
        }
      />
    )
  }
  if (!payment) return <ErrorNote message="Data pembayaran belum tersedia." />

  const save = async () => {
    setBusy(true)
    try {
      await apiPost("/admin/payment-instructions", {
        bank_name: payment.bank_name,
        bank_account_number: payment.bank_account_number,
        bank_account_holder: payment.bank_account_holder,
        qris_image_url: payment.qris_image_url,
        whatsapp_number: payment.whatsapp_number,
        unique_code_enabled: payment.unique_code_enabled,
        payment_deadline_hours: Number(payment.payment_deadline_hours) || 24,
        instructions_id: payment.instructions_id,
        instructions_en: payment.instructions_en,
      })
      toast.success("Info pembayaran disimpan dan dicatat di riwayat.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const telegramConfigured = Boolean(data?.alert_channels?.telegram)
  const webhookConfigured = Boolean(data?.alert_channels?.webhook)

  return (
    <PageShell
      title="Kontak & Info Pembayaran"
      description="Hanya superadmin. Setiap perubahan dicatat dan bisa dikembalikan."
      actions={
        <Button size="small" isLoading={busy} onClick={save}>
          Simpan perubahan
        </Button>
      }
    >
      <InfoNote>
        <span className="flex items-start gap-2">
          <LockClosedSolid className="mt-0.5 shrink-0" />
          <span>
            Nomor WhatsApp dan rekening dipakai pembeli untuk membayar. Periksa
            dua kali sebelum menyimpan. Admin biasa tidak dapat mengubah halaman
            ini.
          </span>
        </span>
      </InfoNote>

      {!telegramConfigured && !webhookConfigured ? (
        <InfoNote>
          Peringatan otomatis (Telegram) belum aktif. Setiap perubahan tetap
          tercatat di menu Riwayat Perubahan. Untuk mengaktifkan notifikasi
          Telegram, isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di berkas .env
          backend.
        </InfoNote>
      ) : (
        <InfoNote>
          Peringatan otomatis aktif: setiap perubahan rekening atau WhatsApp
          dikirim ke {telegramConfigured ? "Telegram" : "webhook"} dan dicatat
          di riwayat.
        </InfoNote>
      )}

      <Section title="WhatsApp toko">
        <Field
          label="Nomor WhatsApp"
          hint="Format internasional tanpa tanda plus. Contoh: 6282115158383"
        >
          <Input
            value={payment.whatsapp_number || ""}
            onChange={(event) =>
              setPayment({ ...payment, whatsapp_number: event.target.value })
            }
          />
        </Field>
        <Field label="Batas waktu pembayaran (jam)">
          <Input
            type="number"
            value={String(payment.payment_deadline_hours)}
            onChange={(event) =>
              setPayment({
                ...payment,
                payment_deadline_hours: Number(event.target.value) || 24,
              })
            }
          />
        </Field>
      </Section>

      <Section title="Rekening bank">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama bank">
            <Input
              value={payment.bank_name || ""}
              placeholder="BCA / BRI / Mandiri"
              onChange={(event) =>
                setPayment({ ...payment, bank_name: event.target.value })
              }
            />
          </Field>
          <Field label="Nomor rekening">
            <Input
              value={payment.bank_account_number || ""}
              onChange={(event) =>
                setPayment({ ...payment, bank_account_number: event.target.value })
              }
            />
          </Field>
          <Field label="Nama pemilik rekening">
            <Input
              value={payment.bank_account_holder || ""}
              onChange={(event) =>
                setPayment({ ...payment, bank_account_holder: event.target.value })
              }
            />
          </Field>
          <Field label="Kode unik 3 angka">
            <select
              className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
              value={payment.unique_code_enabled ? "1" : "0"}
              onChange={(event) =>
                setPayment({
                  ...payment,
                  unique_code_enabled: event.target.value === "1",
                })
              }
            >
              <option value="1">Aktif (disarankan)</option>
              <option value="0">Nonaktif</option>
            </select>
          </Field>
        </div>
      </Section>

      <Section title="QRIS">
        <MediaPicker
          label="Gambar QRIS"
          value={payment.qris_image_url || ""}
          onChange={(value) => setPayment({ ...payment, qris_image_url: value })}
          hint="Foto/screenshot QRIS toko. Pembeli memindainya untuk membayar."
        />
      </Section>

      <Section title="Petunjuk pembayaran">
        <TextArea
          label="Petunjuk (Bahasa Indonesia)"
          value={payment.instructions_id || ""}
          rows={4}
          onChange={(value) =>
            setPayment({ ...payment, instructions_id: value })
          }
        />
        <TextArea
          label="Petunjuk (English) — opsional"
          value={payment.instructions_en || ""}
          rows={3}
          onChange={(value) =>
            setPayment({ ...payment, instructions_en: value })
          }
        />
      </Section>

      <Text size="xsmall" className="text-ui-fg-subtle">
        Catatan internal: hanya superadmin yang dapat membuka dan menyimpan
        halaman ini. Admin biasa akan menerima pesan "Akses ditolak".
      </Text>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Kontak & Pembayaran",
  icon: Phone,
  rank: 6,
})

export default KontakPage
