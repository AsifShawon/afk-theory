import assert from "node:assert/strict"
import type { CatalogueCustomDesign, CatalogueImage } from "@dtc/catalogue-core"
import { collectGarmentFacets, designProductLabels, filterCustomDesigns } from "../custom-gallery"

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log(`  ok - ${name}`)
}

const dummyImage: CatalogueImage = {
  id: "img-1",
  colorId: null,
  designId: null,
  role: "front",
  alt: "Sample custom garment",
  width: 1000,
  height: 1000,
  sources: [{ width: 640, src: "/media/sample-640.webp" }],
}

const designs: CatalogueCustomDesign[] = [
  {
    id: "1",
    title: "Cyclops Optic Blast",
    garmentType: "Drop-shoulder tee · Hoodie",
    garmentTypes: ["Drop-shoulder tee", "Hoodie"],
    isFeatured: true,
    tags: ["doomsday-special", "oversized"],
    image: dummyImage,
    detailImage: dummyImage,
    gallery: [
      { id: "g1", image: dummyImage, productLabel: "Drop-shoulder tee", tags: [] },
      { id: "g2", image: dummyImage, productLabel: "Hoodie", tags: [] },
    ],
    updatedAt: "2026-11-30T00:00:00Z",
  },
  {
    id: "2",
    title: "RS7 Heavy Hoodie",
    garmentType: "Hoodie",
    garmentTypes: ["Hoodie"],
    isFeatured: false,
    tags: ["jdm", "doomsday-special"],
    image: dummyImage,
    detailImage: null,
    gallery: [{ id: "g3", image: dummyImage, productLabel: "Hoodie", tags: [] }],
    updatedAt: "2026-11-30T00:00:00Z",
  },
]

test("filters multi-product custom designs by normalized @tag and each attached product", () => {
  assert.equal(filterCustomDesigns(designs, {}).length, 2)
  assert.equal(filterCustomDesigns(designs, { tag: "@Doomsday Special" }).length, 2)
  assert.deepEqual(
    filterCustomDesigns(designs, { tag: "oversized" }).map((d) => d.id),
    ["1"]
  )
  assert.deepEqual(
    filterCustomDesigns(designs, { garment: "drop-shoulder tee" }).map((d) => d.id),
    ["1"]
  )
  assert.deepEqual(
    filterCustomDesigns(designs, { garment: "hoodie" }).map((d) => d.id),
    ["1", "2"]
  )
})

test("collects garment facets across multi-product designs", () => {
  const facets = collectGarmentFacets(designs)
  assert.deepEqual(facets, [
    { key: "hoodie", label: "Hoodie", count: 2 },
    { key: "drop-shoulder tee", label: "Drop-shoulder tee", count: 1 },
  ])
  assert.deepEqual(designProductLabels(designs[0]), ["Drop-shoulder tee", "Hoodie"])
})

console.log(`custom-gallery: ${passed} tests passed`)
