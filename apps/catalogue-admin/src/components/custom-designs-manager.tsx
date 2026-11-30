"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { clsx } from "clsx"
import {
  CUSTOM_PRODUCT_OPTIONS,
  formatCustomTag,
  MAX_CUSTOM_DESIGN_TAGS,
  normalizeCustomTag,
  normalizeCustomTags,
  splitGarmentLabels,
  SUGGESTED_CUSTOM_TAGS,
  type CustomDesignRow,
  type ProductStatus,
} from "@dtc/catalogue-core"
import {
  deleteCustomDesign,
  deleteCustomDesignGalleryImage,
  removeCustomDesignImage,
  reorderCustomDesignGalleryImages,
  reorderCustomDesigns,
  saveCustomDesign,
  updateCustomDesignGalleryImage,
  uploadCustomDesignGalleryImages,
  uploadCustomDesignImage,
} from "@/app/actions/custom-designs"
import type { CustomDesignGalleryImage, CustomDesignsState } from "@/lib/data"
import { BannerImage, MoveButtons, moveItem } from "./store-ui"
import { Badge, Button, Card, Field, Notice, Select, TextInput } from "./ui"

type Saved = CustomDesignsState["designs"][number]

interface Draft {
  key: string
  id: string | null
  title: string
  garmentType: string
  status: ProductStatus
  isFeatured: boolean
  tags: string[]
  imageAlt: string
  detailImageAlt: string
}

const toDraft = (d: Saved): Draft => ({
  key: d.id,
  id: d.id,
  title: d.title,
  garmentType: d.garment_type,
  status: d.status,
  isFeatured: d.is_featured,
  tags: normalizeCustomTags(d.tags),
  imageAlt: d.image_alt,
  detailImageAlt: d.detail_image_alt,
})

const blankDraft = (): Draft => ({
  key: `new-${Date.now()}`,
  id: null,
  title: "",
  garmentType: "Drop-shoulder tee",
  status: "draft",
  isFeatured: false,
  tags: [],
  imageAlt: "",
  detailImageAlt: "",
})

