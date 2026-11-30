"use client"

import { Link } from "next-view-transitions"
import { useMemo, useState } from "react"
import { clsx } from "clsx"
import {
  collectCustomDesignTags,
  CUSTOM_HOODIE_CONFIG,
  CUSTOM_TEE_CONFIG,
  formatBdt,
  formatCustomTag,
  type CatalogueCustomDesign,
  type SiteSettings,
} from "@dtc/catalogue-core"
import { WhatsAppChatLink } from "@/components/custom/whatsapp-chat-link"
import { Reveal } from "@/components/motion/reveal"
import { ArrowIcon, WhatsAppIcon } from "@/components/ui/icons"
import { Picture } from "@/components/ui/picture"
import {
  collectGarmentFacets,
  customCalculatorsForDesign,
  designProductLabels,
  filterCustomDesigns,
  resolveDesignMedia,
} from "@/lib/custom-gallery"
import { buildCustomDesignMessage, whatsappUrl } from "@/lib/order-message"

/**
 * Homepage Custom Print Studio showcase section: interactive @tag & product filters,
 * multi-product photo switcher per design, WhatsApp references, and DTF calculators.
 */
export function CustomShowcase({
  designs,
  settings,
}: {
  designs: CatalogueCustomDesign[]
  settings: SiteSettings
}) {
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [selectedGarment, setSelectedGarment] = useState<string | null>(null)
  const [mediaIdxMap, setMediaIdxMap] = useState<Record<string, number>>({})

  const tags = useMemo(() => collectCustomDesignTags(designs), [designs])
  const garments = useMemo(() => collectGarmentFacets(designs), [designs])
  const visible = useMemo(
    () => filterCustomDesigns(designs, { tag: selectedTag, garment: selectedGarment }).slice(0, 6),
    [designs, selectedGarment, selectedTag]
  )

  const generalWaHref = whatsappUrl(settings.whatsappNumber, buildCustomDesignMessage())
  const filteredGalleryHref = selectedTag ? `/custom-design/?tag=${encodeURIComponent(selectedTag)}` : "/custom-design/"

  return (
    <section
      id="custom-studio"
      aria-labelledby="home-custom-title"
      className="grain relative overflow-hidden border-t border-white/10 bg-brand-void py-20 text-brand-bone md:py-28"
    >
      <div className="relative z-10 mx-auto max-w-editorial px-5 md:px-10">
        <Reveal>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="font-hud text-[11px] text-brand-accent">Custom DTF Studio · 20% Pre-Order</p>
              <h2 id="home-custom-title" className="display mt-3 text-5xl md:text-7xl">
                Custom drops &amp; 1-of-1s
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-brand-bone/75 md:text-base">
                Any artwork can be printed across our 240+ GSM drop-shoulder tees and 380+ GSM fleece hoodies. Filter by{" "}
                <span className="font-semibold text-brand-accent">@tag</span> or garment, switch product mockups, or price your own cut instantly.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
              <Link href={filteredGalleryHref} className="btn-signal h-12 px-6 text-xs">
                Open custom gallery <ArrowIcon size={15} />
              </Link>
            </div>
          </div>
        </Reveal>

        {designs.length > 0 && (
          <>
            {(tags.length > 0 || garments.length > 1) && (
              <div className="mt-8 flex flex-wrap items-center gap-2 border-y border-white/10 py-4" role="region" aria-label="Filter custom work">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTag(null)
                    setSelectedGarment(null)
                  }}
                  aria-pressed={!selectedTag && !selectedGarment}
                  className={clsx(
                    "font-hud px-3 py-1.5 text-[10px] transition-colors",
                    !selectedTag && !selectedGarment
                      ? "bg-brand-accent text-brand-graphite"
                      : "border border-white/20 text-brand-bone/75 hover:border-brand-accent hover:text-brand-accent"
                  )}
                >
                  All ({designs.length})
                </button>
                {tags.map((t) => {
                  const active = selectedTag === t.tag
                  return (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => setSelectedTag(active ? null : t.tag)}
                      aria-pressed={active}
                      className={clsx(
                        "font-hud inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] transition-colors",
                        active
                          ? "bg-brand-accent text-brand-graphite"
                          : "border border-brand-accent/35 bg-brand-accent/10 text-brand-accent hover:border-brand-accent hover:bg-brand-accent hover:text-brand-graphite"
                      )}
                    >
                      <span>{t.label}</span>
                      <span className="text-[9px] opacity-75">{t.count}</span>
                    </button>
                  )
                })}
                {garments.length > 1 &&
                  garments.map((g) => {
                    const active = selectedGarment === g.key
                    return (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => setSelectedGarment(active ? null : g.key)}
                        aria-pressed={active}
                        className={clsx(
                          "font-hud px-3 py-1.5 text-[10px] transition-colors",
                          active
                            ? "bg-brand-bone text-brand-graphite"
                            : "border border-white/15 text-brand-bone/70 hover:border-white/40 hover:text-brand-bone"
                        )}
                      >
                        {g.label}
                      </button>
                    )
                  })}
              </div>
            )}

            <div className={clsx("mt-8 grid gap-6", visible.length === 2 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3")}>
              {visible.map((item, idx) => {
                const frames = resolveDesignMedia(item)
                const activeIdx = Math.min(mediaIdxMap[item.id] ?? 0, frames.length - 1)
                const activeFrame = frames[activeIdx] ?? frames[0]
                const productLabels = designProductLabels(item)
                const calculators = customCalculatorsForDesign(item, activeFrame?.productLabel)
                const refLabel = activeFrame?.productLabel ? `${item.title} (${activeFrame.productLabel})` : item.title
                const refWaHref = whatsappUrl(settings.whatsappNumber, buildCustomDesignMessage({ referenceTitle: refLabel }))

                return (
                  <article
                    key={item.id}
                    className="group flex flex-col border border-white/15 bg-brand-graphite transition-colors hover:border-brand-accent/60"
                  >
                    <div className="relative flex aspect-[4/4.2] w-full items-center justify-center overflow-hidden bg-brand-graphite-dark p-4">
                      <Link href="/custom-design/" className="flex h-full w-full items-center justify-center" aria-label={`View ${item.title} in custom gallery`}>
                        <Picture
                          image={activeFrame.image}
                          sizes="(min-width: 1024px) 42vw, 92vw"
                          className="max-h-full w-auto max-w-full object-contain transition-transform duration-700 ease-out-expo motion-reduce:transition-none group-hover:scale-[1.02]"
                        />
                      </Link>
                      <span className="font-hud pointer-events-none absolute left-3 top-3 bg-brand-void/85 px-2 py-1 text-[10px] text-brand-bone/85">
                        {String(idx + 1).padStart(2, "0")}
                        {frames.length > 1 ? ` · ${activeIdx + 1}/${frames.length}` : ""}
                      </span>
                      {frames.length > 1 && (
                        <div className="absolute bottom-3 left-3 z-10 flex max-w-[90%] flex-wrap gap-0.5 border border-white/20 bg-brand-void/90 p-0.5 backdrop-blur">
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
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      {productLabels.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {productLabels.map((label) => (
                            <span key={label} className="font-hud bg-white/10 px-2 py-0.5 text-[9px] text-brand-bone/75">
                              {label}
                            </span>
                          ))}
                        </div>
                      )}
                      <h3 className="display mt-2 text-2xl leading-tight text-brand-bone">{item.title}</h3>

                      {(item.tags?.length ?? 0) > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {item.tags.map((tag) => (
                            <Link
                              key={tag}
                              href={`/custom-design/?tag=${encodeURIComponent(tag)}`}
                              className="font-hud border border-brand-accent/35 bg-brand-accent/10 px-2 py-0.5 text-[9px] text-brand-accent transition-colors hover:bg-brand-accent hover:text-brand-graphite"
                            >
                              {formatCustomTag(tag)}
                            </Link>
                          ))}
                        </div>
                      )}

                      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/10 pt-4">
                        {refWaHref && (
                          <WhatsAppChatLink
                            href={refWaHref}
                            className="font-hud inline-flex items-center gap-1.5 text-[10px] text-brand-accent underline-offset-4 hover:underline"
                          >
                            <WhatsAppIcon size={14} /> Use reference
                          </WhatsAppChatLink>
                        )}
                        <div className="ml-auto flex flex-wrap items-center gap-3">
                          {calculators.map((calc) => (
                            <Link
                              key={calc.href}
                              href={calc.href}
                              className="font-hud inline-flex items-center gap-1 text-[10px] text-brand-bone/80 hover:text-brand-accent"
                            >
                              {calc.shortLabel} ({formatBdt(calc.baseBdt)}+) <ArrowIcon size={12} />
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}

        {/* Quick DTF Studio & Calculator Strip */}
        <div className="mt-10 grid gap-px border border-white/15 bg-white/15 md:grid-cols-3">
          <Link
            href={CUSTOM_TEE_CONFIG.route}
            className="group flex flex-col justify-between bg-brand-graphite p-5 transition-colors hover:bg-brand-graphite-dark"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-hud text-[10px] text-brand-accent">240+ GSM Rib Tee</span>
              <ArrowIcon size={14} className="text-brand-bone/50 transition-transform group-hover:translate-x-1 group-hover:text-brand-accent" />
            </div>
            <p className="display mt-2 text-2xl">Custom DTF Tee</p>
            <p className="mt-1 text-xs text-brand-bone/70">Base {formatBdt(CUSTOM_TEE_CONFIG.customBasePriceBdt)} + live placement pricing</p>
          </Link>

          <Link
            href={CUSTOM_HOODIE_CONFIG.route}
            className="group flex flex-col justify-between bg-brand-graphite p-5 transition-colors hover:bg-brand-graphite-dark"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-hud text-[10px] text-brand-accent">380+ GSM Fleece</span>
              <ArrowIcon size={14} className="text-brand-bone/50 transition-transform group-hover:translate-x-1 group-hover:text-brand-accent" />
            </div>
            <p className="display mt-2 text-2xl">Custom DTF Hoodie</p>
            <p className="mt-1 text-xs text-brand-bone/70">Base {formatBdt(CUSTOM_HOODIE_CONFIG.customBasePriceBdt)} + live placement pricing</p>
          </Link>

          {generalWaHref ? (
            <WhatsAppChatLink
              href={generalWaHref}
              className="group flex flex-col justify-between bg-brand-graphite p-5 transition-colors hover:bg-brand-graphite-dark"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-hud text-[10px] text-brand-accent">Send artwork directly</span>
                <WhatsAppIcon size={16} className="text-brand-accent" />
              </div>
              <p className="display mt-2 text-2xl">WhatsApp Pre-Order</p>
              <p className="mt-1 text-xs text-brand-bone/70">20% base advance after sizing &amp; print confirmation</p>
            </WhatsAppChatLink>
          ) : (
            <Link
              href="/custom-design/"
              className="group flex flex-col justify-between bg-brand-graphite p-5 transition-colors hover:bg-brand-graphite-dark"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-hud text-[10px] text-brand-accent">Pre-order workflow</span>
                <ArrowIcon size={14} className="text-brand-bone/50 transition-transform group-hover:translate-x-1 group-hover:text-brand-accent" />
              </div>
              <p className="display mt-2 text-2xl">See How It Works</p>
              <p className="mt-1 text-xs text-brand-bone/70">Inspect real custom pieces and 20% advance rules</p>
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
