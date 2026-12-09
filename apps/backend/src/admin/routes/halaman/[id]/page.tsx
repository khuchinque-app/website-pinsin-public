import { useEffect, useState } from "react"
import { Button, Text, toast, usePrompt } from "@medusajs/ui"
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
import { useParams } from "react-router-dom"

type Page = {
  id: string
  slug: string
  title: string
  body_html: string
  meta_title: string | null
  meta_description: string | null
  is_published: boolean
}

const PageEditor = () => {
  const { id } = useParams()
  const { data, loading, error, refresh } = useApiData<{ page: Page }>(
    `/admin/pages/${id}`
  )
  const prompt = usePrompt()
  const [page, setPage] = useState<Page | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data?.page) setPage(data.page)
  }, [data])

  if (loading && !page) return <Loader />
  if (error) return <ErrorNote message={error} />
  if (!page) return <ErrorNote message="Halaman tidak ditemukan." />

  const save = async (publish?: boolean) => {
    setBusy(true)
    try {
      await apiPost(`/admin/pages/${page.id}`, {
        title: page.title,
        body_html: page.body_html,
        meta_title: page.meta_title,
        meta_description: page.meta_description,
        is_published:
          publish === undefined ? page.is_published : publish,
      })
      toast.success(
        publish === false
          ? "Halaman disimpan sebagai draf."
          : "Halaman disimpan dan terbit di toko."
      )
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const confirmed = await prompt({
      title: "Hapus halaman?",
      description: "Halaman dan isinya dihapus permanen.",
      confirmText: "Hapus",
      cancelText: "Batal",
    })
    if (!confirmed) return
    try {
      await apiDelete(`/admin/pages/${page.id}`)
      window.location.href = "/app/halaman"
    } catch (failure) {
      toast.error(errorMessage(failure))
    }
  }

  const preview = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:system-ui,sans-serif;line-height:1.6;padding:16px;color:#241c17}
    h2,h3{color:#b3121b}
  </style></head><body><h1>${page.title}</h1>${page.body_html}</body></html>`

  return (
    <PageShell
      title={page.title || "Halaman"}
      description={`Alamat: /page.html?slug=${page.slug}`}
      actions={
        <>
          <Button
            size="small"
            variant="secondary"
            isLoading={busy}
            onClick={() => save(false)}
          >
            Simpan draf
          </Button>
          <Button size="small" isLoading={busy} onClick={() => save(true)}>
            Simpan & terbitkan
          </Button>
        </>
      }
    >
      <Section title="Isi halaman">
        <TextField
          label="Judul"
          value={page.title}
          onChange={(value) => setPage({ ...page, title: value })}
        />
        <ToggleField
          label="Terbitkan halaman"
          description="Draf tidak akan terlihat oleh pembeli."
          checked={page.is_published}
          onChange={(value) => setPage({ ...page, is_published: value })}
        />
        <TextArea
          label="Isi (HTML sederhana)"
          value={page.body_html}
          rows={14}
          onChange={(value) => setPage({ ...page, body_html: value })}
          hint="Boleh memakai <p>, <h2>, <ul>, <li>, <strong>, <a href>, <table>. Tag lain dibuang otomatis."
        />
      </Section>

      <Section title="Pratinjau" description="Tampilan aman (tanpa JavaScript).">
        <iframe
          title="Pratinjau halaman"
          sandbox=""
          className="h-80 w-full rounded border border-ui-border-base bg-white"
          srcDoc={preview}
        />
      </Section>

      <Section title="Untuk Google (SEO)">
        <TextField
          label="Judul di Google"
          value={page.meta_title || ""}
          placeholder={page.title}
          onChange={(value) => setPage({ ...page, meta_title: value })}
        />
        <TextArea
          label="Deskripsi singkat"
          value={page.meta_description || ""}
          rows={3}
          onChange={(value) => setPage({ ...page, meta_description: value })}
        />
      </Section>

      <div className="flex items-center justify-between">
        <Text size="xsmall" className="text-ui-fg-subtle">
          Setiap perubahan tersimpan di Riwayat Perubahan dan bisa dikembalikan.
        </Text>
        <Button size="small" variant="danger" onClick={remove}>
          Hapus halaman
        </Button>
      </div>
    </PageShell>
  )
}

export default PageEditor
