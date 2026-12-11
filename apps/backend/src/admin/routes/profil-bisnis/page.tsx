import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Storefront } from "../../components/icons"
import { Button, Input, Text, toast } from "@medusajs/ui"
import {
  ErrorNote,
  Field,
  InfoNote,
  Loader,
  PageShell,
  Section,
  TextArea,
  TextField,
  ToggleField,
  useApiData,
} from "../../components/ui"
import { apiFetch, errorMessage } from "../../lib/api"

type Profile = {
  legal_name: string | null
  brand_name: string | null
  alternate_names: string[] | null
  founding_year: number | null
  short_description: string | null
  street_address: string | null
  district: string | null
  city: string | null
  province: string | null
  postal_code: string | null
  country_code: string
  phone: string | null
  whatsapp: string | null
  email: string | null
  opening_hours: string | null
  google_business_url: string | null
  social_urls: string[] | null
  gsc_verification: string | null
  og_image_url: string | null
  logo_url: string | null
  halal_no: string | null
  halal_issuer: string | null
  halal_expiry: string | null
  pirt_no: string | null
  bpom_no: string | null
  contact_person_name: string | null
  contact_person_role: string | null
  contact_person_photo_url: string | null
  price_list_url: string | null
  price_list_version: string | null
  claim_tangan_pertama: boolean
  claim_manufaktur: boolean
  claim_maklon: boolean
  claim_pengiriman_nasional: boolean
  claim_stok_musiman: boolean
  feature_maklon_page: boolean
  feature_kapasitas_page: boolean
  indexing_enabled: boolean
}

type Draft = Omit<Profile, "alternate_names" | "social_urls" | "founding_year"> & {
  alternate_names: string
  social_urls: string
  founding_year: string
}

const toDraft = (profile: Profile): Draft => ({
  ...profile,
  alternate_names: (profile.alternate_names || []).join(", "),
  social_urls: (profile.social_urls || []).join("\n"),
  founding_year: profile.founding_year ? String(profile.founding_year) : "",
})

