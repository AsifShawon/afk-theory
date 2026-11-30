"use server"

import { revalidatePath } from "next/cache"
import {
  customDesignImageUpdateSchema,
  customDesignInputSchema,
  normalizeCustomTags,
  TABLES,
  type CustomDesignImageRow,
  type CustomDesignRow,
} from "@dtc/catalogue-core"
import { z } from "zod"
import { fail, zodFail, type ActionResult } from "@/lib/action-result"
import { convertAndUpload, MAX_UPLOAD_BYTES, removeImageObjects } from "@/lib/images"
import { markSiteChanged } from "@/lib/site-changes"
import {
  CUSTOM_DESIGN_IMAGES_MIGRATION_HINT,
  CUSTOM_DESIGN_TAGS_MIGRATION_HINT,
  CUSTOM_DESIGNS_MIGRATION_HINT,
  customDesignImagesReady,
  customDesignsReady,
  customDesignTagsReady,
} from "@/lib/store-structure"
import { getAdmin } from "@/lib/supabase-server"

const uuid = z.string().uuid()

function friendlyError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err))
}

async function ensureReady() {
  const { client } = getAdmin()
  if (!(await customDesignsReady(client))) {
    throw new Error(CUSTOM_DESIGNS_MIGRATION_HINT)
  }
  return client
}

async function touchCustomDesign(client: ReturnType<typeof getAdmin>["client"], designId: string) {
  await client.from(TABLES.customDesigns).update({ updated_at: new Date().toISOString() }).eq("id", designId)
}

