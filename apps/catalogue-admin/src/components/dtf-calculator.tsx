"use client"

import { useMemo, useState } from "react"
import { clsx } from "clsx"
import {
  clampDimension,
  CUSTOM_GARMENTS,
  CUSTOM_HOODIE_CONFIG,
  CUSTOM_PLACEMENT_IDS,
  CUSTOM_PLACEMENTS,
  CUSTOM_SIZE_PRESETS,
  CUSTOM_TEE_CONFIG,
  formatBdt,
  formatBdtPlain,
  formatDimension,
  isPresetAllowedForPlacement,
  roundToNearest5,
  type CustomPlacementId,
  type CustomPresetId,
  type DeliveryZone,
} from "@dtc/catalogue-core"
import { Badge, Button, Card, Field, Select, TextInput } from "./ui"

interface PlacementDraft {
  enabled: boolean
  preset: CustomPresetId
  widthIn: number
  heightIn: number
}

type PlacementsState = Record<CustomPlacementId, PlacementDraft>

const BASE_PRESETS = [
  {
    id: CUSTOM_TEE_CONFIG.customProductSlug,
    label: "Drop-Shoulder Tee",
    basePriceBdt: CUSTOM_TEE_CONFIG.customBasePriceBdt,
    hint: "240+ GSM Rib Fabric",
  },
  {
    id: CUSTOM_HOODIE_CONFIG.customProductSlug,
    label: "Heavyweight Hoodie",
    basePriceBdt: CUSTOM_HOODIE_CONFIG.customBasePriceBdt,
    hint: "380+ GSM Fleece",
  },
  {
    id: "custom-blank",
    label: "Custom blank",
    basePriceBdt: CUSTOM_GARMENTS[CUSTOM_TEE_CONFIG.customProductSlug].customBasePriceBdt,
    hint: "Manual base cost",
  },
] as const

const RATE_PRESETS = [
  { label: `Sheet base (${CUSTOM_HOODIE_CONFIG.DTF_RATE_PER_SQ_IN.toFixed(3)})`, rate: CUSTOM_HOODIE_CONFIG.DTF_RATE_PER_SQ_IN },
  { label: "Waste buffer (0.55)", rate: 0.55 },
  { label: "High margin (0.60)", rate: 0.6 },
] as const

function initialPlacements(): PlacementsState {
  return {
    front: { enabled: false, preset: "4x4", widthIn: 4, heightIn: 4 },
    back: { enabled: true, preset: "14x10", widthIn: 14, heightIn: 10 },
    left_sleeve: { enabled: false, preset: "4x4", widthIn: 4, heightIn: 4 },
    right_sleeve: { enabled: false, preset: "4x4", widthIn: 4, heightIn: 4 },
  }
}

/**
 * Internal AFK THEORY DTF pricing quote calculator for admin staff.
 * Defaults match packages/catalogue-core constants (Tee ৳580, Hoodie ৳870,
 * 39"×22.5" ৳350 sheet rate, ৳20 min fee, nearest-5 rounding).
 */
