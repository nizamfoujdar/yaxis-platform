import { useEffect } from 'react'
import { useReveal } from '../lib/useReveal'
import EnquiryForm from '../components/EnquiryForm'

const SECTIONS = [
  {
    q: 'Can I actually repatriate the sale proceeds out of India?',
    a: 'Generally yes. Under FEMA, an NRI can repatriate sale proceeds of up to USD 1 million per financial year (across all their assets in India, not per property), provided the property was acquired in accordance with FEMA rules in force at the time, all applicable taxes have been paid, and the funds route through an Authorised Dealer bank with the correct declarations. This limit and the exact conditions can change, so confirm the current figure with your bank or CA before you plan around it.',
  },
  {
    q: 'What tax gets deducted before I ever see the money?',
    a: 'When a buyer purchases property from an NRI seller, they are required under Section 195 to deduct TDS at source — at a materially higher rate than for a resident seller, and calculated differently depending on whether the gain is short-term or long-term. This is deducted before the proceeds ever reach you, which is why the number you agree on at signing is rarely the number that lands in your account. Tax rates and computation rules (including whether indexation benefit applies) have changed in recent budgets, so treat any specific percentage you hear as provisional until your CA confirms it for your transaction.',
  },
  {
    q: 'Is there a way to reduce how much gets deducted upfront?',
    a: 'Yes — if your actual tax liability is lower than the flat TDS rate would suggest (common when there’s a large cost-of-acquisition or indexation benefit), you can apply to the Income Tax Department for a Lower or NIL TDS Certificate under Section 197 (commonly referenced as a "Form 13" application) before the sale closes. Approval isn’t automatic and the application needs supporting computation — this is worth starting well before you have a buyer, not after.',
  },
  {
    q: 'What paperwork does this actually involve?',
    a: 'At minimum: a PAN card (mandatory — you cannot complete this without one), an NRE or NRO bank account to receive funds, the sale deed and original purchase documents, a capital gains computation from a CA, Form 15CA (and Form 15CB certified by a CA) filed before remittance, and — if you applied for one — your Lower/NIL TDS certificate. Your bank’s Authorised Dealer branch will ask for most of these again at the remittance stage, so keep digital copies of everything.',
  },
  {
    q: 'What does the process look like end to end?',
    a: 'Roughly: agree a sale price → buyer deducts TDS at the applicable rate and deposits it with the government → you receive the balance into your NRO account → your CA prepares the capital gains computation and Form 15CB → you (or your CA) file Form 15CA → you approach your bank’s Authorised Dealer branch with the full document set to remit funds abroad, within the annual repatriation limit. Each step has its own timeline — a CA experienced with NRI transactions is the difference between this taking weeks versus months.',
  },
]

export default function RepatriationGuide() {
  useReveal()
  useEffect(() => {
    document.title = 'FEMA, TDS & Repatriation Guide for NRI Property Sellers | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Guide · Exit & repatriation</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        Selling from abroad<em className="font-medium text-[var(--ink-3)]"> and getting your money home</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        FEMA and TDS rules for NRI property sales are genuinely more involved than for resident sellers — and they change with the budget cycle.
        This is a plain-English orientation to the moving parts, not tax or legal advice. Rules, rates and limits shown here can change; always confirm
        current figures with a chartered accountant before you act on them.
      </p>

      <section className="mt-20">
        <div className="sr space-y-6 max-w-4xl">
          {SECTIONS.map((s) => (
            <div key={s.q} className="border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pb-6">
              <div className="font-display text-xl mb-2">{s.q}</div>
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed">{s.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="sr mt-16 border border-[color-mix(in_srgb,var(--terra)_30%,transparent)] bg-[color-mix(in_srgb,var(--terra)_5%,transparent)] p-6 max-w-4xl">
        <p className="text-[12px] tracking-[0.2em] uppercase text-[var(--terra)] mb-2">Not tax or legal advice</p>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
          This page explains how the process generally works so you know what to expect and what to ask for — it is not a substitute for advice from
          a chartered accountant or lawyer familiar with your specific situation. FEMA limits and TDS rates in particular are revised periodically;
          treat every number above as a starting point for a conversation with a qualified professional, not a figure to plan a remittance around.
        </p>
      </section>

      <section className="mt-24 grid lg:grid-cols-2 gap-14">
        <div className="sr">
          <h2 className="font-display text-3xl mb-4">Already selling a Y-AXIS property?</h2>
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed">
            If you own a unit through Y-AXIS, file a repatriation assistance request from your client portal — an advisor picks it up and coordinates
            with your CA and bank directly, rather than leaving you to piece this together alone.
          </p>
        </div>
        <div className="sr">
          <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Not there yet</div>
          <h2 className="font-display text-2xl mb-6">Talk to an advisor before you sign anything</h2>
          <EnquiryForm source="repatriation_guide" defaultInterest="concierge" />
        </div>
      </section>
    </main>
  )
}