/** Manages /custom-design/ gallery examples: multi-product labels, multi-photo uploads, and @tags. */
export function CustomDesignsManager({ state }: { state: CustomDesignsState }) {
  const router = useRouter()
  const [extra, setExtra] = useState<Draft[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (state.migrationMissing) {
    return (
      <Card title="Custom gallery">
        <Notice tone="info">
          Custom gallery needs one database step. In Supabase open the SQL editor, paste{" "}
          <code>apps/catalogue-admin/supabase/migrations/20261128000000_custom_designs.sql</code>, run it, then reload this page. The rest of the site
          keeps working until then.
        </Notice>
      </Card>
    )
  }

  const move = (index: number, direction: -1 | 1) => {
    const ids = moveItem(
      state.designs.map((d) => d.id),
      index,
      direction
    )
    setError(null)
    startTransition(async () => {
      const result = await reorderCustomDesigns(ids)
      if (!result.ok) setError(result.error)
      router.refresh()
    })
  }

  const drafts = [...state.designs.map(toDraft), ...extra]

  return (
    <Card
      title="Custom gallery (/custom-design/)"
      actions={
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            const draft = blankDraft()
            setExtra((d) => [...d, draft])
            setOpen(draft.key)
          }}
        >
          New custom example
        </Button>
      }
    >
      <p className="mb-4 text-sm text-brand-muted">
        Real custom designs you have printed for the homepage showcase and <code>/custom-design/</code>. Attach multiple product blanks (e.g. both{" "}
        <code>Drop-shoulder tee</code> and <code>Hoodie</code>), upload multiple mockups or raw print photos, and organize everything with{" "}
        <code>@doomsday-special</code> style tags.
      </p>
      {state.tagsMigrationMissing && (
        <div className="mb-4">
          <Notice tone="info">
            To save <code>@tags</code>, run{" "}
            <code>apps/catalogue-admin/supabase/migrations/20261130000000_custom_design_tags.sql</code> in the Supabase SQL editor, then reload.
          </Notice>
        </div>
      )}
      {state.imagesMigrationMissing && (
        <div className="mb-4">
          <Notice tone="info">
            To upload unlimited multiple photos per design with per-photo product labels and tags, run{" "}
            <code>apps/catalogue-admin/supabase/migrations/20261201000000_custom_design_images.sql</code> in the Supabase SQL editor, then reload.
          </Notice>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {drafts.length === 0 && (
        <p className="text-sm text-brand-muted">
          No custom examples uploaded yet. Add an example to upload photos, assign products &amp; tags, then press Publish when ready.
        </p>
      )}
      <ul className="divide-y divide-brand-border">
        {drafts.map((draft, index) => {
          const saved = state.designs.find((d) => d.id === draft.id)
          const photoCount = (saved?.imageUrl ? 1 : 0) + (saved?.detailImageUrl ? 1 : 0) + (saved?.galleryImages.length ?? 0)
          const previewUrl = saved?.imageUrl ?? saved?.galleryImages[0]?.thumbUrl ?? null
          const combinedRowTags = normalizeCustomTags([
            ...draft.tags,
            ...(saved?.galleryImages.flatMap((g) => g.tags) ?? []),
          ])
          return (
            <li key={draft.key} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="h-12 w-10 shrink-0 overflow-hidden rounded-soft bg-brand-stone">
                  {previewUrl && <img src={previewUrl} alt={draft.imageAlt || draft.title} className="h-full w-full object-cover" />}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(open === draft.key ? null : draft.key)}
                  className="min-w-0 flex-1 text-left"
                  aria-expanded={open === draft.key}
                >
                  <span className="block truncate font-semibold">{draft.title || "Untitled custom example"}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-brand-muted">
                    <span>{draft.garmentType || "Garment type not set"}</span>
                    {photoCount > 0 && <span className="text-brand-graphite">· {photoCount} photo{photoCount === 1 ? "" : "s"}</span>}
                    {combinedRowTags.map((tag) => (
                      <span key={tag} className="rounded-pill bg-brand-graphite px-2 py-0.5 font-mono text-[10px] font-semibold text-brand-accent">
                        {formatCustomTag(tag)}
                      </span>
                    ))}
                  </span>
                </button>
                {draft.isFeatured && <Badge tone="live">Lead hero</Badge>}
                {draft.status === "published" ? <Badge tone="live">Published</Badge> : <Badge tone="neutral">Draft</Badge>}
                {draft.id && photoCount === 0 && <Badge tone="warn">Needs photo</Badge>}
                {saved && (
                  <MoveButtons
                    label={draft.title}
                    disabled={pending}
                    isFirst={index === 0}
                    isLast={index === state.designs.length - 1}
                    onMove={(d) => move(index, d)}
                  />
                )}
                <Button type="button" variant="ghost" className="h-8 px-2" onClick={() => setOpen(open === draft.key ? null : draft.key)}>
                  {open === draft.key ? "Close" : "Edit"}
                </Button>
              </div>
              {open === draft.key && (
                <CustomDesignEditor
                  initial={draft}
                  saved={saved ?? null}
                  imagesMigrationMissing={state.imagesMigrationMissing}
                  onDiscard={() => {
                    setExtra((d) => d.filter((x) => x.key !== draft.key))
                    setOpen(null)
                  }}
                  onCreated={(id) => {
                    setExtra((d) => d.filter((x) => x.key !== draft.key))
                    setOpen(id)
                  }}
                />
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function CustomDesignEditor({
  initial,
  saved,
  imagesMigrationMissing,
  onDiscard,
  onCreated,
}: {
  initial: Draft
  saved: Saved | null
  imagesMigrationMissing: boolean
  onDiscard: () => void
  onCreated: (id: string) => void
}) {
  const router = useRouter()
  const [draft, setDraft] = useState(initial)
  const [tagDraftText, setTagDraftText] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info"; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const activeProducts = splitGarmentLabels(draft.garmentType)
  const toggleProductOption = (label: string) => {
    const key = label.toLowerCase()
    const exists = activeProducts.some((p) => p.toLowerCase() === key)
    const next = exists ? activeProducts.filter((p) => p.toLowerCase() !== key) : [...activeProducts, label]
    setDraft((d) => ({ ...d, garmentType: next.join(" | ") }))
  }

  const act = (
    action: () => Promise<{ ok: boolean; error?: string; message?: string; fieldErrors?: Record<string, string> }>,
    after?: () => void
  ) => {
    setNotice(null)
    setErrors({})
    startTransition(async () => {
      const result = await action()
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        setNotice({ tone: "error", text: Object.values(result.fieldErrors ?? {})[0] ?? result.error ?? "Something went wrong" })
        return
      }
      setNotice({ tone: "success", text: result.message ?? "Saved" })
      after?.()
      router.refresh()
    })
  }

  const save = () => {
    const flushedTags = tagDraftText.trim() ? normalizeCustomTags([...draft.tags, tagDraftText]) : draft.tags
    if (tagDraftText.trim()) {
      setDraft((d) => ({ ...d, tags: flushedTags }))
      setTagDraftText("")
    }
    act(async () => {
      const result = await saveCustomDesign(draft.id, {
        title: draft.title,
        garmentType: draft.garmentType,
        status: draft.status,
        isFeatured: draft.isFeatured,
        tags: flushedTags,
        imageAlt: draft.imageAlt,
        detailImageAlt: draft.detailImageAlt,
      })
      if (result.ok && !draft.id) {
        onCreated(result.data.id)
      }
      return result
    })
  }

  const remove = () => {
    if (!draft.id) {
      onDiscard()
      return
    }
    if (!confirm(`Delete "${draft.title}" and all of its photos from storage?`)) return
    act(() => deleteCustomDesign(draft.id as string), onDiscard)
  }

  const uploadSlot = (slot: "main" | "detail", file: File) => {
    if (!draft.id) return
    const data = new FormData()
    data.set("file", file)
    setNotice({ tone: "info", text: "Converting to WebP and uploading..." })
    act(() => uploadCustomDesignImage(draft.id as string, slot, data))
  }

  const removeSlot = (slot: "main" | "detail") => {
    if (!draft.id) return
    act(() => removeCustomDesignImage(draft.id as string, slot), () => {
      if (slot === "main" && draft.status === "published" && (saved?.galleryImages.length ?? 0) === 0) {
        setDraft((d) => ({ ...d, status: "draft" }))
      }
    })
  }

  const formatDimensions = (row: CustomDesignRow | null, slot: "main" | "detail") => {
    if (!row) return ""
    const w = slot === "main" ? row.image_width : row.detail_image_width
    const h = slot === "main" ? row.image_height : row.detail_image_height
    return w && h ? `${w} x ${h} WebP` : ""
  }

  const hasLegacyPhotos = Boolean(saved?.imageUrl || saved?.detailImageUrl)

  return (
    <div className="mt-4 space-y-5 rounded-base bg-brand-bone p-4">
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Design title" error={errors.title} hint="Shown across cards, gallery filters, and WhatsApp references">
          <TextInput
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Cyclops Optic Blast"
            maxLength={120}
          />
        </Field>
        <div className="space-y-2">
          <Field
            label="Products / Garment types"
            error={errors.garmentType}
            hint="Select multiple blanks or separate with commas / pipes (e.g. Drop-shoulder tee | Hoodie)"
          >
            <TextInput
              value={draft.garmentType}
              onChange={(e) => setDraft({ ...draft, garmentType: e.target.value })}
              placeholder="Drop-shoulder tee | Hoodie"
              maxLength={120}
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {CUSTOM_PRODUCT_OPTIONS.map((opt) => {
              const selected = activeProducts.some((p) => p.toLowerCase() === opt.toLowerCase())
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleProductOption(opt)}
                  aria-pressed={selected}
                  className={clsx(
                    "rounded-pill border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                    selected
                      ? "border-brand-graphite bg-brand-graphite text-brand-accent"
                      : "border-brand-border bg-white text-brand-muted hover:border-brand-graphite hover:text-brand-graphite"
                  )}
                >
                  {selected ? `✓ ${opt}` : `+ ${opt}`}
                </button>
              )
            })}
          </div>
        </div>
        <Field label="Status" error={errors.status}>
          <Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as ProductStatus })}>
            <option value="draft">Draft (hidden on site)</option>
            <option value="published">Published (visible on homepage &amp; /custom-design/)</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={draft.isFeatured}
            onChange={(e) => setDraft({ ...draft, isFeatured: e.target.checked })}
            className="h-4 w-4 accent-brand-graphite"
          />
          Feature as the lead hero image on /custom-design/
        </label>
      </div>

      <TagChipsEditor
        label="Design @Tags"
        hint="Used as interactive filter pills on the homepage showcase and /custom-design/"
        tags={draft.tags}
        inputText={tagDraftText}
        onInputTextChange={setTagDraftText}
        onChange={(next) => setDraft((d) => ({ ...d, tags: next }))}
        error={errors.tags}
      />

      {draft.id ? (
        <>
          {!imagesMigrationMissing && (
            <MultiGalleryManager
              designId={draft.id}
              designTitle={draft.title}
              images={saved?.galleryImages ?? []}
              defaultProductLabel={activeProducts[0] || "Drop-shoulder tee"}
              defaultTags={draft.tags}
              onNotice={setNotice}
            />
          )}

          <details className="border-t border-brand-border pt-4" open={imagesMigrationMissing || hasLegacyPhotos}>
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-brand-muted">
              Primary &amp; detail photo slots {hasLegacyPhotos ? "(Legacy / existing uploads)" : "(Optional quick 2-slot fallback)"}
            </summary>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                  Slot A photo {formatDimensions(saved, "main") && `· ${formatDimensions(saved, "main")}`}
                </p>
                <BannerImage
                  imageUrl={saved?.imageUrl ?? null}
                  disabled={pending}
                  hint="Shows first unless replaced/supplemented above."
                  onUpload={(file) => uploadSlot("main", file)}
                  onRemove={() => removeSlot("main")}
                />
                <Field label="Slot A alt text" error={errors.imageAlt} hint="Required when publishing with Slot A">
                  <TextInput
                    value={draft.imageAlt}
                    onChange={(e) => setDraft({ ...draft, imageAlt: e.target.value })}
                    placeholder="Burgundy drop-shoulder tee with Cyclops print"
                    maxLength={200}
                  />
                </Field>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                  Slot B photo {formatDimensions(saved, "detail") && `· ${formatDimensions(saved, "detail")}`}
                </p>
                <BannerImage
                  imageUrl={saved?.detailImageUrl ?? null}
                  disabled={pending}
                  hint="Secondary view (back artwork, raw print, or alternate blank)."
                  onUpload={(file) => uploadSlot("detail", file)}
                  onRemove={() => removeSlot("detail")}
                />
                <Field label="Slot B alt text" error={errors.detailImageAlt}>
                  <TextInput
                    value={draft.detailImageAlt}
                    onChange={(e) => setDraft({ ...draft, detailImageAlt: e.target.value })}
                    placeholder="Black heavyweight hoodie back print"
                    maxLength={200}
                  />
                </Field>
              </div>
            </div>
          </details>
        </>
      ) : (
        <p className="text-xs text-brand-muted">
          Save this design as a draft first to unlock multi-photo batch uploading across Tees, Hoodies, and Raw prints.
        </p>
      )}

      <div className="flex justify-between gap-3 border-t border-brand-border pt-4">
        <Button type="button" variant="danger" onClick={remove} disabled={pending}>
          {draft.id ? "Delete example" : "Discard"}
        </Button>
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving" : "Save example"}
        </Button>
      </div>
    </div>
  )
}

function MultiGalleryManager({
  designId,
  designTitle,
  images,
  defaultProductLabel,
  defaultTags,
  onNotice,
}: {
  designId: string
  designTitle: string
  images: CustomDesignGalleryImage[]
  defaultProductLabel: string
  defaultTags: string[]
  onNotice: (n: { tone: "error" | "success" | "info"; text: string } | null) => void
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState(images)
  const [batchProductLabel, setBatchProductLabel] = useState(defaultProductLabel)
  const [batchTags, setBatchTags] = useState<string[]>(defaultTags)
  const [batchTagText, setBatchTagText] = useState("")
  const [dragOver, setDragOver] = useState(false)
  const [pending, startTransition] = useTransition()

  useEffect(() => setItems(images), [images])

  const uploadBatch = (files: FileList | File[]) => {
    const list = Array.from(files)
    if (list.length === 0) return
    const finalTags = batchTagText.trim() ? normalizeCustomTags([...batchTags, batchTagText]) : batchTags
    const data = new FormData()
    list.forEach((f) => data.append("files", f))
    data.set("productLabel", batchProductLabel)
    data.set("tags", JSON.stringify(finalTags))
    onNotice({ tone: "info", text: `Uploading ${list.length} photo${list.length > 1 ? "s" : ""} (${batchProductLabel || "Gallery"})...` })
    startTransition(async () => {
      const result = await uploadCustomDesignGalleryImages(designId, data)
      if (!result.ok) {
        onNotice({ tone: "error", text: result.error })
      } else {
        const { uploaded, failed } = result.data
        onNotice(
          failed.length > 0
            ? { tone: "error", text: `Uploaded ${uploaded}. Failed: ${failed.join("; ")}` }
            : { tone: "success", text: `Uploaded ${uploaded} photo${uploaded === 1 ? "" : "s"}.` }
        )
      }
      if (inputRef.current) inputRef.current.value = ""
      router.refresh()
    })
  }

  const updateMeta = (img: CustomDesignGalleryImage, patch: Partial<Pick<CustomDesignGalleryImage, "product_label" | "alt" | "tags">>) => {
    const next = { ...img, ...patch }
    setItems((prev) => prev.map((x) => (x.id === img.id ? next : x)))
    startTransition(async () => {
      const result = await updateCustomDesignGalleryImage({
        id: next.id,
        productLabel: next.product_label,
        alt: next.alt,
        tags: next.tags,
      })
      if (!result.ok) onNotice({ tone: "error", text: result.error })
    })
  }

  const move = (index: number, delta: -1 | 1) => {
    const next = moveItem(items, index, delta)
    setItems(next)
    startTransition(async () => {
      const result = await reorderCustomDesignGalleryImages(
        designId,
        next.map((i) => i.id)
      )
      if (!result.ok) onNotice({ tone: "error", text: result.error })
      router.refresh()
    })
  }

  const remove = (img: CustomDesignGalleryImage) => {
    if (!confirm("Delete this uploaded photo from storage?")) return
    setItems((prev) => prev.filter((x) => x.id !== img.id))
    startTransition(async () => {
      const result = await deleteCustomDesignGalleryImage(img.id)
      if (!result.ok) onNotice({ tone: "error", text: result.error })
      router.refresh()
    })
  }

  return (
    <div className="space-y-4 border-t border-brand-border pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
          Multi-product photos ({items.length})
        </p>
        <p className="text-xs text-brand-muted">
          Drop multiple mockups at once for Tees, Hoodies, or Raw prints — each photo carries its own product label &amp; @tags.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault()
            setDragOver(true)
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (e.dataTransfer.files.length > 0) {
            e.preventDefault()
            setDragOver(false)
            uploadBatch(e.dataTransfer.files)
          }
        }}
        className={clsx(
          "space-y-3 rounded-base border-2 border-dashed bg-white p-5 transition-colors",
          dragOver ? "border-brand-graphite bg-brand-accent/15" : "border-brand-border"
        )}
      >
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Product / view label for next upload" hint="e.g. Drop-shoulder tee, Hoodie, or Raw print">
            <div className="space-y-1.5">
              <TextInput
                value={batchProductLabel}
                onChange={(e) => setBatchProductLabel(e.target.value)}
                placeholder="Hoodie"
                maxLength={60}
              />
              <div className="flex flex-wrap gap-1">
                {[...CUSTOM_PRODUCT_OPTIONS, "Raw print"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBatchProductLabel(preset)}
                    className={clsx(
                      "rounded-pill border px-2 py-0.5 text-[10px] font-semibold",
                      batchProductLabel.toLowerCase() === preset.toLowerCase()
                        ? "border-brand-graphite bg-brand-graphite text-brand-bone"
                        : "border-brand-border text-brand-muted hover:text-brand-graphite"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </Field>

          <TagChipsEditor
            label="@Tags applied to next upload"
            hint="Optional per-photo tags (merged into gallery filters)"
            tags={batchTags}
            inputText={batchTagText}
            onInputTextChange={setBatchTagText}
            onChange={setBatchTags}
            compact
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-brand-muted">Drag photos here or pick multiple files (up to 15 MB each, auto-converted to WebP).</p>
          <label className="cursor-pointer">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              disabled={pending}
              onChange={(e) => e.target.files && uploadBatch(e.target.files)}
              className="sr-only"
            />
            <span className="inline-flex h-9 items-center rounded-base bg-brand-graphite px-4 text-xs font-semibold text-brand-bone hover:bg-brand-graphite-light">
              Upload multiple photos
            </span>
          </label>
        </div>
      </div>

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((img, idx) => (
            <li key={img.id} className="grid gap-3 rounded-base border border-brand-border bg-white p-3 sm:grid-cols-[88px_1fr]">
              <div className="space-y-1.5">
                <div className="aspect-[4/5] w-full overflow-hidden rounded-soft bg-brand-stone">
                  {img.thumbUrl && <img src={img.thumbUrl} alt={img.alt || designTitle} className="h-full w-full object-cover" />}
                </div>
                <p className="text-center font-mono text-[10px] text-brand-muted">
                  {img.width}×{img.height}
                </p>
              </div>
              <div className="space-y-2.5">
                <div className="grid gap-2.5 md:grid-cols-2">
                  <Field label="Product / view label">
                    <TextInput
                      value={img.product_label}
                      onChange={(e) => setItems((prev) => prev.map((x) => (x.id === img.id ? { ...x, product_label: e.target.value } : x)))}
                      onBlur={(e) => updateMeta(img, { product_label: e.target.value })}
                      placeholder="Drop-shoulder tee"
                      maxLength={60}
                    />
                  </Field>
                  <Field label="Photo alt text">
                    <TextInput
                      value={img.alt}
                      onChange={(e) => setItems((prev) => prev.map((x) => (x.id === img.id ? { ...x, alt: e.target.value } : x)))}
                      onBlur={(e) => updateMeta(img, { alt: e.target.value })}
                      placeholder={`${designTitle} mockup`}
                      maxLength={200}
                    />
                  </Field>
                </div>

                <TagChipsEditor
                  label="Photo @tags"
                  tags={img.tags}
                  onChange={(nextTags) => updateMeta(img, { tags: nextTags })}
                  compact
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" className="h-7 px-2 text-xs" disabled={pending || idx === 0} onClick={() => move(idx, -1)}>
                      ↑ Move up
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={pending || idx === items.length - 1}
                      onClick={() => move(idx, 1)}
                    >
                      ↓ Move down
                    </Button>
                  </div>
                  <Button type="button" variant="danger" className="h-7 px-2.5 text-xs" disabled={pending} onClick={() => remove(img)}>
                    Remove photo
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TagChipsEditor({
  label,
  hint,
  tags,
  onChange,
  inputText,
  onInputTextChange,
  error,
  compact = false,
}: {
  label: string
  hint?: string
  tags: string[]
  onChange: (next: string[]) => void
  inputText?: string
  onInputTextChange?: (val: string) => void
  error?: string
  compact?: boolean
}) {
  const [localInput, setLocalInput] = useState("")
  const value = inputText ?? localInput
  const setValue = onInputTextChange ?? setLocalInput

  const addTags = (raw: string) => {
    const incoming = normalizeCustomTags(raw)
    if (incoming.length === 0) {
      setValue("")
      return
    }
    onChange(normalizeCustomTags([...tags, ...incoming]))
    setValue("")
  }

  return (
    <div className={clsx("space-y-1.5", !compact && "border-t border-brand-border pt-4")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
          {label} ({tags.length}/{MAX_CUSTOM_DESIGN_TAGS})
        </span>
        {hint && <span className="text-xs text-brand-muted">{hint}</span>}
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-pill bg-brand-graphite px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand-accent"
            >
              {formatCustomTag(tag)}
              <button
                type="button"
                onClick={() => onChange(tags.filter((t) => t !== tag))}
                aria-label={`Remove tag ${formatCustomTag(tag)}`}
                className="rounded-full px-1 text-brand-bone/70 hover:text-brand-bone"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <TextInput
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault()
              addTags(value)
            } else if (e.key === "Backspace" && !value && tags.length > 0) {
              onChange(tags.slice(0, -1))
            }
          }}
          placeholder="Type @doomsday-special, @jdm (Enter or comma)"
          disabled={tags.length >= MAX_CUSTOM_DESIGN_TAGS}
          className="h-9 min-w-[200px] flex-1 text-xs"
        />
        <Button
          type="button"
          variant="secondary"
          className="h-9 px-3 text-xs"
          disabled={!normalizeCustomTag(value) || tags.length >= MAX_CUSTOM_DESIGN_TAGS}
          onClick={() => addTags(value)}
        >
          Add tag
        </Button>
      </div>

      {error && <p className="text-xs text-red-700">{error}</p>}

      {!compact && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">Quick tags:</span>
          {SUGGESTED_CUSTOM_TAGS.filter((t) => !tags.includes(t)).map((tag) => (
            <button
              key={tag}
              type="button"
              disabled={tags.length >= MAX_CUSTOM_DESIGN_TAGS}
              onClick={() => addTags(tag)}
              className="rounded-pill border border-brand-border bg-white px-2.5 py-0.5 font-mono text-[11px] text-brand-graphite transition-colors hover:border-brand-graphite disabled:opacity-40"
            >
              + {formatCustomTag(tag)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
