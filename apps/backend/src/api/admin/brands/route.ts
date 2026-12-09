import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { BRAND_MODULE } from "../../../modules/brand"
import type BrandService from "../../../modules/brand/service"

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")

/** GET/POST /admin/brands */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: BrandService = req.scope.resolve(BRAND_MODULE)
  const brands = await service.listBrands({}, { order: { rank: "ASC" } })
  res.json({ brands, count: brands.length })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  if (!body.name) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Nama brand wajib diisi.")
  }

  const name = String(body.name)
  const slug = body.slug ? slugify(String(body.slug)) : slugify(name)

  const service: BrandService = req.scope.resolve(BRAND_MODULE)
  const [duplicate] = await service.listBrands({ slug })
  if (duplicate) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Brand dengan slug "${slug}" sudah ada.`
    )
  }

  const brand = await service.createBrands({
    name,
    slug,
    logo_url: body.logo_url ? String(body.logo_url) : null,
    description: body.description ? String(body.description) : null,
    rank: Number(body.rank ?? 0),
    is_active: body.is_active !== false,
    metadata: (body.metadata as Record<string, unknown>) ?? null,
  })

  res.status(201).json({ brand })
}
