"use client"

import { Link } from "next-view-transitions"
import { useCallback, useEffect, useMemo, useState } from "react"
import { clsx } from "clsx"
import {
  collectCustomDesignTags,
  formatBdt,
  formatCustomTag,
  normalizeCustomTag,
  type CatalogueCustomDesign,
  type CatalogueCustomDesignMedia,
} from "@dtc/catalogue-core"
import { ArrowIcon, CloseIcon, WhatsAppIcon } from "@/components/ui/icons"
import { Picture } from "@/components/ui/picture"
import {
  collectGarmentFacets,
  customCalculatorsForDesign,
  designProductLabels,
  filterCustomDesigns,
  resolveDesignMedia,
} from "@/lib/custom-gallery"
import { buildCustomDesignMessage, whatsappUrl } from "@/lib/order-message"
import { WhatsAppChatLink } from "./whatsapp-chat-link"

type GalleryView = "showcase" | "plates" | "index"

interface LightboxState {
  frames: CatalogueCustomDesignMedia[]
  index: number
  title: string
  designTags: string[]
}

/**
 * Interactive custom work archive supporting multi-product designs, multi-photo
 * view tabs per piece, @tag and product filters, and full-resolution lightbox inspection.
 */
export function CustomGalleryShowcase({
  designs,
  whatsappNumber,
}: {
  designs: CatalogueCustomDesign[]
  whatsappNumber: string
}) {
  const [view, setView] = useState<GalleryView>("showcase")
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [activeGarment, setActiveGarment] = useState<string | null>(null)
  const [mediaIdxMap, setMediaIdxMap] = useState<Record<string, number>>({})
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)

  const tagFacets = useMemo(() => collectCustomDesignTags(designs), [designs])
  const garmentFacets = useMemo(() => collectGarmentFacets(designs), [designs])

  const syncUrl = useCallback((nextTag: string | null, nextGarment: string | null) => {
    const url = new URL(window.location.href)
    if (nextTag) url.searchParams.set("tag", nextTag)
    else url.searchParams.delete("tag")
    if (nextGarment) url.searchParams.set("garment", nextGarment)
    else url.searchParams.delete("garment")
    window.history.replaceState(window.history.state, "", url)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initialTag = normalizeCustomTag(params.get("tag") ?? "")
    const initialGarment = params.get("garment")?.trim().toLowerCase() ?? ""
    if (initialTag && tagFacets.some((t) => t.tag === initialTag)) {
      setActiveTag(initialTag)
    }
    if (initialGarment && garmentFacets.some((g) => g.key === initialGarment)) {
      setActiveGarment(initialGarment)
    }
  }, [garmentFacets, tagFacets])

  useEffect(() => {
    const onHeroTag = (event: Event) => {
      const tag = (event as CustomEvent<{ tag?: string }>).detail?.tag
      if (!tag) return
      const normalized = normalizeCustomTag(tag)
      if (!normalized) return
      setActiveTag(normalized)
      setActiveGarment(null)
      syncUrl(normalized, null)
    }
    window.addEventListener("afk:select-custom-tag", onHeroTag)
    return () => window.removeEventListener("afk:select-custom-tag", onHeroTag)
  }, [syncUrl])

  const selectTag = (tag: string | null) => {
    const next = activeTag === tag ? null : tag
    setActiveTag(next)
    syncUrl(next, activeGarment)
  }

  const selectGarment = (garment: string | null) => {
    const next = activeGarment === garment ? null : garment
    setActiveGarment(next)
    syncUrl(activeTag, next)
  }

  const clearFilters = () => {
    setActiveTag(null)
    setActiveGarment(null)
    syncUrl(null, null)
  }

  const filtered = useMemo(
    () => filterCustomDesigns(designs, { tag: activeTag, garment: activeGarment }),
    [activeGarment, activeTag, designs]
  )

  const openLightbox = (item: CatalogueCustomDesign, index: number) => {
    const frames = resolveDesignMedia(item)
    setLightbox({ frames, index, title: item.title, designTags: item.tags ?? [] })
  }

  const hasFilters = tagFacets.length > 0 || garmentFacets.length > 1
  const hasActiveFilter = Boolean(activeTag || activeGarment)

  return (
    <section aria-labelledby="custom-gallery-title" className="bg-brand-bone py-16 text-brand-graphite md:py-24">
      <div className="mx-auto max-w-editorial px-5 md:px-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="font-hud text-[11px] text-brand-olive">
              Archive {designs.length > 0 ? `· ${String(designs.length).padStart(2, "0")} designs` : ""}
              {tagFacets.length > 0 ? ` · ${tagFacets.length} tags` : ""}
            </p>
            <h2 id="custom-gallery-title" className="display mt-2 text-4xl sm:text-5xl md:text-7xl">
              Custom work we’ve made
            </h2>
            <p className="mt-3 text-sm text-brand-olive md:text-base">
              Any graphic can be printed across multiple AFK THEORY silhouettes. Filter by{" "}
              <span className="font-semibold text-brand-graphite">@tag</span> or garment, switch product mockups per card, or send a reference straight
              to WhatsApp.
            </p>
          </div>

          {designs.length > 0 && (
            <div role="group" aria-label="Gallery layout" className="inline-flex flex-wrap self-start border border-brand-graphite/20 p-1 md:self-auto">
              {(
                [
                  { id: "showcase", label: "Showcase" },
                  { id: "plates", label: "Editorial plates" },
                  { id: "index", label: "Contact sheet" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setView(mode.id)}
                  aria-pressed={view === mode.id}
                  className={clsx(
                    "font-hud px-3 py-2 text-[10px] transition-colors",
                    view === mode.id ? "bg-brand-graphite text-brand-bone" : "text-brand-olive hover:text-brand-graphite"
                  )}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Dynamic @tag and garment product filter strip */}
        {designs.length > 0 && hasFilters && (
          <div className="mt-8 flex flex-wrap items-center gap-2 border-y border-brand-graphite/15 py-4" role="region" aria-label="Filter custom gallery">
            <button
              type="button"
              onClick={clearFilters}
              aria-pressed={!hasActiveFilter}
              className={clsx(
                "font-hud px-3 py-1.5 text-[10px] transition-colors",
                !hasActiveFilter ? "bg-brand-graphite text-brand-bone" : "border border-brand-graphite/20 text-brand-graphite hover:border-brand-graphite"
              )}
            >
              All ({designs.length})
            </button>

            {tagFacets.map((facet) => {
              const selected = activeTag === facet.tag
              return (
                <button
                  key={facet.tag}
                  type="button"
                  onClick={() => selectTag(facet.tag)}
                  aria-pressed={selected}
                  className={clsx(
                    "font-hud inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] transition-colors",
                    selected
                      ? "bg-brand-graphite text-brand-accent"
                      : "border border-brand-graphite/25 bg-brand-stone/60 text-brand-graphite hover:border-brand-graphite hover:bg-brand-graphite hover:text-brand-accent"
                  )}
                >
                  <span>{facet.label}</span>
                  <span className={clsx("text-[9px]", selected ? "text-brand-bone/80" : "text-brand-olive")}>{facet.count}</span>
                </button>
              )
            })}

            {garmentFacets.length > 1 &&
              garmentFacets.map((g) => {
                const selected = activeGarment === g.key
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => selectGarment(g.key)}
                    aria-pressed={selected}
                    className={clsx(
                      "font-hud inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] transition-colors",
                      selected
                        ? "bg-brand-graphite text-brand-bone"
                        : "border border-brand-graphite/20 text-brand-olive hover:border-brand-graphite hover:text-brand-graphite"
                    )}
                  >
                    <span>{g.label}</span>
                    <span className="text-[9px] opacity-70">{g.count}</span>
                  </button>
                )
              })}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-hud ml-auto text-[10px] text-brand-olive underline underline-offset-4 hover:text-brand-graphite"
              >
                Clear ({filtered.length} shown)
              </button>
            )}
          </div>
        )}

        {designs.length === 0 ? (
          <div className="mt-10 border border-brand-graphite/15 bg-brand-stone/40 p-6 md:p-10">
            <p className="font-hud text-[10px] text-brand-olive">Awaiting gallery photos</p>
            <p className="display mt-2 text-2xl md:text-4xl">Real custom piece photos are on the way</p>
            <p className="mt-3 max-w-xl text-sm text-brand-olive md:text-base">
              We only publish photos of real finished custom orders here. Already have your own graphic or reference ready? Send it directly on
              WhatsApp and our team will confirm sizing, placement, and price with you.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 border border-brand-graphite/15 bg-brand-stone/40 p-8 text-center">
            <p className="display text-2xl">No pieces match this filter</p>
            <p className="mt-2 text-sm text-brand-olive">Clear the selected tag or garment filter to see all custom examples.</p>
            <button type="button" onClick={clearFilters} className="btn-outline mt-5 border-brand-graphite text-brand-graphite hover:bg-brand-graphite hover:text-brand-bone">
              Show all work
            </button>
          </div>
        ) : view === "showcase" ? (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:gap-8">
            {filtered.map((item, idx) => {
              const frames = resolveDesignMedia(item)
              const activeIdx = Math.min(mediaIdxMap[item.id] ?? 0, frames.length - 1)
              const activeFrame = frames[activeIdx] ?? frames[0]
              const productLabels = designProductLabels(item)
              const calculators = customCalculatorsForDesign(item, activeFrame?.productLabel)
              const refLabel = activeFrame?.productLabel ? `${item.title} (${activeFrame.productLabel})` : item.title
              const refWaHref = whatsappUrl(whatsappNumber, buildCustomDesignMessage({ referenceTitle: refLabel }))

              return (
                <article
                  key={item.id}
                  className="flex flex-col border border-brand-graphite/15 bg-brand-stone/35 transition-colors hover:border-brand-graphite/35"
                >
                  <div className="relative flex aspect-[4/4.3] w-full items-center justify-center overflow-hidden bg-brand-graphite p-4">
                    <button
                      type="button"
                      onClick={() => openLightbox(item, activeIdx)}
                      aria-label={`Inspect ${item.title}`}
                      className="group relative flex h-full w-full items-center justify-center focus-visible:outline-offset-4"
                    >
                      <Picture
                        image={activeFrame.image}
                        sizes="(min-width: 1024px) 44vw, 94vw"
                        className="max-h-full w-auto max-w-full object-contain transition-transform duration-700 ease-out-expo motion-reduce:transition-none group-hover:scale-[1.02]"
                      />
                    </button>

                    <span className="font-hud pointer-events-none absolute left-3 top-3 bg-brand-graphite/80 px-2 py-1 text-[10px] text-brand-bone/85 backdrop-blur">
                      {String(idx + 1).padStart(2, "0")}
                      {frames.length > 1 ? ` · ${activeIdx + 1}/${frames.length}` : ""}
                    </span>

                    {frames.length > 1 && (
                      <div className="absolute bottom-3 left-3 z-10 flex max-w-[74%] flex-wrap gap-0.5 border border-white/20 bg-brand-graphite/90 p-0.5 backdrop-blur">
                        {frames.map((frame, i) => (
                          <button
                            key={frame.id}
                            type="button"
                            onClick={() => setMediaIdxMap((prev) => ({ ...prev, [item.id]: i }))}
                            aria-pressed={i === activeIdx}
                            className={clsx(
                              "font-hud px-2.5 py-1 text-[9px] transition-colors",
                              i === activeIdx ? "bg-brand-accent text-brand-graphite" : "text-brand-bone/75 hover:text-brand-bone"
                            )}
                          >
                            {frame.productLabel || `View ${i + 1}`}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => openLightbox(item, activeIdx)}
                      className="font-hud absolute bottom-3 right-3 border border-white/20 bg-brand-graphite/85 px-2.5 py-1 text-[9px] text-brand-bone transition-colors hover:border-brand-accent hover:text-brand-accent"
                    >
                      Zoom +
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-5 md:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {productLabels.map((label) => (
                          <span key={label} className="font-hud bg-brand-graphite/10 px-2 py-0.5 text-[9px] text-brand-graphite">
                            {label}
                          </span>
                        ))}
                      </div>
                      <span className="font-hud text-[9px] text-brand-olive">Pre-order · 20% advance</span>
                    </div>

                    <h3 className="display mt-2.5 text-2xl leading-tight md:text-3xl">{item.title}</h3>

                    {(item.tags?.length ?? 0) > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {item.tags.map((tag) => {
                          const isSelected = activeTag === tag
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => selectTag(tag)}
                              className={clsx(
                                "font-hud px-2.5 py-1 text-[10px] transition-colors",
                                isSelected
                                  ? "bg-brand-graphite text-brand-accent"
                                  : "border border-brand-graphite/20 bg-white text-brand-graphite hover:border-brand-graphite hover:bg-brand-graphite hover:text-brand-accent"
                              )}
                            >
                              {formatCustomTag(tag)}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-brand-graphite/10 pt-5">
                      {refWaHref && (
                        <WhatsAppChatLink
                          href={refWaHref}
                          className="btn-outline h-10 flex-1 border-brand-graphite px-4 text-xs text-brand-graphite hover:bg-brand-graphite hover:text-brand-bone sm:flex-none"
                        >
                          <WhatsAppIcon size={15} /> Use as reference
                        </WhatsAppChatLink>
                      )}
                      {calculators.map((calc, ci) => (
                        <Link
                          key={calc.href}
                          href={calc.href}
                          className={clsx(
                            "font-hud inline-flex h-10 items-center gap-1.5 border px-3.5 text-[10px] transition-colors",
                            ci === 0
                              ? "border-brand-graphite bg-brand-graphite text-brand-accent hover:bg-brand-graphite-light"
                              : "border-brand-graphite/25 bg-white text-brand-graphite hover:border-brand-graphite"
                          )}
                        >
                          {calc.shortLabel} ({formatBdt(calc.baseBdt)}+) <ArrowIcon size={12} />
                        </Link>
                      ))}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : view === "plates" ? (
          <ol className="mt-12 space-y-16 md:space-y-24">
            {filtered.map((item, idx) => {
              const frames = resolveDesignMedia(item)
              const productLabels = designProductLabels(item)
              const calculators = customCalculatorsForDesign(item)
              const refWaHref = whatsappUrl(whatsappNumber, buildCustomDesignMessage({ referenceTitle: item.title }))
              const plateNumber = String(idx + 1).padStart(2, "0")

              return (
                <li
                  key={item.id}
                  className="grid gap-6 border-t border-brand-graphite/15 pt-10 md:pt-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-12"
                >
                  <div className={clsx("grid gap-3 md:gap-4", frames.length > 1 ? "grid-cols-2" : "grid-cols-1 max-w-xl")}>
                    {frames.map((frame, fIdx) => (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => openLightbox(item, fIdx)}
                        aria-label={`Inspect ${item.title}${frame.productLabel ? ` (${frame.productLabel})` : ""}`}
                        className="group relative block w-full overflow-hidden bg-brand-stone/50 text-left focus-visible:outline-offset-4"
                      >
                        <Picture
                          image={frame.image}
                          sizes={frames.length > 1 ? "(min-width: 1024px) 28vw, 45vw" : "(min-width: 1024px) 52vw, 92vw"}
                          className="block h-auto w-full transition-transform duration-700 ease-out-expo motion-reduce:transition-none group-hover:scale-[1.02]"
                        />
                        <span className="font-hud mt-2 flex items-center justify-between text-[10px] text-brand-olive">
                          <span>
                            {plateNumber}.{String.fromCharCode(65 + fIdx)} — {frame.productLabel || "View"}
                          </span>
                          <span className="opacity-0 transition-opacity group-hover:opacity-100">Inspect +</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col lg:sticky lg:top-28">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <span className="display text-5xl leading-none text-brand-graphite/15 md:text-6xl" aria-hidden>
                        {plateNumber}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {productLabels.map((label) => (
                          <span key={label} className="font-hud border border-brand-graphite/20 px-2.5 py-1 text-[10px] text-brand-graphite">
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <h3 className="display mt-5 text-3xl leading-[0.95] md:text-4xl">{item.title}</h3>

                    {(item.tags?.length ?? 0) > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {item.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => selectTag(tag)}
                            className="font-hud border border-brand-graphite/25 px-2.5 py-1 text-[10px] text-brand-graphite transition-colors hover:bg-brand-graphite hover:text-brand-accent"
                          >
                            {formatCustomTag(tag)}
                          </button>
                        ))}
                      </div>
                    )}

                    <dl className="mt-6 grid gap-3 border-t border-brand-graphite/10 pt-5 text-sm">
                      <div className="flex justify-between gap-4">
                        <dt className="font-hud text-[10px] text-brand-olive">Available on</dt>
                        <dd className="text-right font-medium text-brand-graphite">{productLabels.join(", ") || item.garmentType}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="font-hud text-[10px] text-brand-olive">Photos included</dt>
                        <dd className="text-right font-medium text-brand-graphite">{frames.length}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="font-hud text-[10px] text-brand-olive">Order type</dt>
                        <dd className="text-right font-medium text-brand-graphite">Pre-order · 20% base advance</dd>
                      </div>
                    </dl>

                    <div className="mt-8 flex flex-wrap gap-3">
                      {refWaHref && (
                        <WhatsAppChatLink
                          href={refWaHref}
                          className="btn-outline h-12 w-full border-brand-graphite text-brand-graphite hover:bg-brand-graphite hover:text-brand-bone sm:w-auto sm:px-7"
                        >
                          <WhatsAppIcon size={17} /> Use this as a reference
                        </WhatsAppChatLink>
                      )}
                      {calculators.map((calc) => (
                        <Link
                          key={calc.href}
                          href={calc.href}
                          className="font-hud inline-flex h-12 items-center gap-2 border border-brand-graphite/20 px-5 text-[11px] text-brand-graphite hover:border-brand-graphite"
                        >
                          {calc.shortLabel} ({formatBdt(calc.baseBdt)}+) <ArrowIcon size={14} />
                        </Link>
                      ))}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 md:gap-6">
            {filtered.map((item, idx) => {
              const frames = resolveDesignMedia(item)
              const refWaHref = whatsappUrl(whatsappNumber, buildCustomDesignMessage({ referenceTitle: item.title }))
              return (
                <article key={item.id} className="flex flex-col border-t border-brand-graphite/15 pt-4">
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => openLightbox(item, 0)}
                      className="group overflow-hidden bg-brand-stone/50 text-left"
                    >
                      <Picture
                        image={frames[0].image}
                        sizes="(min-width: 1024px) 22vw, 45vw"
                        className="block h-auto w-full transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.03]"
                      />
                    </button>
                  </div>
                  <p className="font-hud mt-3 text-[10px] text-brand-olive">
                    {String(idx + 1).padStart(2, "0")} {item.garmentType ? `· ${item.garmentType}` : ""}
                  </p>
                  <h3 className="display mt-1 text-lg leading-tight">{item.title}</h3>
                  {(item.tags?.length ?? 0) > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => selectTag(tag)}
                          className="font-hud bg-brand-stone px-2 py-0.5 text-[9px] text-brand-graphite hover:bg-brand-graphite hover:text-brand-accent"
                        >
                          {formatCustomTag(tag)}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-3">
                    {frames.length > 1 && (
                      <button
                        type="button"
                        onClick={() => openLightbox(item, 1)}
                        className="font-hud text-[10px] underline underline-offset-4 hover:text-brand-olive"
                      >
                        +{frames.length - 1} more view{frames.length > 2 ? "s" : ""}
                      </button>
                    )}
                    {refWaHref && (
                      <WhatsAppChatLink href={refWaHref} className="font-hud text-[10px] font-bold text-brand-graphite underline underline-offset-4">
                        Use reference
                      </WhatsAppChatLink>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {lightbox && <GalleryLightbox lightbox={lightbox} onClose={() => setLightbox(null)} />}
    </section>
  )
}

function GalleryLightbox({ lightbox, onClose }: { lightbox: LightboxState; onClose: () => void }) {
  const [index, setIndex] = useState(lightbox.index)
  const total = lightbox.frames.length

  const go = useCallback(
    (delta: number) => {
      if (total <= 1) return
      setIndex((i) => (i + delta + total) % total)
    },
    [total]
  )

  useEffect(() => {
    document.documentElement.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowRight") go(1)
      if (e.key === "ArrowLeft") go(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.documentElement.style.overflow = ""
      window.removeEventListener("keydown", onKey)
    }
  }, [go, onClose])

  const frame = lightbox.frames[index]
  const combinedTags = [...new Set([...lightbox.designTags, ...(frame.tags ?? [])])]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${lightbox.title} photo viewer`}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-brand-graphite-dark/95 p-4 backdrop-blur-sm"
    >
      <div className="relative flex max-h-[82svh] max-w-[94vw] items-center justify-center" onClick={(e) => e.stopPropagation()}>
        <Picture
          key={frame.id}
          image={frame.image}
          priority
          sizes="94vw"
          className="max-h-[80svh] w-auto max-w-[92vw] object-contain shadow-2xl"
        />
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo viewer"
        className="absolute right-4 top-4 bg-brand-graphite p-3 text-brand-bone transition-colors hover:text-brand-accent"
      >
        <CloseIcon />
      </button>

      <div onClick={(e) => e.stopPropagation()} className="mt-4 flex flex-col items-center gap-2 text-brand-bone">
        <div className="flex items-center gap-4">
          {total > 1 && (
            <button
              type="button"
              onClick={() => go(-1)}
              className="font-hud border border-white/20 px-3 py-1.5 text-[10px] hover:border-brand-accent hover:text-brand-accent"
            >
              Prev
            </button>
          )}
          <p className="font-hud text-[10px] text-brand-bone/80">
            {lightbox.title}
            {frame.productLabel ? ` · ${frame.productLabel}` : ""}
            {total > 1 ? ` · ${index + 1} / ${total}` : ""}
          </p>
          {total > 1 && (
            <button
              type="button"
              onClick={() => go(1)}
              className="font-hud border border-white/20 px-3 py-1.5 text-[10px] hover:border-brand-accent hover:text-brand-accent"
            >
              Next
            </button>
          )}
        </div>
        {combinedTags.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {combinedTags.map((tag) => (
              <span key={tag} className="font-hud bg-white/10 px-2 py-0.5 text-[9px] text-brand-accent">
                {formatCustomTag(tag)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
