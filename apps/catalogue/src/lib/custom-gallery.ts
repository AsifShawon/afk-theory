import {
  CUSTOM_HOODIE_CONFIG,
  CUSTOM_TEE_CONFIG,
  normalizeCustomTag,
  splitGarmentLabels,
  type CatalogueCustomDesign,
  type CatalogueCustomDesignMedia,
} from "@dtc/catalogue-core"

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

export interface GarmentFacet {
  key: string
  label: string
  count: number
}

export interface CustomCalculatorTarget {
  href: string
  shortLabel: string
  baseBdt: number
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

/** Maps one product/blank label to its DTF calculator config. */
export function customCalculatorForGarment(garmentType: string): CustomCalculatorTarget {
  const lower = garmentType.toLowerCase()
  if (lower.includes("hoodie") || lower.includes("fleece")) {
    return {
      href: CUSTOM_HOODIE_CONFIG.route,
      shortLabel: "Customize Hoodie",
      baseBdt: CUSTOM_HOODIE_CONFIG.customBasePriceBdt,
    }
  }
  return {
    href: CUSTOM_TEE_CONFIG.route,
    shortLabel: "Customize Tee",
    baseBdt: CUSTOM_TEE_CONFIG.customBasePriceBdt,
  }
}

/**
 * Resolves all distinct DTF calculators applicable to a multi-product custom design,
 * placing whichever matches the currently viewed photo first.
 */
export function customCalculatorsForDesign(
  design: Pick<CatalogueCustomDesign, "garmentType" | "garmentTypes">,
  activePhotoLabel?: string
): CustomCalculatorTarget[] {
  const labels = [...designProductLabels(design)]
  if (activePhotoLabel?.trim()) {
    const activeLower = activePhotoLabel.trim().toLowerCase()
    const isHoodie = activeLower.includes("hoodie") || activeLower.includes("fleece")
    const isTee = activeLower.includes("tee")
    if (isHoodie || isTee) {
      labels.sort((a, b) => {
        const aMatch = (isHoodie && a.toLowerCase().includes("hoodie")) || (isTee && a.toLowerCase().includes("tee"))
        const bMatch = (isHoodie && b.toLowerCase().includes("hoodie")) || (isTee && b.toLowerCase().includes("tee"))
        return aMatch === bMatch ? 0 : aMatch ? -1 : 1
      })
    }
  }
  const byHref = new Map<string, CustomCalculatorTarget>()
  for (const label of labels.length ? labels : [design.garmentType]) {
    const calc = customCalculatorForGarment(label)
    if (!byHref.has(calc.href)) byHref.set(calc.href, calc)
  }
  return [...byHref.values()]
}
