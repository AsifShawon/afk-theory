import { DtfCalculator } from "@/components/dtf-calculator"
import { DbError } from "@/components/db-error"
import { loadSettings } from "@/lib/data"

export default async function DtfCalculatorPage() {
  let settings
  try {
    settings = (await loadSettings()).settings
  } catch (err) {
    return <DbError error={err} />
  }

  return (
    <div className="mx-auto max-w-content space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase tracking-tight">DTF calculator</h1>
          <p className="mt-1 text-sm text-brand-muted">
            Internal pricing tool for custom Tee (৳580 base) and Hoodie (৳870 base) orders, pre-order 20% advance, and WhatsApp quotes.
          </p>
        </div>
      </div>
      <DtfCalculator deliveryZones={settings.deliveryZones} />
    </div>
  )
}
