import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Megaphone } from "../../components/icons"
import { Button, Input, Text, toast } from "@medusajs/ui"
import {
  EmptyNote,
  ErrorNote,
  Field,
  Loader,
  PageShell,
  Section,
  TextArea,
  useApiData,
} from "../../components/ui"
import { MediaPicker } from "../../components/media-picker"
import { apiDelete, apiPost, errorMessage } from "../../lib/api"

type Slide = {
  id: string
  title: string
  subtitle: string | null
  eyebrow: string | null
  badge: string | null
  image_url: string | null
  cta_label: string | null
  cta_url: string | null
  rank: number
  is_active: boolean
}

type Announcement = { id: string; text: string; icon: string | null; rank: number; is_active: boolean }

type Settings = {
  promo_title: string | null
  promo_text: string | null
  promo_cta_label: string | null
  promo_cta_url: string | null
  promo_image_url: string | null
  footer_note: string | null
}

const BannerPage = () => {
  const { data, loading, error, refresh } = useApiData<{
    hero_slides: Slide[]
    announcements: Announcement[]
    settings: Settings
  }>("/admin/storefront-content")
  const [slides, setSlides] = useState<Slide[]>([])
  const [promo, setPromo] = useState<Settings | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data) {
      setSlides(data.hero_slides || [])
      setPromo(data.settings || null)
    }
  }, [data])

  const saveSlide = async (slide: Slide) => {
    setBusy(true)
    try {
      await apiPost(`/admin/storefront-content/slides/${slide.id}`, {
        title: slide.title,
        subtitle: slide.subtitle,
        eyebrow: slide.eyebrow,
        badge: slide.badge,
        image_url: slide.image_url,
        cta_label: slide.cta_label,
        cta_url: slide.cta_url,
        rank: Number(slide.rank) || 0,
        is_active: slide.is_active,
      })
      toast.success("Banner disimpan.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const addSlide = async () => {
    setBusy(true)
    try {
      await apiPost("/admin/storefront-content/slides", {
        title: "Banner Baru",
        subtitle: "",
        is_active: false,
        rank: slides.length,
      })
      toast.success("Banner baru dibuat. Isi teks lalu simpan.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const deleteSlide = async (slide: Slide) => {
    setBusy(true)
    try {
      await apiDelete(`/admin/storefront-content/slides/${slide.id}`)
      toast.success("Banner dihapus.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const savePromo = async () => {
    if (!promo) return
    setBusy(true)
    try {
      await apiPost("/admin/storefront-content", promo)
      toast.success("Promo disimpan dan langsung tampil di toko.")
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !promo) return <Loader />
  if (error) return <ErrorNote message={error} />

  const setSlide = (index: number, patch: Partial<Slide>) => {
    setSlides((current) =>
      current.map((slide, position) =>
        position === index ? { ...slide, ...patch } : slide
      )
    )
  }

  return (
    <PageShell
      title="Banner Beranda"
      description="Slide besar di halaman depan dan kotak promo merah di bawahnya."
      actions={
        <Button size="small" variant="secondary" isLoading={busy} onClick={addSlide}>
          Tambah banner
        </Button>
      }
    >
      <Section title="Slide banner" description="Urutan 0 tampil paling depan.">
        {slides.length === 0 ? <EmptyNote>Belum ada banner.</EmptyNote> : null}
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className="flex flex-col gap-3 rounded-lg border border-ui-border-base p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Teks kecil di atas judul">
                <Input
                  value={slide.eyebrow || ""}
                  onChange={(event) => setSlide(index, { eyebrow: event.target.value })}
                />
              </Field>
              <Field label="Judul besar">
                <Input
                  value={slide.title || ""}
                  onChange={(event) => setSlide(index, { title: event.target.value })}
                />
              </Field>
              <Field label="Sub judul">
                <Input
                  value={slide.subtitle || ""}
                  onChange={(event) => setSlide(index, { subtitle: event.target.value })}
                />
              </Field>
              <Field label="Label pita (mis. Sejak 1985)">
                <Input
                  value={slide.badge || ""}
                  onChange={(event) => setSlide(index, { badge: event.target.value })}
                />
              </Field>
              <Field label="Teks tombol">
                <Input
                  value={slide.cta_label || ""}
                  onChange={(event) => setSlide(index, { cta_label: event.target.value })}
                />
              </Field>
              <Field label="URL tombol">
                <Input
                  value={slide.cta_url || ""}
                  onChange={(event) => setSlide(index, { cta_url: event.target.value })}
                />
              </Field>
              <Field label="Urutan">
                <Input
                  type="number"
                  value={String(slide.rank ?? 0)}
                  onChange={(event) =>
                    setSlide(index, { rank: Number(event.target.value) || 0 })
                  }
                />
              </Field>
              <Field label="Aktif?">
                <select
                  className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
                  value={slide.is_active ? "1" : "0"}
                  onChange={(event) =>
                    setSlide(index, { is_active: event.target.value === "1" })
                  }
                >
                  <option value="1">Tampilkan</option>
                  <option value="0">Sembunyikan</option>
                </select>
              </Field>
            </div>
            <MediaPicker
              label="Gambar banner"
              value={slide.image_url || ""}
              onChange={(value) => setSlide(index, { image_url: value })}
            />
            <div className="flex gap-2">
              <Button size="small" isLoading={busy} onClick={() => saveSlide(slide)}>
                Simpan banner
              </Button>
              <Button
                size="small"
                variant="danger"
                onClick={() => deleteSlide(slide)}
              >
                Hapus
              </Button>
            </div>
          </div>
        ))}
      </Section>

      {promo ? (
        <Section
          title="Kotak promo"
          description="Kotak merah di bawah banner, tampil di semua halaman depan."
          actions={
            <Button size="small" isLoading={busy} onClick={savePromo}>
              Simpan promo
            </Button>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Judul promo">
              <Input
                value={promo.promo_title || ""}
                onChange={(event) =>
                  setPromo({ ...promo, promo_title: event.target.value })
                }
              />
            </Field>
            <Field label="Teks promo">
              <Input
                value={promo.promo_text || ""}
                onChange={(event) =>
                  setPromo({ ...promo, promo_text: event.target.value })
                }
              />
            </Field>
            <Field label="Teks tombol">
              <Input
                value={promo.promo_cta_label || ""}
                onChange={(event) =>
                  setPromo({ ...promo, promo_cta_label: event.target.value })
                }
              />
            </Field>
            <Field label="URL tombol">
              <Input
                value={promo.promo_cta_url || ""}
                onChange={(event) =>
                  setPromo({ ...promo, promo_cta_url: event.target.value })
                }
              />
            </Field>
          </div>
          <MediaPicker
            label="Gambar promo (opsional)"
            value={promo.promo_image_url || ""}
            onChange={(value) => setPromo({ ...promo, promo_image_url: value })}
          />
          <TextArea
            label="Catatan footer"
            value={promo.footer_note || ""}
            onChange={(value) => setPromo({ ...promo, footer_note: value })}
            rows={2}
            hint="Satu kalimat di bagian bawah situs."
          />
        </Section>
      ) : null}
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Banner Beranda",
  icon: Megaphone,
  rank: 3,
})

export default BannerPage
