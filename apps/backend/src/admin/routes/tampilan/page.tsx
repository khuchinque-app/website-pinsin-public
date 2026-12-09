import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { PaintBrush } from "../../components/icons"
import { Button, Heading, Select, Text, toast } from "@medusajs/ui"
import {
  ColorField,
  EmptyNote,
  ErrorNote,
  Field,
  Loader,
  PageShell,
  Section,
  useApiData,
} from "../../components/ui"
import { MediaPicker } from "../../components/media-picker"
import { apiPost, errorMessage } from "../../lib/api"

type Theme = {
  id: string
  logo_url: string | null
  favicon_url: string | null
  primary_color: string
  secondary_color: string
  accent_color: string
  bg_color: string
  text_color: string
  font_key: string
  button_style: string
}

const FONTS = [
  { value: "system", label: "Sistem (aman, cepat)" },
  { value: "serif", label: "Serif klasik" },
  { value: "playfair", label: "Playfair Display" },
  { value: "poppins", label: "Poppins" },
  { value: "nunito", label: "Nunito" },
]

const STORE_URL =
  typeof window !== "undefined"
    ? window.location.protocol + "//" + window.location.hostname + ":8080"
    : ""

const TampilanPage = () => {
  const { data, loading, error, refresh } = useApiData<{ theme: Theme }>(
    "/admin/theme"
  )
  const [theme, setTheme] = useState<Theme | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (data?.theme) setTheme(data.theme)
  }, [data])

  if (loading && !theme) return <Loader />
  if (error) return <ErrorNote message={error} />
  if (!theme) return <EmptyNote>Tema belum tersedia.</EmptyNote>

  const set = <K extends keyof Theme>(key: K, value: Theme[K]) =>
    setTheme({ ...theme, [key]: value })

  const save = async () => {
    setSaving(true)
    try {
      await apiPost("/admin/theme", {
        logo_url: theme.logo_url || "",
        favicon_url: theme.favicon_url || "",
        primary_color: theme.primary_color,
        secondary_color: theme.secondary_color,
        accent_color: theme.accent_color,
        bg_color: theme.bg_color,
        text_color: theme.text_color,
        font_key: theme.font_key,
        button_style: theme.button_style,
      })
      toast.success("Tampilan disimpan dan langsung aktif di toko.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageShell
      title="Tampilan & Tema"
      description="Logo, warna, huruf dan bentuk tombol. Perubahan langsung tampil di toko."
      actions={
        <Button size="small" isLoading={saving} onClick={save}>
          Simpan & Terbitkan
        </Button>
      }
    >
      <Section title="Identitas toko">
        <MediaPicker
          label="Logo"
          value={theme.logo_url || ""}
          onChange={(value) => set("logo_url", value)}
          hint="Gunakan gambar PNG/JPG dengan latar terang. Disarankan lebar 600 piksel."
        />
        <MediaPicker
          label="Favicon (ikon tab browser)"
          value={theme.favicon_url || ""}
          onChange={(value) => set("favicon_url", value)}
          hint="Gambar kecil persegi, disarankan 64x64 piksel."
        />
      </Section>

      <Section title="Warna">
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField
            label="Warna utama (merah)"
            value={theme.primary_color}
            onChange={(value) => set("primary_color", value)}
          />
          <ColorField
            label="Warna kedua (emas)"
            value={theme.secondary_color}
            onChange={(value) => set("secondary_color", value)}
          />
          <ColorField
            label="Warna aksen (hijau)"
            value={theme.accent_color}
            onChange={(value) => set("accent_color", value)}
          />
          <ColorField
            label="Warna latar"
            value={theme.bg_color}
            onChange={(value) => set("bg_color", value)}
          />
          <ColorField
            label="Warna teks"
            value={theme.text_color}
            onChange={(value) => set("text_color", value)}
          />
        </div>
      </Section>

      <Section title="Huruf & tombol">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis huruf">
            <Select
              value={theme.font_key}
              onValueChange={(value) => set("font_key", value)}
            >
              <Select.Trigger>
                <Select.Value placeholder="Pilih huruf" />
              </Select.Trigger>
              <Select.Content>
                {FONTS.map((font) => (
                  <Select.Item key={font.value} value={font.value}>
                    {font.label}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </Field>
          <Field label="Bentuk tombol">
            <Select
              value={theme.button_style}
              onValueChange={(value) => set("button_style", value)}
            >
              <Select.Trigger>
                <Select.Value placeholder="Pilih bentuk" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="rounded">Membulat (default)</Select.Item>
                <Select.Item value="pill">Kapsul</Select.Item>
                <Select.Item value="square">Kotak</Select.Item>
              </Select.Content>
            </Select>
          </Field>
        </div>
      </Section>

      <Section
        title="Pratinjau"
        description="Perkiraan tampilan di toko. Simpan untuk melihat di situs asli."
        actions={
          STORE_URL ? (
            <Button
              size="small"
              variant="secondary"
              onClick={() => window.open(STORE_URL, "_blank")}
            >
              Buka toko
            </Button>
          ) : null
        }
      >
        <div
          className="rounded-xl border border-ui-border-base p-6"
          style={{
            background: theme.bg_color,
            color: theme.text_color,
            fontFamily:
              theme.font_key === "serif"
                ? "Georgia, serif"
                : theme.font_key === "playfair"
                  ? '"Playfair Display", Georgia, serif'
                  : theme.font_key === "poppins"
                    ? "Poppins, sans-serif"
                    : theme.font_key === "nunito"
                      ? "Nunito, sans-serif"
                      : "system-ui, sans-serif",
          }}
        >
          <Heading
            level="h2"
            style={{ color: theme.primary_color }}
            className="mb-2"
          >
            Contoh Judul Toko
          </Heading>
          <Text size="small" className="mb-4">
            Beginilah warna teks dan huruf akan terlihat pada pengunjung.
          </Text>
          <div className="flex flex-wrap gap-2">
            <span
              className="inline-block px-4 py-2 text-sm font-semibold text-white"
              style={{
                background: theme.primary_color,
                borderRadius:
                  theme.button_style === "pill"
                    ? 999
                    : theme.button_style === "square"
                      ? 2
                      : 8,
              }}
            >
              Beli Sekarang
            </span>
            <span
              className="inline-block px-4 py-2 text-sm font-semibold text-white"
              style={{
                background: theme.secondary_color,
                borderRadius:
                  theme.button_style === "pill"
                    ? 999
                    : theme.button_style === "square"
                      ? 2
                      : 8,
              }}
            >
              Lihat Promo
            </span>
          </div>
        </div>
      </Section>

    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Tampilan & Tema",
  icon: PaintBrush,
  rank: 1,
})

export default TampilanPage
