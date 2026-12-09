import { useEffect, useState } from "react"
import { Button, FocusModal, Input, Text, toast } from "@medusajs/ui"
import { apiGet, apiPost, errorMessage, uploadImage } from "../lib/api"

export type MediaAsset = {
  id: string
  url: string
  filename: string | null
  alt_text: string | null
  size_bytes: number | null
}

/**
 * Image field with a picker over the media library and a direct upload.
 * Upload goes to /admin/uploads (persistent storage) and is then registered in
 * the media library, so the same photo can be reused on other screens.
 */
export const MediaPicker = ({
  label,
  value,
  onChange,
  hint,
}: {
  label: string
  value: string
  onChange: (url: string) => void
  hint?: string
}) => {
  const [open, setOpen] = useState(false)
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [busy, setBusy] = useState(false)

  const load = () => {
    apiGet<{ media: MediaAsset[] }>("/admin/media").then(
      (result) => setAssets(result.media || []),
      (error) => toast.error(errorMessage(error))
    )
  }

  useEffect(() => {
    if (open) load()
  }, [open])

  const onUpload = async (file: File) => {
    setBusy(true)
    try {
      const uploaded = await uploadImage(file)
      await apiPost("/admin/media", {
        url: uploaded.url,
        file_key: uploaded.key || null,
        filename: file.name,
        mime_type: file.type,
        size_bytes: file.size,
        alt_text: file.name.replace(/\.[a-z0-9]+$/i, ""),
      })
      onChange(uploaded.url)
      load()
      toast.success("Gambar diunggah.")
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" weight="plus">
        {label}
      </Text>
      <div className="flex gap-2">
        <Input
          value={value}
          placeholder="/static/foto.jpg atau https://..."
          onChange={(event) => onChange(event.target.value)}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => setOpen(true)}
        >
          Pilih
        </Button>
      </div>
      {hint ? (
        <Text size="xsmall" className="text-ui-fg-subtle">
          {hint}
        </Text>
      ) : null}
      {value ? (
        <img
          src={value}
          alt=""
          className="h-24 w-auto rounded border border-ui-border-base object-contain"
        />
      ) : null}

      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModal.Content>
          <FocusModal.Header>
            <Text size="small" weight="plus">
              Pilih Gambar
            </Text>
          </FocusModal.Header>
          <FocusModal.Body className="flex flex-col gap-4 p-6">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) onUpload(file)
                  event.target.value = ""
                }}
              />
              <span className="text-ui-fg-subtle">
                {busy ? "Mengunggah..." : "Unggah gambar baru (maks 8 MB)"}
              </span>
            </label>

            {assets.length === 0 ? (
              <Text size="small" className="text-ui-fg-subtle">
                Belum ada gambar di perpustakaan.
              </Text>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    className="flex flex-col gap-1 rounded-lg border border-ui-border-base p-2 text-left hover:border-ui-border-interactive"
                    onClick={() => {
                      onChange(asset.url)
                      setOpen(false)
                    }}
                  >
                    <img
                      src={asset.url}
                      alt={asset.alt_text || asset.filename || ""}
                      className="h-24 w-full rounded object-cover"
                    />
                    <Text size="xsmall" className="truncate">
                      {asset.alt_text || asset.filename || asset.url}
                    </Text>
                  </button>
                ))}
              </div>
            )}
          </FocusModal.Body>
        </FocusModal.Content>
      </FocusModal>
    </div>
  )
}
