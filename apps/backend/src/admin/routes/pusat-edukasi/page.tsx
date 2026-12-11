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

type Article = {
  id: string
  slug: string
  title: string
  excerpt: string | null
  is_published: boolean
  published_at: string | null
  updated_at: string
}

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")

const PusatEdukasiPage = () => {
  const { data, loading, error, refresh } = useApiData<{ pages: Article[] }>(
    "/admin/pages?type=artikel"
  )
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState({ title: "", slug: "" })

  const articles = data?.pages || []

  const create = async () => {
    if (!draft.title.trim() || !draft.slug.trim()) {
      toast.error("Judul dan slug wajib diisi.")
      return
    }
    setBusy(true)
    try {
      await apiPost("/admin/pages", {
        title: draft.title,
        slug: draft.slug,
        page_type: "artikel",
        body_html: "<p></p>",
        is_published: false,
      })
      toast.success("Artikel dibuat sebagai draf.")
      setDraft({ title: "", slug: "" })
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !data) return <Loader />
  if (error) return <ErrorNote message={error} />

  return (
    <PageShell
      title="Pusat Edukasi"
      description="Artikel edukasi untuk calon reseller dan pembeli. Draf tidak pernah tampil di situs sampai diterbitkan."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Judul artikel">
          <Input
            value={draft.title}
            placeholder="Cara memilih distributor kue kering"
            onChange={(event) =>
              setDraft({
                title: event.target.value,
                slug: draft.slug || slugify(event.target.value),
              })
            }
          />
        </Field>
        <Field label="Slug (alamat artikel)">
          <Input
            value={draft.slug}
            placeholder="cara-memilih-distributor-kue-kering"
            onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
          />
        </Field>
      </div>
      <div>
        <Button size="small" isLoading={busy} onClick={create}>
          Buat artikel
        </Button>
      </div>

      <div className="divide-y divide-ui-border-base rounded-lg border border-ui-border-base">
        {articles.length === 0 ? (
          <div className="p-4">
            <EmptyNote>Belum ada artikel.</EmptyNote>
          </div>
        ) : null}
        {articles.map((article) => (
          <div
            key={article.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div>
              <Text size="small" weight="plus">
                {article.title}
              </Text>
              <Text size="xsmall" className="text-ui-fg-subtle">
                /pusat-edukasi/{article.slug}/ ·{" "}
                {article.is_published ? "Terbit" : "Draf"}
                {article.published_at
                  ? ` · ${new Date(article.published_at).toLocaleDateString("id-ID")}`
                  : ""}
              </Text>
            </div>
            <Button size="small" variant="secondary" asChild>
              <a href={`/app/pusat-edukasi/${article.id}`}>Edit</a>
            </Button>
          </div>
        ))}
      </div>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Pusat Edukasi",
  icon: DocumentText,
  rank: 5,
})

export default PusatEdukasiPage
