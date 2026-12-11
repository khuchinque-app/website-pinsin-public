import { useRef, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Photo } from "../../components/icons"
import { Button, Input, Text, toast, usePrompt } from "@medusajs/ui"
import {
  EmptyNote,
  ErrorNote,
  Loader,
  PageShell,
  Section,
  useApiData,
} from "../../components/ui"
import type { MediaAsset } from "../../components/media-picker"
import { apiDelete, apiPost, errorMessage, uploadImage } from "../../lib/api"

const formatSize = (bytes: number | null) => {
  const value = Number(bytes || 0)
  if (!value) return "-"
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

const MediaPage = () => {
  const { data, loading, error, refresh } = useApiData<{ media: MediaAsset[] }>(
    "/admin/media"
  )
  const prompt = usePrompt()
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [alt, setAlt] = useState("")
  // The assistant opens this screen as /app/media?kategori=Kue%20Kering so the
  // owner lands on the right category instead of an empty library.
  const [category, setCategory] = useState(
    () => new URLSearchParams(window.location.search).get("kategori") || ""
  )
  const [pending, setPending] = useState<{ url: string; key?: string; file: File } | null>(
    null
  )

  const assets = data?.media || []

  const upload = async (file: File, altText: string, categoryName: string) => {
    setBusy(true)
    try {
      const uploaded = await uploadImage(file)
      await apiPost("/admin/media", {
        url: uploaded.url,
        file_key: uploaded.key || null,
        filename: file.name,
        mime_type: file.type,
        size_bytes: file.size,
        alt_text: altText || file.name.replace(/\.[a-z0-9]+$/i, ""),
        category: categoryName || null,
      })
      toast.success("Foto diunggah.")
      setPending(null)
      setAlt("")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const saveAlt = async (asset: MediaAsset, value: string) => {
    try {
      await apiPost(`/admin/media/${asset.id}`, { alt_text: value })
      toast.success("Keterangan gambar disimpan.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const remove = async (asset: MediaAsset) => {
    const confirmed = await prompt({
      title: "Hapus foto?",
      description:
        "Foto dihapus dari perpustakaan dan dari penyimpanan. Gambar yang sudah dipakai di halaman lain akan hilang.",
      confirmText: "Hapus",
      cancelText: "Batal",
    })
    if (!confirmed) return
    try {
      await apiDelete(`/admin/media/${asset.id}`)
      toast.success("Foto dihapus.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  return (
    <PageShell
      title="Foto & Media"
      description="Semua foto toko. Unggah sekali, pakai di tema, banner, halaman dan produk."
      actions={
        <Button size="small" isLoading={busy} onClick={() => fileInput.current?.click()}>
          Unggah foto
        </Button>
      }
    >
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (!file) return
          if (file.size > 8 * 1024 * 1024) {
            toast.error("Ukuran gambar maksimal 8 MB.")
            return
          }
          setPending({ url: URL.createObjectURL(file), file })
        }}
      />

      {category ? (
        <div className="rounded-lg border border-ui-border-base bg-ui-bg-subtle px-4 py-3">
          <Text size="small" weight="plus">
            Kategori terpilih: {category}
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Foto yang diunggah di sini disimpan untuk kategori ini.
          </Text>
        </div>
      ) : null}

      {pending ? (
        <Section title="Foto baru" description={pending.file.name}>
          <div className="flex flex-wrap items-end gap-3">
            <img
              src={pending.url}
              alt=""
              className="h-32 w-32 rounded border border-ui-border-base object-cover"
            />
            <div className="flex-1">
              <Text size="small" weight="plus" className="mb-1">
                Keterangan gambar (alt text)
              </Text>
              <Input
                value={alt}
                placeholder="Contoh: Nastar premium dalam toples"
                onChange={(event) => setAlt(event.target.value)}
              />
              <Text size="xsmall" className="text-ui-fg-subtle mt-1">
                Penting untuk Google dan pembaca layar.
              </Text>
              <Text size="small" weight="plus" className="mb-1 mt-3">
                Kategori
              </Text>
              <Input
                value={category}
                placeholder="Contoh: Kue Kering"
                onChange={(event) => setCategory(event.target.value)}
              />
            </div>
            <Button
              size="small"
              isLoading={busy}
              onClick={() => upload(pending.file, alt, category)}
            >
              Simpan
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => {
                setPending(null)
                setAlt("")
              }}
            >
              Batal
            </Button>
          </div>
        </Section>
      ) : null}

      {loading && !assets.length ? <Loader /> : null}
      <ErrorNote message={error} />

      {!loading && !assets.length ? (
        <EmptyNote>
          Belum ada foto. Klik "Unggah foto" untuk menambahkan gambar pertama.
        </EmptyNote>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col gap-2 rounded-lg border border-ui-border-base p-3"
            >
              <a href={asset.url} target="_blank" rel="noreferrer">
                <img
                  src={asset.url}
                  alt={asset.alt_text || ""}
                  className="h-40 w-full rounded object-cover"
                />
              </a>
              <Text size="xsmall" className="truncate text-ui-fg-subtle">
                {asset.filename || asset.url} · {formatSize(asset.size_bytes)}
              </Text>
              <Input
                defaultValue={asset.alt_text || ""}
                placeholder="Keterangan gambar"
                onBlur={(event) => {
                  if (event.target.value !== (asset.alt_text || "")) {
                    saveAlt(asset, event.target.value)
                  }
                }}
              />
              <div className="flex gap-2">
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => navigator.clipboard.writeText(asset.url)}
                >
                  Salin URL
                </Button>
                <Button size="small" variant="danger" onClick={() => remove(asset)}>
                  Hapus
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Foto & Media",
  icon: Photo,
  rank: 2,
})

export default MediaPage
