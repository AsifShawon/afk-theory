import type { CatalogueCustomDesign } from "./types"

export const MAX_CUSTOM_DESIGN_TAGS = 8
export const MAX_CUSTOM_TAG_LENGTH = 32

/** Quick garment / blank presets for multi-product custom designs. */
export const CUSTOM_PRODUCT_OPTIONS = ["Drop-shoulder tee", "Hoodie", "Boxy tee"] as const

/** Ready-to-click drop and community tags shown in the admin custom design editor. */
export const SUGGESTED_CUSTOM_TAGS = [
  "doomsday-special",
  "1-of-1",
  "jdm",
  "motorsport",
  "heavyweight-dtf",
  "street-edition",
  "oversized",
  "front-and-back",
] as const

/** Normalizes user input such as "@Doomsday Special" into "doomsday-special". */
export function normalizeCustomTag(raw: string): string {
  return raw
    .trim()
    .replace(/^[@#]+/, "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_CUSTOM_TAG_LENGTH)
    .replace(/-+$/, "")
}

/** Deduplicates and caps a list (or comma-separated string) of custom design tags. */
export function normalizeCustomTags(input: unknown): string[] {
  const parts = Array.isArray(input)
    ? input.filter((v): v is string => typeof v === "string")
    : typeof input === "string"
      ? input.split(/[\n,]+/)
      : []

  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of parts) {
    const clean = normalizeCustomTag(raw)
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    result.push(clean)
    if (result.length >= MAX_CUSTOM_DESIGN_TAGS) break
  }
  return result
}

/** Formats a stored tag slug as an editorial handle chip: "doomsday-special" -> "@doomsday-special". */
export function formatCustomTag(tag: string): string {
  const clean = normalizeCustomTag(tag)
  return clean ? `@${clean}` : ""
}

export interface CustomDesignTagSummary {
  tag: string
  label: string
  count: number
}

/** Aggregates published @tags across custom pieces, ordered by usage count then tag name. */
export function collectCustomDesignTags(designs: Pick<CatalogueCustomDesign, "tags">[]): CustomDesignTagSummary[] {
  const counts = new Map<string, number>()
  for (const design of designs) {
    for (const raw of design.tags ?? []) {
      const tag = normalizeCustomTag(raw)
      if (!tag) continue
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, label: `@${tag}`, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

const NON_PRODUCT_VIEW_LABELS = new Set(["raw print", "studio", "back view", "detail", "close-up"])

/** Splits "Drop-shoulder tee | Hoodie" or "Drop-shoulder tee, Hoodie" into unique product labels. */
export function splitGarmentLabels(raw: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(/[|,/+]+/)) {
    const clean = part.trim()
    const key = clean.toLowerCase()
    if (!clean || seen.has(key)) continue
    seen.add(key)
    result.push(clean)
  }
  return result
}

/** Collects distinct product silhouettes from the design garment_type and each gallery photo's product_label. */
export function collectDesignProductLabels(
  garmentType: string,
  gallery: { productLabel: string }[]
): string[] {
  const seen = new Set<string>()
  const labels: string[] = []
  const add = (label: string) => {
    const clean = label.trim()
    const key = clean.toLowerCase()
    if (!clean || NON_PRODUCT_VIEW_LABELS.has(key) || seen.has(key)) return
    seen.add(key)
    labels.push(clean)
  }
  for (const part of splitGarmentLabels(garmentType)) add(part)
  for (const item of gallery) {
    for (const part of splitGarmentLabels(item.productLabel)) add(part)
  }
  return labels
}