export function DtfCalculator({ deliveryZones }: { deliveryZones: DeliveryZone[] }) {
  const [garmentPresetId, setGarmentPresetId] = useState<string>(CUSTOM_TEE_CONFIG.customProductSlug)
  const [customBasePrice, setCustomBasePrice] = useState<number>(CUSTOM_TEE_CONFIG.customBasePriceBdt)
  const [ratePerSqIn, setRatePerSqIn] = useState<number>(CUSTOM_HOODIE_CONFIG.DTF_RATE_PER_SQ_IN)
  const [minPrintFee, setMinPrintFee] = useState<number>(CUSTOM_HOODIE_CONFIG.MIN_PRINT_FEE)
  const [extraFeeBdt, setExtraFeeBdt] = useState<number>(0)
  const [placements, setPlacements] = useState<PlacementsState>(initialPlacements)
  const [quantity, setQuantity] = useState<number>(1)
  const [designTitle, setDesignTitle] = useState<string>("")
  const [zoneIndex, setZoneIndex] = useState<string>(deliveryZones.length ? "0" : "")
  const [copied, setCopied] = useState(false)

  const selectGarment = (id: string) => {
    setGarmentPresetId(id)
    const found = BASE_PRESETS.find((p) => p.id === id)
    if (found && id !== "custom-blank") {
      setCustomBasePrice(found.basePriceBdt)
    }
  }

  const togglePlacement = (id: CustomPlacementId) => {
    setPlacements((prev) => ({
      ...prev,
      [id]: { ...prev[id], enabled: !prev[id].enabled },
    }))
  }

  const selectPreset = (id: CustomPlacementId, presetId: CustomPresetId) => {
    if (presetId === "custom") {
      setPlacements((prev) => ({ ...prev, [id]: { ...prev[id], preset: "custom" } }))
      return
    }
    const found = CUSTOM_SIZE_PRESETS.find((p) => p.id === presetId)
    if (!found || !isPresetAllowedForPlacement(found, id)) return
    setPlacements((prev) => ({
      ...prev,
      [id]: { ...prev[id], preset: presetId, widthIn: found.widthIn, heightIn: found.heightIn },
    }))
  }

  const updateDimension = (id: CustomPlacementId, axis: "widthIn" | "heightIn", raw: string) => {
    const num = Number(raw)
    if (!Number.isFinite(num)) return
    const def = CUSTOM_PLACEMENTS[id]
    const max = axis === "widthIn" ? def.maxWidthIn : def.maxHeightIn
    const clamped = clampDimension(num, max)
    setPlacements((prev) => ({
      ...prev,
      [id]: { ...prev[id], preset: "custom", [axis]: clamped },
    }))
  }

  const breakdown = useMemo(() => {
    const safeBase = Math.max(0, Math.round(Number(customBasePrice) || 0))
    const safeRate = Math.max(0, Number(ratePerSqIn) || 0)
    const safeMin = Math.max(0, Math.round(Number(minPrintFee) || 0))
    const safeExtra = Math.max(0, Math.round(Number(extraFeeBdt) || 0))

    const items = CUSTOM_PLACEMENT_IDS.filter((id) => placements[id].enabled).map((id) => {
      const def = CUSTOM_PLACEMENTS[id]
      const draft = placements[id]
      const w = clampDimension(draft.widthIn, def.maxWidthIn)
      const h = clampDimension(draft.heightIn, def.maxHeightIn)
      const areaSqIn = Number((w * h).toFixed(2))
      const rawPrintBdt = areaSqIn * safeRate
      const priceBdt = roundToNearest5(Math.max(safeMin, rawPrintBdt))
      return { id, label: def.breakdownLabel, widthIn: w, heightIn: h, areaSqIn, rawPrintBdt, priceBdt }
    })

    const printSubtotalBdt = items.reduce((sum, item) => sum + item.priceBdt, 0)
    const unitPriceBdt = safeBase + printSubtotalBdt + safeExtra
    const subtotalBdt = unitPriceBdt * quantity
    const selectedZone = zoneIndex !== "" ? (deliveryZones[Number(zoneIndex)] ?? null) : null
    const deliveryFeeBdt = selectedZone?.feeBdt ?? 0
    const grandTotalBdt = subtotalBdt + deliveryFeeBdt
    const advanceBdt = Math.round(safeBase * 0.2) * quantity
    const balanceCodBdt = grandTotalBdt - advanceBdt

    return {
      basePriceBdt: safeBase,
      extraFeeBdt: safeExtra,
      items,
      printSubtotalBdt,
      unitPriceBdt,
      subtotalBdt,
      selectedZone,
      deliveryFeeBdt,
      grandTotalBdt,
      advanceBdt,
      balanceCodBdt,
    }
  }, [customBasePrice, deliveryZones, extraFeeBdt, minPrintFee, placements, quantity, ratePerSqIn, zoneIndex])

  const selectedPreset = BASE_PRESETS.find((p) => p.id === garmentPresetId) ?? BASE_PRESETS[0]

  const quoteText = useMemo(() => {
    const lines = [
      `AFK THEORY Custom DTF Quote${designTitle.trim() ? ` — ${designTitle.trim()}` : ""}`,
      `Garment: ${selectedPreset.label} (${formatBdtPlain(breakdown.basePriceBdt)} base)`,
      ...breakdown.items.map(
        (item) => `- ${item.label} (${formatDimension(item.widthIn)}" x ${formatDimension(item.heightIn)}"): +${formatBdtPlain(item.priceBdt)}`
      ),
      ...(breakdown.extraFeeBdt > 0 ? [`- Pressing/extras: +${formatBdtPlain(breakdown.extraFeeBdt)}`] : []),
      `Unit price: ${formatBdtPlain(breakdown.unitPriceBdt)}`,
      `Quantity: ${quantity} -> Subtotal: ${formatBdtPlain(breakdown.subtotalBdt)}`,
      ...(breakdown.selectedZone
        ? [
            `Delivery (${breakdown.selectedZone.name}): ${formatBdtPlain(breakdown.deliveryFeeBdt)}`,
            `Total payable: ${formatBdtPlain(breakdown.grandTotalBdt)}`,
          ]
        : []),
      `20% base pre-order advance: ${formatBdtPlain(breakdown.advanceBdt)}`,
      `Cash on delivery balance: ${formatBdtPlain(breakdown.balanceCodBdt)}`,
    ]
    return lines.join("\n")
  }, [breakdown, designTitle, quantity, selectedPreset.label])

  const copyQuote = async () => {
    try {
      await navigator.clipboard.writeText(quoteText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const resetDefaults = () => {
    setGarmentPresetId(CUSTOM_TEE_CONFIG.customProductSlug)
    setCustomBasePrice(CUSTOM_TEE_CONFIG.customBasePriceBdt)
    setRatePerSqIn(CUSTOM_HOODIE_CONFIG.DTF_RATE_PER_SQ_IN)
    setMinPrintFee(CUSTOM_HOODIE_CONFIG.MIN_PRINT_FEE)
    setExtraFeeBdt(0)
    setPlacements(initialPlacements())
    setQuantity(1)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
      <div className="space-y-6">
        <Card
          title="1. Garment base & print rates"
          actions={
            <Button type="button" variant="ghost" onClick={resetDefaults}>
              Reset defaults
            </Button>
          }
        >
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-muted">Base blank</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {BASE_PRESETS.map((preset) => {
                  const active = garmentPresetId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectGarment(preset.id)}
                      aria-pressed={active}
                      className={clsx(
                        "flex flex-col items-start rounded-base border p-3 text-left transition-colors",
                        active ? "border-brand-graphite bg-brand-graphite text-brand-bone" : "border-brand-border bg-white hover:border-brand-graphite"
                      )}
                    >
                      <span className="text-sm font-bold">{preset.label}</span>
                      <span className={clsx("mt-0.5 font-mono text-xs", active ? "text-brand-accent" : "text-brand-muted")}>
                        {preset.id === "custom-blank" ? "Set custom BDT" : `${formatBdt(preset.basePriceBdt)} base`}
                      </span>
                      <span className={clsx("mt-0.5 text-[11px]", active ? "text-brand-bone/70" : "text-brand-muted")}>{preset.hint}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Base price (BDT)" hint={`Tee ${CUSTOM_TEE_CONFIG.customBasePriceBdt} · Hoodie ${CUSTOM_HOODIE_CONFIG.customBasePriceBdt}`}>
                <TextInput
                  type="number"
                  min={0}
                  step={10}
                  value={customBasePrice}
                  onChange={(e) => {
                    setGarmentPresetId("custom-blank")
                    setCustomBasePrice(Number(e.target.value))
                  }}
                />
              </Field>
              <Field label="Min print fee (BDT)" hint="Floor per active placement (default ৳20)">
                <TextInput type="number" min={0} step={5} value={minPrintFee} onChange={(e) => setMinPrintFee(Number(e.target.value))} />
              </Field>
              <Field label="Extra fee / unit (BDT)" hint="Optional packaging or specialty vinyl add-on">
                <TextInput type="number" min={0} step={5} value={extraFeeBdt} onChange={(e) => setExtraFeeBdt(Number(e.target.value))} />
              </Field>
            </div>

            <div className="space-y-2 border-t border-brand-border pt-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="DTF rate (BDT / sq in)" hint='Sheet default: ৳350 / (39" × 22.5") ≈ 0.3989'>
                  <TextInput
                    type="number"
                    min={0}
                    step={0.01}
                    value={Number(ratePerSqIn.toFixed(4))}
                    onChange={(e) => setRatePerSqIn(Number(e.target.value))}
                  />
                </Field>
                <Field label="Quote title / order note (optional)" hint="Included when copying quote for WhatsApp">
                  <TextInput
                    value={designTitle}
                    onChange={(e) => setDesignTitle(e.target.value)}
                    placeholder="Cyclops Optic Blast — L Maroon"
                    maxLength={100}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">Rate presets:</span>
                {RATE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setRatePerSqIn(preset.rate)}
                    className={clsx(
                      "rounded-pill border px-2.5 py-0.5 font-mono text-[11px] transition-colors",
                      Math.abs(ratePerSqIn - preset.rate) < 0.001
                        ? "border-brand-graphite bg-brand-graphite text-brand-accent"
                        : "border-brand-border bg-white text-brand-graphite hover:border-brand-graphite"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card title="2. Print placements & dimensions" actions={<Badge tone="live">{breakdown.items.length} active</Badge>}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CUSTOM_PLACEMENT_IDS.map((id) => {
                const def = CUSTOM_PLACEMENTS[id]
                const active = placements[id].enabled
                const priced = breakdown.items.find((p) => p.id === id)
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => togglePlacement(id)}
                    aria-pressed={active}
                    className={clsx(
                      "flex flex-col items-start rounded-base border p-3 text-left transition-colors",
                      active ? "border-brand-graphite bg-brand-graphite text-brand-bone" : "border-brand-border bg-white hover:border-brand-graphite"
                    )}
                  >
                    <span className="text-xs font-bold uppercase tracking-wider">{def.label}</span>
                    <span className={clsx("mt-1 font-mono text-xs", active ? "text-brand-accent" : "text-brand-muted")}>
                      {active && priced ? `+${formatBdt(priced.priceBdt)}` : `Max ${def.maxWidthIn}" × ${def.maxHeightIn}"`}
                    </span>
                  </button>
                )
              })}
            </div>

            {CUSTOM_PLACEMENT_IDS.filter((id) => placements[id].enabled).map((id) => {
              const def = CUSTOM_PLACEMENTS[id]
              const draft = placements[id]
              const priced = breakdown.items.find((p) => p.id === id)!
              return (
                <div key={id} className="space-y-3 rounded-base border border-brand-border bg-brand-bone p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{def.breakdownLabel}</p>
                      <p className="font-mono text-[11px] text-brand-muted">
                        {priced.areaSqIn} sq in · raw ৳{priced.rawPrintBdt.toFixed(1)} → nearest-5 {formatBdt(priced.priceBdt)}
                      </p>
                    </div>
                    <Badge tone="live">+{formatBdt(priced.priceBdt)}</Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_SIZE_PRESETS.map((preset) => {
                      const allowed = isPresetAllowedForPlacement(preset, id)
                      const selected = draft.preset === preset.id
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={!allowed}
                          onClick={() => selectPreset(id, preset.id)}
                          aria-pressed={selected}
                          className={clsx(
                            "rounded-pill border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
                            selected
                              ? "border-brand-graphite bg-brand-graphite text-brand-accent"
                              : "border-brand-border bg-white text-brand-graphite hover:border-brand-graphite",
                            !allowed && "cursor-not-allowed opacity-35 line-through"
                          )}
                        >
                          {preset.label}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => selectPreset(id, "custom")}
                      aria-pressed={draft.preset === "custom"}
                      className={clsx(
                        "rounded-pill border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
                        draft.preset === "custom"
                          ? "border-brand-graphite bg-brand-graphite text-brand-accent"
                          : "border-brand-border bg-white text-brand-graphite hover:border-brand-graphite"
                      )}
                    >
                      Custom
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={`Width (in · max ${def.maxWidthIn}")`}>
                      <TextInput
                        type="number"
                        min={CUSTOM_HOODIE_CONFIG.minDimensionIn}
                        max={def.maxWidthIn}
                        step={CUSTOM_HOODIE_CONFIG.dimensionStepIn}
                        value={draft.widthIn}
                        onChange={(e) => updateDimension(id, "widthIn", e.target.value)}
                      />
                    </Field>
                    <Field label={`Height (in · max ${def.maxHeightIn}")`}>
                      <TextInput
                        type="number"
                        min={CUSTOM_HOODIE_CONFIG.minDimensionIn}
                        max={def.maxHeightIn}
                        step={CUSTOM_HOODIE_CONFIG.dimensionStepIn}
                        value={draft.heightIn}
                        onChange={(e) => updateDimension(id, "heightIn", e.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        <Card
          title="3. Quote & pre-order breakdown"
          actions={
            <Button type="button" onClick={copyQuote}>
              {copied ? "Copied quote" : "Copy WhatsApp quote"}
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Quantity">
                <TextInput
                  type="number"
                  min={1}
                  max={500}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                />
              </Field>
              <Field label="Delivery zone">
                <Select value={zoneIndex} onChange={(e) => setZoneIndex(e.target.value)}>
                  <option value="">No delivery included</option>
                  {deliveryZones.map((zone, idx) => (
                    <option key={zone.name} value={String(idx)}>
                      {zone.name} ({formatBdt(zone.feeBdt)})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <dl className="space-y-2 border-t border-brand-border pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-brand-muted">Base ({selectedPreset.label})</dt>
                <dd className="font-mono font-semibold">{formatBdt(breakdown.basePriceBdt)}</dd>
              </div>
              {breakdown.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4">
                  <dt className="text-brand-muted">
                    {item.label} ({formatDimension(item.widthIn)}&quot; × {formatDimension(item.heightIn)}&quot;)
                  </dt>
                  <dd className="font-mono font-semibold">+{formatBdt(item.priceBdt)}</dd>
                </div>
              ))}
              {breakdown.extraFeeBdt > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-brand-muted">Extra fee</dt>
                  <dd className="font-mono font-semibold">+{formatBdt(breakdown.extraFeeBdt)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-brand-border pt-2">
                <dt className="font-semibold">Unit price</dt>
                <dd className="font-mono font-bold">{formatBdt(breakdown.unitPriceBdt)}</dd>
              </div>
              {quantity > 1 && (
                <div className="flex justify-between gap-4 text-brand-muted">
                  <dt>Subtotal ({quantity} pcs)</dt>
                  <dd className="font-mono font-semibold">{formatBdt(breakdown.subtotalBdt)}</dd>
                </div>
              )}
              {breakdown.selectedZone && (
                <div className="flex justify-between gap-4 text-brand-muted">
                  <dt>Delivery ({breakdown.selectedZone.name})</dt>
                  <dd className="font-mono font-semibold">+{formatBdt(breakdown.deliveryFeeBdt)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-brand-border pt-3">
                <dt className="font-display text-lg font-bold uppercase">Total payable</dt>
                <dd className="font-display text-3xl font-bold">{formatBdt(breakdown.grandTotalBdt)}</dd>
              </div>
            </dl>

            <div className="grid grid-cols-2 gap-3 rounded-base bg-brand-graphite p-3.5 text-brand-bone">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-brand-accent">20% base advance</p>
                <p className="mt-1 font-display text-xl font-bold">{formatBdt(breakdown.advanceBdt)}</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-brand-bone/65">Balance on COD</p>
                <p className="mt-1 font-display text-xl font-bold">{formatBdt(breakdown.balanceCodBdt)}</p>
              </div>
            </div>

            <div className="rounded-base border border-brand-border bg-brand-bone p-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">WhatsApp quote preview</p>
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-brand-graphite">{quoteText}</pre>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
