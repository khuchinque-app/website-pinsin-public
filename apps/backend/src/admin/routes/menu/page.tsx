import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { BarsThree } from "../../components/icons"
import { Button, Input, Text, toast } from "@medusajs/ui"
import {
  EmptyNote,
  ErrorNote,
  Field,
  Loader,
  PageShell,
  Section,
  useApiData,
} from "../../components/ui"
import { apiDelete, apiPost, errorMessage } from "../../lib/api"

type MenuItem = {
  id: string
  label: string
  url: string
  location: string
  group_label: string | null
  rank: number
  is_active: boolean
  open_in_new_tab: boolean
}

const MenuPage = () => {
  const { data, loading, error, refresh } = useApiData<{ menu_items: MenuItem[] }>(
    "/admin/menu-items"
  )
  const [items, setItems] = useState<MenuItem[]>([])
  const [draft, setDraft] = useState({
    label: "",
    url: "",
    location: "header",
    group_label: "",
    rank: "0",
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data?.menu_items) setItems(data.menu_items)
  }, [data])

  const set = (index: number, patch: Partial<MenuItem>) =>
    setItems((current) =>
      current.map((item, position) =>
        position === index ? { ...item, ...patch } : item
      )
    )

  const create = async () => {
    if (!draft.label || !draft.url) {
      toast.error("Label dan URL wajib diisi.")
      return
    }
    setBusy(true)
    try {
      await apiPost("/admin/menu-items", {
        ...draft,
        rank: Number(draft.rank) || 0,
        group_label: draft.group_label || null,
      })
      setDraft({
        label: "",
        url: "",
        location: draft.location,
        group_label: draft.group_label,
        rank: "0",
      })
      toast.success("Menu ditambahkan.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const save = async (item: MenuItem) => {
    setBusy(true)
    try {
      await apiPost(`/admin/menu-items/${item.id}`, {
        label: item.label,
        url: item.url,
        location: item.location,
        group_label: item.group_label,
        rank: Number(item.rank) || 0,
        is_active: item.is_active,
        open_in_new_tab: item.open_in_new_tab,
      })
      toast.success("Menu disimpan.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (item: MenuItem) => {
    setBusy(true)
    try {
      await apiDelete(`/admin/menu-items/${item.id}`)
      toast.success("Menu dihapus.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !items.length) return <Loader />
  if (error) return <ErrorNote message={error} />

  const renderList = (location: string) => {
    const list = items.filter((item) => item.location === location)
    if (!list.length) {
      return (
        <EmptyNote>
          {location === "header"
            ? "Belum ada menu navigasi. Toko memakai menu bawaan."
            : "Belum ada tautan footer. Toko memakai footer bawaan."}
        </EmptyNote>
      )
    }
    return list.map((item) => {
      const index = items.indexOf(item)
      return (
        <div
          key={item.id}
          className="flex flex-col gap-3 rounded-lg border border-ui-border-base p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Label">
              <Input
                value={item.label}
                onChange={(event) => set(index, { label: event.target.value })}
              />
            </Field>
            <Field label="URL">
              <Input
                value={item.url}
                onChange={(event) => set(index, { url: event.target.value })}
              />
            </Field>
            <Field label="Urutan">
              <Input
                type="number"
                value={String(item.rank)}
                onChange={(event) =>
                  set(index, { rank: Number(event.target.value) || 0 })
                }
              />
            </Field>
            {location === "footer" ? (
              <Field label="Judul kolom footer">
                <Input
                  value={item.group_label || ""}
                  placeholder="Belanja / Bantuan / Pembayaran"
                  onChange={(event) =>
                    set(index, { group_label: event.target.value })
                  }
                />
              </Field>
            ) : null}
            <Field label="Tampil?">
              <select
                className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
                value={item.is_active ? "1" : "0"}
                onChange={(event) =>
                  set(index, { is_active: event.target.value === "1" })
                }
              >
                <option value="1">Tampilkan</option>
                <option value="0">Sembunyikan</option>
              </select>
            </Field>
            {location === "footer" ? (
              <Field label="Buka tab baru?">
                <select
                  className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
                  value={item.open_in_new_tab ? "1" : "0"}
                  onChange={(event) =>
                    set(index, { open_in_new_tab: event.target.value === "1" })
                  }
                >
                  <option value="0">Tidak</option>
                  <option value="1">Ya (WhatsApp, luar situs)</option>
                </select>
              </Field>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button size="small" isLoading={busy} onClick={() => save(item)}>
              Simpan
            </Button>
            <Button size="small" variant="danger" onClick={() => remove(item)}>
              Hapus
            </Button>
          </div>
        </div>
      )
    })
  }

  return (
    <PageShell
      title="Menu & Footer"
      description="Tautan di bawah logo (menu) dan di kaki halaman (footer)."
    >
      <Section title="Menu navigasi (header)">
        {renderList("header")}
      </Section>

      <Section title="Tautan footer">{renderList("footer")}</Section>

      <Section title="Tambah tautan baru">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Label">
            <Input
              value={draft.label}
              placeholder="Tentang Kami"
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            />
          </Field>
          <Field label="URL">
            <Input
              value={draft.url}
              placeholder="/page.html?slug=tentang-kami"
              onChange={(event) => setDraft({ ...draft, url: event.target.value })}
            />
          </Field>
          <Field label="Ditaruh di">
            <select
              className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
              value={draft.location}
              onChange={(event) => setDraft({ ...draft, location: event.target.value })}
            >
              <option value="header">Menu navigasi</option>
              <option value="footer">Footer</option>
            </select>
          </Field>
          <Field label="Judul kolom footer (opsional)">
            <Input
              value={draft.group_label}
              placeholder="Bantuan"
              onChange={(event) =>
                setDraft({ ...draft, group_label: event.target.value })
              }
            />
          </Field>
          <Field label="Urutan">
            <Input
              type="number"
              value={draft.rank}
              onChange={(event) => setDraft({ ...draft, rank: event.target.value })}
            />
          </Field>
        </div>
        <div>
          <Button size="small" isLoading={busy} onClick={create}>
            Tambah
          </Button>
          <Text size="xsmall" className="text-ui-fg-subtle mt-2">
            URL harus diawali "/" untuk halaman toko, atau "https://" untuk tautan
            luar seperti WhatsApp.
          </Text>
        </div>
      </Section>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Menu & Footer",
  icon: BarsThree,
  rank: 4,
})

export default MenuPage
