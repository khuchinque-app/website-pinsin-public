import { useState } from "react"
import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { Button, Input, Text, toast } from "@medusajs/ui"
import { apiFetch, errorMessage } from "../lib/api"

type VariantMeta = {
  moq: string
  units_per_pack: string
  pack_weight_grams: string
}

const numeric = (value: unknown) => (value == null ? "" : String(value))

/**
 * Wholesale fields on the product detail page. Everything is stored in
 * Medusa-native `metadata`, so prices, inventory and price lists are untouched.
 */
const ProductB2bFields = ({ data }: DetailWidgetProps<AdminProduct>) => {
  const product = data
  const metadata = (product.metadata || {}) as Record<string, unknown>
  const [fields, setFields] = useState({
    shelf_life: String(metadata.shelf_life || ""),
    halal_reference: String(metadata.halal_reference || ""),
    pirt_reference: String(metadata.pirt_reference || ""),
    shipping_notes: String(metadata.shipping_notes || ""),
    packaging_note: String(metadata.packaging_note || ""),
    custom_order: Boolean(metadata.custom_order),
  })
  const [variants, setVariants] = useState<Record<string, VariantMeta>>(() => {
    const map: Record<string, VariantMeta> = {}
    for (const variant of product.variants || []) {
      const meta = (variant.metadata || {}) as Record<string, unknown>
      map[variant.id] = {
        moq: numeric(meta.moq),
        units_per_pack: numeric(meta.units_per_pack),
        pack_weight_grams: numeric(meta.pack_weight_grams),
      }
    }
    return map
  })
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      await apiFetch(`/admin/products/${product.id}/b2b-fields`, {
        method: "POST",
        body: JSON.stringify({
          metadata: fields,
          variants: Object.entries(variants).map(([id, meta]) => ({
            id,
            moq: meta.moq,
            units_per_pack: meta.units_per_pack,
            pack_weight_grams: meta.pack_weight_grams,
          })),
        }),
      })
      toast.success("Data grosir disimpan. Halaman publik diperbarui otomatis.")
    } catch (failure) {
      toast.error(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const setVariant = (id: string, patch: Partial<VariantMeta>) =>
    setVariants({ ...variants, [id]: { ...variants[id], ...patch } })

  return (
    <div className="rounded-lg border border-ui-border-base bg-ui-bg-base p-4">
      <Text size="small" weight="plus">
        Data grosir & kemasan
      </Text>
      <Text size="xsmall" className="mb-3 text-ui-fg-subtle">
        Dipakai di halaman katalog grosir. Kosongkan bila belum pasti; bagian
        itu tidak ditampilkan.
      </Text>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <Text size="xsmall">Masa simpan</Text>
          <Input
            value={fields.shelf_life}
            placeholder="Contoh: 3 bulan dalam toples tertutup"
            onChange={(event) =>
              setFields({ ...fields, shelf_life: event.target.value })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          <Text size="xsmall">Referensi Halal (isi bila ada)</Text>
          <Input
            value={fields.halal_reference}
            placeholder="Nomor / keterangan sertifikat"
            onChange={(event) =>
              setFields({ ...fields, halal_reference: event.target.value })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          <Text size="xsmall">Referensi P-IRT (isi bila ada)</Text>
          <Input
            value={fields.pirt_reference}
            onChange={(event) =>
              setFields({ ...fields, pirt_reference: event.target.value })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          <Text size="xsmall">Catatan pengiriman</Text>
          <Input
            value={fields.shipping_notes}
            placeholder="Contoh: dikirim dengan kardus pelindung"
            onChange={(event) =>
              setFields({ ...fields, shipping_notes: event.target.value })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          <Text size="xsmall">Keterangan kemasan</Text>
          <Input
            value={fields.packaging_note}
            placeholder="Contoh: toples plastik 500 g"
            onChange={(event) =>
              setFields({ ...fields, packaging_note: event.target.value })
            }
          />
        </label>
        <label className="flex items-center gap-2 pt-4">
          <input
            type="checkbox"
            checked={fields.custom_order}
            onChange={(event) =>
              setFields({ ...fields, custom_order: event.target.checked })
            }
          />
          <Text size="small">Dapat dipesan custom</Text>
        </label>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <Text size="small" weight="plus">
          Per varian (kemasan)
        </Text>
        {(product.variants || []).map((variant) => (
          <div
            key={variant.id}
            className="grid items-end gap-2 rounded-md border border-ui-border-base p-3 sm:grid-cols-4"
          >
            <Text size="xsmall" weight="plus">
              {variant.title}
            </Text>
            <label className="flex flex-col gap-1">
              <Text size="xsmall">MOQ (unit)</Text>
              <Input
                value={variants[variant.id]?.moq || ""}
                inputMode="numeric"
                onChange={(event) =>
                  setVariant(variant.id, { moq: event.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <Text size="xsmall">Isi per kemasan</Text>
              <Input
                value={variants[variant.id]?.units_per_pack || ""}
                inputMode="numeric"
                onChange={(event) =>
                  setVariant(variant.id, { units_per_pack: event.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <Text size="xsmall">Berat (gram)</Text>
              <Input
                value={variants[variant.id]?.pack_weight_grams || ""}
                inputMode="numeric"
                onChange={(event) =>
                  setVariant(variant.id, { pack_weight_grams: event.target.value })
                }
              />
            </label>
          </div>
        ))}
      </div>

      <div className="mt-3">
        <Button size="small" isLoading={busy} onClick={save}>
          Simpan data grosir
        </Button>
      </div>
    </div>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details",
  id: "pinsin-product-b2b-fields",
})

export default ProductB2bFields
