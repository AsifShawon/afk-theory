import { formatBdt, type SiteSettings } from "@dtc/catalogue-core"
import { MessengerIcon, WhatsAppIcon } from "@/components/ui/icons"
import { Reveal } from "@/components/motion/reveal"
import { CHECKOUT_ENABLED } from "@/lib/checkout"

const CHAT_STEPS = [
  {
    title: "Pick your size",
    body: "Choose the color, size and quantity on any product. Add more than one piece to your order list if you like.",
  },
  {
    title: "Send one message",
    body: "Tap WhatsApp or Messenger. Your order is written for you. Add your name, phone and address, then send.",
  },
  {
    title: "Pay on delivery",
    body: "We confirm in the chat and ship it. Pay the courier in cash when the parcel reaches you.",
  },
]

const CHECKOUT_STEPS = [
  {
    title: "Pick your size",
    body: "Choose the color, size and quantity on any product and add it to your cart.",
  },
  {
    title: "Check out in a minute",
    body: "Your name, phone and address. No account, no card. Prefer chat? Send the cart on WhatsApp instead.",
  },
  {
    title: "Pay on delivery",
    body: "We call to confirm and ship it. Pay the courier in cash when the parcel reaches you.",
  },
]

const STEPS = CHECKOUT_ENABLED ? CHECKOUT_STEPS : CHAT_STEPS

export function HowToOrder({ settings }: { settings: SiteSettings }) {
  return (
    <section id="how-to-order" aria-labelledby="how-title" className="bg-brand-bone py-24 text-brand-graphite md:py-32">
      <div className="mx-auto max-w-editorial px-5 md:px-10">
        <Reveal>
          <p className="font-hud text-[11px] text-brand-olive">{CHECKOUT_ENABLED ? "No account. No card. Cash on delivery." : "No account. No card. No checkout."}</p>
          <h2 id="how-title" className="display mt-3 text-6xl md:text-8xl">
            How to order
          </h2>
        </Reveal>

        <ol className="mt-14 grid gap-px bg-brand-graphite/15 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <Reveal as="li" key={step.title} delay={i * 0.08} className="flex flex-col bg-brand-bone p-6 md:p-8">
              <span className="display text-7xl text-brand-graphite/15 md:text-8xl" aria-hidden>
                {i + 1}
              </span>
              <h3 className="display mt-6 text-2xl">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="mt-3 text-brand-olive">{step.body}</p>
              {i === 1 && !CHECKOUT_ENABLED && (
                <div className="mt-5 flex gap-3 text-brand-graphite" aria-hidden>
                  <WhatsAppIcon size={22} />
                  <MessengerIcon size={22} />
                </div>
              )}
            </Reveal>
          ))}
        </ol>

        {settings.deliveryZones.length > 0 && (
          <Reveal className="mt-20">
            <div className="flex flex-col gap-2 md:flex-row md:items-baseline md:justify-between">
              <h3 className="font-hud text-[11px] text-brand-olive">Delivery timeline &amp; charges</h3>
              <p className="text-xs text-brand-olive">
                Printed &amp; heat-cured fresh to order before dispatch — please allow full delivery window after confirmation.
              </p>
            </div>
            <table className="mt-4 w-full border-collapse text-left">
              <thead className="sr-only">
                <tr>
                  <th>Zone</th>
                  <th>Areas</th>
                  <th>Delivery time</th>
                  <th>Charge</th>
                </tr>
              </thead>
              <tbody>
                {settings.deliveryZones.map((zone) => (
                  <tr key={zone.name} className="border-t border-brand-graphite/15 align-top">
                    <th scope="row" className="py-5 pr-4 text-left">
                      <span className="display block text-xl md:text-2xl">{zone.name}</span>
                      {zone.area && <span className="mt-1 block text-xs font-normal text-brand-olive md:hidden">{zone.area}</span>}
                    </th>
                    <td className="hidden py-5 pr-4 text-sm text-brand-olive md:table-cell">{zone.area}</td>
                    <td className="font-hud py-5 pr-4 text-[11px] text-brand-graphite">{zone.eta}</td>
                    <td className="font-hud py-5 text-right text-base tracking-normal">{formatBdt(zone.feeBdt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        )}
      </div>
    </section>
  )
}
