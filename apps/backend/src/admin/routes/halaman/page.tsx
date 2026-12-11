import { useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { DocumentText } from "../../components/icons"
import { Button, Input, Text, toast } from "@medusajs/ui"
import {
  EmptyNote,
  ErrorNote,
  Field,
  Loader,
  PageShell,
  useApiData,
} from "../../components/ui"
import { apiPost, errorMessage } from "../../lib/api"

type Page = {
  id: string
  slug: string
  title: string
  is_published: boolean
  rank: number
  updated_at: string
}

const SUGGESTED = [
  { slug: "tentang-kami", title: "Tentang Kami" },
  { slug: "faq", title: "FAQ" },
  { slug: "pengiriman", title: "Pengiriman" },
  { slug: "pengembalian", title: "Pengembalian" },
  { slug: "syarat-ketentuan", title: "Syarat & Ketentuan" },
  { slug: "privasi", title: "Kebijakan Privasi" },
  { slug: "reseller", title: "Menjadi Reseller" },
]

const HalamanPage = () => {
  const { data, loading, error, refresh } = useApiData<{ pages: Page[] }>(
    "/admin/pages"
  )
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState({ title: "", slug: "" })

  const pages = data?.pages || []
  const existing = new Set(pages.map((page) => page.slug))

  const create = async (title: string, slug: string) => {
    setBusy(true)
    try {
      const result = await apiPost<{ page: Page }>("/admin/pages", {
        title,
        slug,
        body_html: `<p>${title}</p>`,
      })
      toast.success("Halaman dibuat. Isi teksnya lalu terbitkan.")
      refresh()
      return result.page
    } catch (failure) {
      toast.error(errorMessage(failure))
      return null
    } finally {
      setBusy(false)
    }
  }

  if (loading && !pages.length) return <Loader />
  if (error) return <ErrorNote message={error} />

  return (
    <PageShell
      title="Halaman Info"
      description="Halaman teks toko: tentang kami, FAQ, pengiriman, syarat, privasi, reseller."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Judul halaman">
          <Input
            value={draft.title}
            placeholder="Tentang Kami"
            onChange={(event) =>
              setDraft({
                ...draft,
                title: event.target.value,
                slug:
                  draft.slug ||
                  event.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/(^-|-$)/g, ""),
              })
            }
          />
        </Field>
        <Field label="Slug (alamat halaman)">
          <Input
            value={draft.slug}
            placeholder="tentang-kami"
            onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
          />
        </Field>
      </div>
      <div>
        <Button
          size="small"
          isLoading={busy}
          onClick={() => create(draft.title, draft.slug)}
        >
          Buat halaman
        </Button>
      </div>

      <div className="divide-y divide-ui-border-base rounded-lg border border-ui-border-base">
        {pages.length === 0 ? (
          <div className="p-4">
            <EmptyNote>Belum ada halaman.</EmptyNote>
          </div>
        ) : null}
        {pages.map((page) => (
          <div
            key={page.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div>
              <Text size="small" weight="plus">
                {page.title}
              </Text>
              <Text size="xsmall" className="text-ui-fg-subtle">
                /page.html?slug={page.slug} ·{" "}
                {page.is_published ? "Terbit" : "Draf (tidak terlihat pembeli)"}
              </Text>
            </div>
            <Button size="small" variant="secondary" asChild>
              <a href={`/app/halaman/${page.id}`}>Edit</a>
            </Button>
          </div>
        ))}
      </div>

      <div>
        <Text size="small" weight="plus" className="mb-2">
          Tambah cepat halaman yang biasanya dibutuhkan
        </Text>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED.filter((suggestion) => !existing.has(suggestion.slug)).map(
            (suggestion) => (
              <Button
                key={suggestion.slug}
                size="small"
                variant="secondary"
                isLoading={busy}
                onClick={() => create(suggestion.title, suggestion.slug)}
              >
                + {suggestion.title}
              </Button>
            )
          )}
        </div>
      </div>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Halaman Info",
  icon: DocumentText,
  rank: 5,
})

export default HalamanPage