const ProfilBisnisPage = () => {
  const { data, loading, error, refresh } = useApiData<{ profile: Profile }>(
    "/admin/business-profile"
  )
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data?.profile) setDraft(toDraft(data.profile))
  }, [data])

  if (loading && !draft) return <Loader />
  if (error) return <ErrorNote message={error} />
  if (!draft) return <ErrorNote message="Profil bisnis tidak ditemukan." />

  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })

  const save = async () => {
    setBusy(true)
    try {
      await apiFetch("/admin/business-profile", {
        method: "PUT",
        body: JSON.stringify({
          ...draft,
          founding_year: draft.founding_year || null,
          alternate_names: draft.alternate_names
            .split(",")
            .map((name) => name.trim())
            .filter(Boolean),
          social_urls: draft.social_urls
            .split("\n")
            .map((url) => url.trim())
            .filter(Boolean),
        }),
      })
      toast.success(
        "Profil disimpan. Halaman publik diperbarui otomatis dalam sekitar satu menit."
      )
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell
      title="Profil Bisnis & Legalitas"
      description="Sumber data resmi untuk halaman publik, SEO dan klaim produk. Kosongkan field yang belum pasti: bagian itu tidak akan ditampilkan."
      actions={
        <Button size="small" isLoading={busy} onClick={save}>
          Simpan profil
        </Button>
      }
    >
      <InfoNote>
        Data di sini dipakai untuk JSON-LD, halaman Tentang Pinsin dan klaim di
        seluruh situs. Jangan mengisi angka atau sertifikat yang belum Anda
        pegang. Alamat, telepon dan jam harus sama persis dengan Google Business
        Profile.
      </InfoNote>

      <Section title="Identitas">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Nama badan usaha / legal"
            value={draft.legal_name || ""}
            onChange={(value) => set({ legal_name: value })}
          />
          <TextField
            label="Nama merek"
            value={draft.brand_name || ""}
            onChange={(value) => set({ brand_name: value })}
          />
          <TextField
            label="Nama alternatif (pisahkan dengan koma)"
            value={draft.alternate_names}
            hint="Contoh: Pinsin Snack, Toko Snack Pinsin"
            onChange={(value) => set({ alternate_names: value })}
          />
          <TextField
            label="Tahun berdiri"
            value={draft.founding_year}
            placeholder="1985"
            hint="Hanya isi bila sudah terkonfirmasi. Angka ini tampil sebagai 'Sejak <tahun>' di situs."
            onChange={(value) => set({ founding_year: value.replace(/[^0-9]/g, "") })}
          />
        </div>
        <TextArea
          label="Deskripsi singkat"
          value={draft.short_description || ""}
          rows={3}
          hint="Kalimat faktual tentang toko, dipakai di halaman Tentang dan meta description bila kosong."
          onChange={(value) => set({ short_description: value })}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="URL logo"
            value={draft.logo_url || ""}
            onChange={(value) => set({ logo_url: value })}
          />
          <TextField
            label="URL gambar OG default"
            value={draft.og_image_url || ""}
            onChange={(value) => set({ og_image_url: value })}
          />
        </div>
      </Section>

      <Section
        title="Alamat & kontak"
        description="Harus sama dengan Google Business Profile. Halaman Tentang dan WholesaleStore hanya dibuat bila alamat lengkap terisi."
      >
        <TextField
          label="Alamat jalan"
          value={draft.street_address || ""}
          onChange={(value) => set({ street_address: value })}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Kecamatan"
            value={draft.district || ""}
            onChange={(value) => set({ district: value })}
          />
          <TextField
            label="Kota / kabupaten"
            value={draft.city || ""}
            onChange={(value) => set({ city: value })}
          />
          <TextField
            label="Provinsi"
            value={draft.province || ""}
            onChange={(value) => set({ province: value })}
          />
          <TextField
            label="Kode pos"
            value={draft.postal_code || ""}
            onChange={(value) => set({ postal_code: value })}
          />
          <TextField
            label="Telepon"
            value={draft.phone || ""}
            onChange={(value) => set({ phone: value })}
          />
          <TextField
            label="WhatsApp"
            value={draft.whatsapp || ""}
            hint="Format 628… tanpa spasi."
            onChange={(value) => set({ whatsapp: value })}
          />
          <TextField
            label="Email"
            value={draft.email || ""}
            onChange={(value) => set({ email: value })}
          />
          <TextField
            label="Jam buka"
            value={draft.opening_hours || ""}
            hint="Contoh: Senin–Sabtu 08.00–17.00"
            onChange={(value) => set({ opening_hours: value })}
          />
        </div>
        <TextField
          label="URL Google Business Profile"
          value={draft.google_business_url || ""}
          onChange={(value) => set({ google_business_url: value })}
        />
        <TextArea
          label="Media sosial (satu URL per baris)"
          value={draft.social_urls}
          rows={3}
          onChange={(value) => set({ social_urls: value })}
        />
      </Section>

      <Section
        title="Legalitas"
        description="Hanya isi nomor yang benar-benar Anda miliki. Sertifikat yang belum ada tidak ditampilkan di mana pun."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label="Nomor sertifikat Halal"
            value={draft.halal_no || ""}
            onChange={(value) => set({ halal_no: value })}
          />
          <TextField
            label="Penerbit Halal"
            value={draft.halal_issuer || ""}
            onChange={(value) => set({ halal_issuer: value })}
          />
          <TextField
            label="Berlaku sampai"
            value={draft.halal_expiry || ""}
            onChange={(value) => set({ halal_expiry: value })}
          />
          <TextField
            label="Nomor P-IRT"
            value={draft.pirt_no || ""}
            onChange={(value) => set({ pirt_no: value })}
          />
          <TextField
            label="Nomor BPOM / MD"
            value={draft.bpom_no || ""}
            onChange={(value) => set({ bpom_no: value })}
          />
        </div>
      </Section>

      <Section
        title="Penulis artikel"
        description="Artikel Pusat Edukasi memakai nama penulis ini. Tidak boleh nama fiktif."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Nama penulis"
            value={draft.contact_person_name || ""}
            onChange={(value) => set({ contact_person_name: value })}
          />
          <TextField
            label="Jabatan"
            value={draft.contact_person_role || ""}
            onChange={(value) => set({ contact_person_role: value })}
          />
          <TextField
            label="URL foto penulis"
            value={draft.contact_person_photo_url || ""}
            onChange={(value) => set({ contact_person_photo_url: value })}
          />
        </div>
      </Section>

      <Section
        title="Daftar harga grosir"
        description="Unggah PDF/Excel lewat Media, lalu tempel URL berkasnya di sini. Berkas hanya bisa diunduh lewat tautan pribadi dari formulir prospek."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="URL berkas daftar harga"
            value={draft.price_list_url || ""}
            onChange={(value) => set({ price_list_url: value })}
          />
          <TextField
            label="Versi / tanggal daftar harga"
            value={draft.price_list_version || ""}
            hint="Contoh: Desember 2026"
            onChange={(value) => set({ price_list_version: value })}
          />
        </div>
      </Section>

      <Section
        title="Klaim publik"
        description="Semua klaim mati secara bawaan. Nyalakan hanya jika benar dan dapat dibuktikan."
      >
        <ToggleField
          label="Tangan pertama"
          description="Tampilkan klaim 'tangan pertama'. Aktifkan hanya jika benar."
          checked={draft.claim_tangan_pertama}
          onChange={(value) => set({ claim_tangan_pertama: value })}
        />
        <ToggleField
          label="Manufaktur / pabrik"
          description="Tampilkan klaim produsen. Tidak aktif = situs hanya menyebut distributor."
          checked={draft.claim_manufaktur}
          onChange={(value) => set({ claim_manufaktur: value })}
        />
        <ToggleField
          label="Menerima maklon / private label"
          description="Wajib aktif sebelum halaman Maklon dibuat."
          checked={draft.claim_maklon}
          onChange={(value) => set({ claim_maklon: value })}
        />
        <ToggleField
          label="Pengiriman nasional"
          description="Klaim pengiriman ke seluruh Indonesia."
          checked={draft.claim_pengiriman_nasional}
          onChange={(value) => set({ claim_pengiriman_nasional: value })}
        />
        <ToggleField
          label="Stok musiman / Lebaran"
          description="Klaim ketersediaan stok musiman."
          checked={draft.claim_stok_musiman}
          onChange={(value) => set({ claim_stok_musiman: value })}
        />
      </Section>

      <Section
        title="Halaman bersyarat"
        description="Halaman ini hanya dibuat bila saklarnya aktif dan datanya terisi."
      >
        <ToggleField
          label="Halaman Maklon / Private Label"
          checked={draft.feature_maklon_page}
          onChange={(value) => set({ feature_maklon_page: value })}
        />
        <ToggleField
          label="Halaman Kapasitas & Legalitas Produksi"
          checked={draft.feature_kapasitas_page}
          onChange={(value) => set({ feature_kapasitas_page: value })}
        />
      </Section>

      <Section
        title="Mode Indeks Google"
        description="Saat mati, semua halaman membawa noindex dan sitemap tidak diumumkan. Nyalakan hanya setelah produk asli dan alamat terisi."
      >
        <ToggleField
          label="Izinkan Google mengindeks situs"
          checked={draft.indexing_enabled}
          onChange={(value) => set({ indexing_enabled: value })}
        />
        <Field label="Token verifikasi Google Search Console">
          <Input
            value={draft.gsc_verification || ""}
            placeholder="Isi konten meta google-site-verification"
            onChange={(event) => set({ gsc_verification: event.target.value })}
          />
          <Text size="xsmall" className="text-ui-fg-subtle">
            Token ini ditulis sebagai meta tag di halaman Beranda.
          </Text>
        </Field>
      </Section>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Profil Bisnis & Legalitas",
  icon: Storefront,
  rank: 8,
})

export default ProfilBisnisPage
