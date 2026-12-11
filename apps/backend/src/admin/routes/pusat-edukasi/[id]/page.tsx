import { useEffect, useState } from "react"
import { Button, Text, toast, usePrompt } from "@medusajs/ui"
import { useParams } from "react-router-dom"
import {
  ErrorNote,
  Field,
  Loader,
  PageShell,
  Section,
  TextArea,
  TextField,
  ToggleField,
  useApiData,
} from "../../../components/ui"
import { apiDelete, apiPost, errorMessage } from "../../../lib/api"

type Article = {
  id: string
  slug: string
  title: string
  body_html: string
  excerpt: string | null
  meta_title: string | null
  meta_description: string | null
  og_image_url: string | null
  canonical_url: string | null
  author_name: string | null
  author_role: string | null
  author_photo_url: string | null
  related_handles: string[] | null
  is_published: boolean
  published_at: string | null
}

const ArticleEditor = () => {
  const { id } = useParams()
  const { data, loading, error, refresh } = useApiData<{ page: Article }>(
    `/admin/pages/${id}`
  )
  const prompt = usePrompt()
  const [article, setArticle] = useState<Article | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data?.page) setArticle(data.page)
  }, [data])

  if (loading && !article) return <Loader />
  if (error) return <ErrorNote message={error} />
  if (!article) return <ErrorNote message="Artikel tidak ditemukan." />

  const set = (patch: Partial<Article>) => setArticle({ ...article, ...patch })

  const save = async (publish?: boolean) => {
    setBusy(true)
    try {
      await apiPost(`/admin/pages/${article.id}`, {
        title: article.title,
        body_html: article.body_html,
        excerpt: article.excerpt,
        meta_title: article.meta_title,
        meta_description: article.meta_description,
        og_image_url: article.og_image_url,
        canonical_url: article.canonical_url,
        author_name: article.author_name,
        author_role: article.author_role,
        author_photo_url: article.author_photo_url,
        related_handles: (article.related_handles || [])
          .join(",")
          .split(",")
          .map((handle) => handle.trim())
          .filter(Boolean),
        page_type: "artikel",
        ...(publish === undefined ? {} : { is_published: publish }),
      })
      toast.success(publish ? "Artikel diterbitkan." : "Artikel disimpan.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const confirmed = await prompt({
      title: "Hapus artikel?",
      description: "Artikel dan isinya akan dihapus permanen.",
      confirmText: "Hapus",
      cancelText: "Batal",
    })
    if (!confirmed) return
    try {
      await apiDelete(`/admin/pages/${article.id}`)
      toast.success("Artikel dihapus.")
      window.location.href = "/app/pusat-edukasi"
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const titleLength = (article.meta_title || article.title).length
  const descriptionLength = (article.meta_description || "").length

  return (
    <PageShell
      title={article.title || "Artikel"}
      description={`/pusat-edukasi/${article.slug}/`}
      actions={
        <div className="flex gap-2">
          <Button size="small" variant="secondary" isLoading={busy} onClick={() => save()}>
            Simpan
          </Button>
          <Button size="small" isLoading={busy} onClick={() => save(!article.is_published)}>
            {article.is_published ? "Jadikan draf" : "Terbitkan"}
          </Button>
        </div>
      }
    >
      <Section title="Isi artikel">
        <TextField
          label="Judul"
          value={article.title}
          onChange={(value) => set({ title: value })}
        />
        <TextArea
          label="Ringkasan (tampil di atas artikel dan di daftar)"
          value={article.excerpt || ""}
          rows={3}
          onChange={(value) => set({ excerpt: value })}
        />
        <TextArea
          label="Isi artikel (HTML aman: p, h2, h3, ul, ol, a, strong, em)"
          value={article.body_html}
          rows={18}
          onChange={(value) => set({ body_html: value })}
        />
      </Section>

      <Section title="SEO">
        <TextField
          label="Meta title"
          value={article.meta_title || ""}
          hint={`${titleLength} karakter (idealnya 40–60).`}
          onChange={(value) => set({ meta_title: value })}
        />
        <TextField
          label="Meta description"
          value={article.meta_description || ""}
          hint={`${descriptionLength} karakter (idealnya 120–160).`}
          onChange={(value) => set({ meta_description: value })}
        />
        <Field label="Pratinjau hasil Google">
          <div className="rounded-lg border border-ui-border-base p-3">
            <Text size="small" className="text-ui-fg-interactive">
              pinsin.io › pusat-edukasi › {article.slug}
            </Text>
            <Text size="base" className="text-[#1a0dab]">
              {article.meta_title || article.title}
            </Text>
            <Text size="xsmall" className="text-ui-fg-subtle">
              {article.meta_description || article.excerpt || "Belum ada deskripsi."}
            </Text>
          </div>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="URL gambar OG"
            value={article.og_image_url || ""}
            onChange={(value) => set({ og_image_url: value })}
          />
          <TextField
            label="Canonical (opsional)"
            value={article.canonical_url || ""}
            onChange={(value) => set({ canonical_url: value })}
          />
        </div>
      </Section>

      <Section
        title="Penulis & tautan internal"
        description="Penulis harus orang nyata. Kosongkan bila belum ada; artikel tidak akan memakai nama fiktif."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Nama penulis"
            value={article.author_name || ""}
            onChange={(value) => set({ author_name: value })}
          />
          <TextField
            label="Jabatan penulis"
            value={article.author_role || ""}
            onChange={(value) => set({ author_role: value })}
          />
          <TextField
            label="URL foto penulis"
            value={article.author_photo_url || ""}
            onChange={(value) => set({ author_photo_url: value })}
          />
        </div>
        <TextField
          label="Handle produk terkait (pisahkan dengan koma)"
          value={(article.related_handles || []).join(", ")}
          hint="Contoh: contoh-nastar-premium, contoh-kastengel-keju"
          onChange={(value) => set({ related_handles: value.split(",") })}
        />
        <ToggleField
          label="Terbitkan artikel"
          description="Draf tidak muncul di situs dan tidak masuk sitemap."
          checked={article.is_published}
          onChange={(value) => save(value)}
        />
        <div>
          <Button size="small" variant="transparent" onClick={remove}>
            Hapus artikel
          </Button>
        </div>
      </Section>
    </PageShell>
  )
}

export default ArticleEditor
