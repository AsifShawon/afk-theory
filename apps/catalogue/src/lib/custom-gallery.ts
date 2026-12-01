import {
  normalizeCustomTag,
  splitGarmentLabels,
  type CatalogueCustomDesign,
  type CatalogueCustomDesignMedia,
} from "@dtc/catalogue-core"

export interface GarmentFacet {
  key: string
  label: string
  count: number
}

/** Normalizes a design's multi-photo media array (falling back cleanly to legacy image + detailImage). */
export function resolveDesignMedia(design: CatalogueCustomDesign): CatalogueCustomDesignMedia[] {
  if (design.gallery && design.gallery.length > 0) return design.gallery
  return [
    {
      id: `${design.id}-primary`,
      image: design.image,
      productLabel: design.garmentType || "Studio",
      tags: [],
    },
    ...(design.detailImage
      ? [{ id: `${design.id}-detail`, image: design.detailImage, productLabel: "Raw print", tags: [] }]
      : []),
  ]
}

/** Resolves all distinct product blank labels attached to a custom design. */
export function designProductLabels(design: Pick<CatalogueCustomDesign, "garmentType" | "garmentTypes">): string[] {
  if (design.garmentTypes && design.garmentTypes.length > 0) return design.garmentTypes
  return splitGarmentLabels(design.garmentType)
}

/** Collects normalized garment types across designs (counting multi-product designs under each product). */
export function collectGarmentFacets(designs: Pick<CatalogueCustomDesign, "garmentType" | "garmentTypes">[]): GarmentFacet[] {
  const counts = new Map<string, { label: string; count: number }>()
  for (const d of designs) {
    const seenOnItem = new Set<string>()
    for (const rawLabel of designProductLabels(d)) {
      const label = rawLabel.trim()
      if (!label) continue
      const key = label.toLowerCase()
      if (seenOnItem.has(key)) continue
      seenOnItem.add(key)
      const existing = counts.get(key)
      counts.set(key, existing ? { label: existing.label, count: existing.count + 1 } : { label, count: 1 })
    }
  }
  return [...counts.entries()]
    .map(([key, value]) => ({ key, ...value }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

/** Filters published custom pieces by optional @tag slug and/or garment product label. */
export function filterCustomDesigns(
  designs: CatalogueCustomDesign[],
  options: { tag?: string | null; garment?: string | null }
): CatalogueCustomDesign[] {
  const targetTag = options.tag ? normalizeCustomTag(options.tag) : ""
  const targetGarment = options.garment ? options.garment.trim().toLowerCase() : ""

  return designs.filter((item) => {
    if (targetTag && !(item.tags ?? []).includes(targetTag)) return false
    if (targetGarment) {
      const labels = designProductLabels(item).map((l) => l.toLowerCase())
      if (!labels.includes(targetGarment)) return false
    }
    return true
  })
}
