import { useEffect, useState } from "react"
import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Star } from "../../components/icons"
import { Button, Input, Text, toast } from "@medusajs/ui"
import {
  EmptyNote,
  ErrorNote,
  Loader,
  PageShell,
  Section,
  useApiData,
} from "../../components/ui"
import { apiPost, errorMessage } from "../../lib/api"

type Product = {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  badge: string | null
  featured_rank: number | null
}

const BADGE_PRESETS = ["Terlaris", "Baru", "Promo", "Best Seller", "Hemat"]

const UnggulanPage = () => {
  const { data, loading, error, refresh } = useApiData<{ products: Product[] }>(
    "/admin/product-highlights"
  )
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState("")
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (data?.products) setProducts(data.products)
  }, [data])

  const save = async (product: Product, patch: Partial<Product>) => {
    setBusy(product.id)
    try {
      await apiPost("/admin/product-highlights", {
        product_id: product.id,
        badge: patch.badge !== undefined ? patch.badge : product.badge,
        featured_rank:
          patch.featured_rank !== undefined
            ? patch.featured_rank
            : product.featured_rank,
      })
      toast.success("Produk diperbarui.")
      refresh()
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  if (loading && !products.length) return <Loader />
  if (error) return <ErrorNote message={error} />

  const filtered = products.filter((product) =>
    product.title.toLowerCase().includes(search.toLowerCase())
  )
  const featured = products.filter((product) => product.featured_rank !== null)

  return (
    <PageShell
      title="Produk Unggulan & Badge"
      description="Atur produk yang muncul paling depan di beranda dan label di kartu produk."
    >
      <Section
        title="Sedang unggulan"
        description="Urutan 0 tampil paling depan di beranda."
      >
        {featured.length === 0 ? (
          <EmptyNote>
            Belum ada produk unggulan. Isi "Urutan unggulan" di daftar bawah.
          </EmptyNote>
        ) : (
          <div className="flex flex-wrap gap-2">
            {featured
              .sort((a, b) => Number(a.featured_rank) - Number(b.featured_rank))
              .map((product) => (
                <span
                  key={product.id}
                  className="flex items-center gap-2 rounded-full border border-ui-border-base px-3 py-1 text-sm"
                >
                  {product.featured_rank}. {product.title}
                  <button
                    type="button"
                    className="text-ui-fg-muted hover:text-ui-fg-base"
                    onClick={() => save(product, { featured_rank: null })}
                  >
                    ×
                  </button>
                </span>
              ))}
          </div>
        )}
      </Section>

      <Section title="Semua produk">
        <Input
          placeholder="Cari produk..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="divide-y divide-ui-border-base rounded-lg border border-ui-border-base">
          {filtered.map((product) => (
            <div
              key={product.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3"
            >
              {product.thumbnail ? (
                <img
                  src={product.thumbnail}
                  alt=""
                  className="h-12 w-12 rounded object-cover"
                />
              ) : (
                <div className="h-12 w-12 rounded bg-ui-bg-subtle" />
              )}
              <div className="min-w-[180px] flex-1">
                <Text size="small" weight="plus">
                  {product.title}
                </Text>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  /product.html?handle={product.handle}
                </Text>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  className="w-40"
                  placeholder="Badge (Terlaris)"
                  defaultValue={product.badge || ""}
                  onBlur={(event) => {
                    if (event.target.value !== (product.badge || "")) {
                      save(product, { badge: event.target.value })
                    }
                  }}
                />
                <select
                  className="h-8 rounded-md border border-ui-border-base bg-ui-bg-field px-2 text-sm"
                  value={product.badge || ""}
                  onChange={(event) => save(product, { badge: event.target.value })}
                >
                  <option value="">Tanpa badge</option>
                  {BADGE_PRESETS.map((badge) => (
                    <option key={badge} value={badge}>
                      {badge}
                    </option>
                  ))}
                </select>
                <Input
                  className="w-24"
                  type="number"
                  placeholder="Urutan"
                  defaultValue={
                    product.featured_rank === null
                      ? ""
                      : String(product.featured_rank)
                  }
                  onBlur={(event) => {
                    const value = event.target.value
                    const next = value === "" ? null : Number(value)
                    if (next !== product.featured_rank) {
                      save(product, { featured_rank: next })
                    }
                  }}
                />
                <Button
                  size="small"
                  variant="secondary"
                  isLoading={busy === product.id}
                  onClick={() =>
                    save(product, {
                      featured_rank:
                        product.featured_rank === null
                          ? featured.length
                          : null,
                    })
                  }
                >
                  {product.featured_rank === null ? "Jadikan unggulan" : "Lepas"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </PageShell>
  )
}

export const config = defineRouteConfig({
  label: "Produk Unggulan",
  icon: Star,
  rank: 8,
})

export default UnggulanPage