/** Creates or updates a custom design gallery example. */
export async function saveCustomDesign(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = customDesignInputSchema.safeParse(input)
  if (!parsed.success) {
    return zodFail(parsed.error)
  }
  try {
    const client = await ensureReady()
    const d = parsed.data

    let existing: CustomDesignRow | null = null
    if (id) {
      uuid.parse(id)
      const { data, error } = await client.from(TABLES.customDesigns).select("*").eq("id", id).single()
      if (error) throw new Error(error.message)
      existing = data as CustomDesignRow
    }

    const hasImagesTable = await customDesignImagesReady(client)
    const galleryCount =
      id && hasImagesTable
        ? ((await client.from(TABLES.customDesignImages).select("id", { count: "exact", head: true }).eq("custom_design_id", id)).count ?? 0)
        : 0
    const hasLegacyMain = Boolean(existing?.image_path && existing.image_widths?.length)

    if (d.status === "published") {
      if (!hasLegacyMain && galleryCount === 0) {
        return { ok: false, error: "Upload at least one garment photo before publishing." }
      }
      if (hasLegacyMain && !d.imageAlt.trim()) {
        return {
          ok: false,
          error: "Add descriptive alt text for the main garment photo before publishing.",
          fieldErrors: { imageAlt: "Descriptive alt text is required to publish" },
        }
      }
    }

    const hasTags = await customDesignTagsReady(client)
    if (!hasTags && d.tags.length > 0) {
      return {
        ok: false,
        error: CUSTOM_DESIGN_TAGS_MIGRATION_HINT,
        fieldErrors: { tags: "Run migration 20261130000000_custom_design_tags.sql before saving tags" },
      }
    }

    const values = {
      title: d.title,
      garment_type: d.garmentType,
      status: d.status,
      is_featured: d.isFeatured,
      ...(hasTags ? { tags: d.tags } : {}),
      image_alt: d.imageAlt,
      detail_image_alt: d.detailImageAlt,
    }

    let designId = id
    if (id) {
      const { error } = await client.from(TABLES.customDesigns).update(values).eq("id", id)
      if (error) throw new Error(error.message)
    } else {
      const { count } = await client.from(TABLES.customDesigns).select("id", { count: "exact", head: true })
      const { data, error } = await client
        .from(TABLES.customDesigns)
        .insert({ ...values, sort_order: count ?? 0 })
        .select("id")
        .single()
      if (error) throw new Error(error.message)
      designId = data.id as string
    }

    if (d.isFeatured && designId) {
      await client.from(TABLES.customDesigns).update({ is_featured: false }).neq("id", designId).eq("is_featured", true)
    }

    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: { id: designId as string }, message: "Custom example saved" }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function deleteCustomDesign(id: string): Promise<ActionResult> {
  try {
    const client = await ensureReady()
    uuid.parse(id)
    const { data, error: readError } = await client.from(TABLES.customDesigns).select("*").eq("id", id).maybeSingle()
    if (readError) throw new Error(readError.message)
    const row = data as CustomDesignRow | null

    const hasImagesTable = await customDesignImagesReady(client)
    const extraRows = hasImagesTable
      ? (((await client.from(TABLES.customDesignImages).select("path, widths").eq("custom_design_id", id)).data ?? []) as Pick<
          CustomDesignImageRow,
          "path" | "widths"
        >[])
      : []

    const { error } = await client.from(TABLES.customDesigns).delete().eq("id", id)
    if (error) throw new Error(error.message)

    const toRemove = [
      ...(row?.image_path && row.image_widths?.length ? [{ path: row.image_path, widths: row.image_widths }] : []),
      ...(row?.detail_image_path && row.detail_image_widths?.length ? [{ path: row.detail_image_path, widths: row.detail_image_widths }] : []),
      ...extraRows.filter((r) => r.path && r.widths?.length),
    ]
    if (toRemove.length > 0) {
      await removeImageObjects(client, toRemove)
    }

    await markSiteChanged(client)
    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: undefined }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function reorderCustomDesigns(ids: string[]): Promise<ActionResult> {
  try {
    const client = await ensureReady()
    const parsed = z.array(uuid).max(200).parse(ids)
    for (const [index, itemId] of parsed.entries()) {
      const { error } = await client.from(TABLES.customDesigns).update({ sort_order: index }).eq("id", itemId)
      if (error) throw new Error(error.message)
    }
    await markSiteChanged(client)
    revalidatePath("/custom-designs")
    return { ok: true, data: undefined }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function uploadCustomDesignImage(id: string, slot: "main" | "detail", formData: FormData): Promise<ActionResult> {
  try {
    const client = await ensureReady()
    uuid.parse(id)
    const file = formData.get("file")
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image" }
    if (!file.type.startsWith("image/")) return { ok: false, error: `${file.name} is not an image` }
    if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: `${file.name} is larger than 15 MB` }

    const { data, error: readError } = await client.from(TABLES.customDesigns).select("*").eq("id", id).single()
    if (readError) throw new Error(readError.message)
    const previous = data as CustomDesignRow

    const stored = await convertAndUpload(client, Buffer.from(await file.arrayBuffer()), `custom-designs/${id}`)
    const patch =
      slot === "main"
        ? { image_path: stored.path, image_widths: stored.widths, image_width: stored.width, image_height: stored.height }
        : { detail_image_path: stored.path, detail_image_widths: stored.widths, detail_image_width: stored.width, detail_image_height: stored.height }

    const { error } = await client.from(TABLES.customDesigns).update(patch).eq("id", id)
    if (error) {
      await removeImageObjects(client, [stored])
      throw new Error(error.message)
    }

    const oldPath = slot === "main" ? previous.image_path : previous.detail_image_path
    const oldWidths = slot === "main" ? previous.image_widths : previous.detail_image_widths
    if (oldPath && oldWidths?.length) {
      await removeImageObjects(client, [{ path: oldPath, widths: oldWidths }])
    }

    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: undefined, message: slot === "main" ? "Main garment photo uploaded" : "Detail photo uploaded" }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function removeCustomDesignImage(id: string, slot: "main" | "detail"): Promise<ActionResult> {
  try {
    const client = await ensureReady()
    uuid.parse(id)
    const { data, error: readError } = await client.from(TABLES.customDesigns).select("*").eq("id", id).single()
    if (readError) throw new Error(readError.message)
    const row = data as CustomDesignRow

    const hasImagesTable = await customDesignImagesReady(client)
    const galleryCount = hasImagesTable
      ? ((await client.from(TABLES.customDesignImages).select("id", { count: "exact", head: true }).eq("custom_design_id", id)).count ?? 0)
      : 0

    const patch =
      slot === "main"
        ? {
            image_path: null,
            image_widths: [],
            image_width: null,
            image_height: null,
            ...(galleryCount === 0 ? { status: "draft" as const } : {}),
          }
        : { detail_image_path: null, detail_image_widths: [], detail_image_width: null, detail_image_height: null }

    const { error } = await client.from(TABLES.customDesigns).update(patch).eq("id", id)
    if (error) throw new Error(error.message)

    const oldPath = slot === "main" ? row.image_path : row.detail_image_path
    const oldWidths = slot === "main" ? row.image_widths : row.detail_image_widths
    if (oldPath && oldWidths?.length) {
      await removeImageObjects(client, [{ path: oldPath, widths: oldWidths }])
    }

    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return {
      ok: true,
      data: undefined,
      message: slot === "main" && row.status === "published" && galleryCount === 0 ? "Main photo removed (reverted to draft)" : "Photo removed",
    }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

/** Batch multi-file upload into custom_design_images with product label and @tags per upload batch. */
export async function uploadCustomDesignGalleryImages(
  designId: string,
  formData: FormData
): Promise<ActionResult<{ uploaded: number; failed: string[] }>> {
  try {
    const client = await ensureReady()
    uuid.parse(designId)
    if (!(await customDesignImagesReady(client))) {
      return { ok: false, error: CUSTOM_DESIGN_IMAGES_MIGRATION_HINT }
    }

    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
    if (files.length === 0) return { ok: false, error: "Choose at least one image" }

    const productLabel = String(formData.get("productLabel") ?? "").trim().slice(0, 60)
    let rawTags: unknown = []
    const tagsJson = String(formData.get("tags") ?? "")
    if (tagsJson) {
      try {
        rawTags = JSON.parse(tagsJson)
      } catch {
        rawTags = tagsJson
      }
    }
    const tags = normalizeCustomTags(rawTags)

    const { data: design, error: designErr } = await client.from(TABLES.customDesigns).select("title").eq("id", designId).single()
    if (designErr) throw new Error(designErr.message)

    const { data: last } = await client
      .from(TABLES.customDesignImages)
      .select("sort_order")
      .eq("custom_design_id", designId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle()
    let sortOrder = (last?.sort_order ?? -1) + 1

    let uploaded = 0
    const failed: string[] = []
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        failed.push(`${file.name}: not an image`)
        continue
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        failed.push(`${file.name}: larger than 15 MB`)
        continue
      }
      try {
        const stored = await convertAndUpload(client, Buffer.from(await file.arrayBuffer()), `custom-designs/${designId}`)
        const defaultAlt = productLabel ? `${design.title} (${productLabel})` : design.title
        const { error: insertErr } = await client.from(TABLES.customDesignImages).insert({
          id: stored.id,
          custom_design_id: designId,
          path: stored.path,
          widths: stored.widths,
          width: stored.width,
          height: stored.height,
          alt: defaultAlt.slice(0, 200),
          product_label: productLabel,
          tags,
          sort_order: sortOrder++,
        })
        if (insertErr) {
          await removeImageObjects(client, [stored])
          failed.push(`${file.name}: ${insertErr.message}`)
          continue
        }
        uploaded++
      } catch (err) {
        failed.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    if (uploaded > 0) {
      await touchCustomDesign(client, designId)
    }
    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: { uploaded, failed } }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function updateCustomDesignGalleryImage(input: unknown): Promise<ActionResult> {
  const parsed = customDesignImageUpdateSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid photo details" }
  }
  try {
    const client = await ensureReady()
    if (!(await customDesignImagesReady(client))) {
      return { ok: false, error: CUSTOM_DESIGN_IMAGES_MIGRATION_HINT }
    }
    const { data, error } = await client
      .from(TABLES.customDesignImages)
      .update({
        alt: parsed.data.alt,
        product_label: parsed.data.productLabel,
        tags: parsed.data.tags,
      })
      .eq("id", parsed.data.id)
      .select("custom_design_id")
      .single()
    if (error) throw new Error(error.message)

    await touchCustomDesign(client, data.custom_design_id as string)
    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: undefined }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function reorderCustomDesignGalleryImages(designId: string, ids: string[]): Promise<ActionResult> {
  try {
    const client = await ensureReady()
    uuid.parse(designId)
    if (!(await customDesignImagesReady(client))) {
      return { ok: false, error: CUSTOM_DESIGN_IMAGES_MIGRATION_HINT }
    }
    const parsed = z.array(uuid).max(100).parse(ids)
    for (const [index, imgId] of parsed.entries()) {
      const { error } = await client
        .from(TABLES.customDesignImages)
        .update({ sort_order: index })
        .eq("id", imgId)
        .eq("custom_design_id", designId)
      if (error) throw new Error(error.message)
    }
    await touchCustomDesign(client, designId)
    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: undefined }
  } catch (err) {
    return fail(friendlyError(err))
  }
}

export async function deleteCustomDesignGalleryImage(imageId: string): Promise<ActionResult> {
  try {
    const client = await ensureReady()
    uuid.parse(imageId)
    if (!(await customDesignImagesReady(client))) {
      return { ok: false, error: CUSTOM_DESIGN_IMAGES_MIGRATION_HINT }
    }
    const { data, error: readErr } = await client.from(TABLES.customDesignImages).select("*").eq("id", imageId).single()
    if (readErr) throw new Error(readErr.message)
    const img = data as CustomDesignImageRow

    const { error: delErr } = await client.from(TABLES.customDesignImages).delete().eq("id", imageId)
    if (delErr) throw new Error(delErr.message)

    if (img.path && img.widths?.length) {
      await removeImageObjects(client, [{ path: img.path, widths: img.widths }])
    }

    const [{ data: parent }, { count }] = await Promise.all([
      client.from(TABLES.customDesigns).select("image_path, status").eq("id", img.custom_design_id).single(),
      client.from(TABLES.customDesignImages).select("id", { count: "exact", head: true }).eq("custom_design_id", img.custom_design_id),
    ])
    if (parent && parent.status === "published" && !parent.image_path && (count ?? 0) === 0) {
      await client.from(TABLES.customDesigns).update({ status: "draft" }).eq("id", img.custom_design_id)
    }

    await touchCustomDesign(client, img.custom_design_id)
    revalidatePath("/custom-designs")
    revalidatePath("/", "layout")
    return { ok: true, data: undefined }
  } catch (err) {
    return fail(friendlyError(err))
  }
}
