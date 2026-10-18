import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReveal } from '../lib/useReveal'
import { fetchResaleListings, submitResaleEnquiry, type PublicResaleListing } from '../lib/api'
import { fmt } from '../lib/constants'

function EnquiryBox({ listing }: { listing: PublicResaleListing }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', message: '' })
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  async function submit() {
    if (!form.full_name || !form.email) return
    setStatus('sending')
    const res = await submitResaleEnquiry(listing.id, { ...form, phone: form.phone || undefined, message: form.message || undefined })
    setStatus(res.ok ? 'done' : 'error')
  }

  if (!open) {
    return <button onClick={() => setOpen(true)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">Enquire →</button>
  }
  if (status === 'done') {
    return <p className="text-[15px] text-[var(--sage)]">Enquiry sent — the owner's advisor will be in touch.</p>
  }
  return (
    <div className="mt-3 space-y-2">
      <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name"
        className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-[15px] focus:outline-none focus:border-[var(--ink)]" />
      <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" type="email"
        className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-[15px] focus:outline-none focus:border-[var(--ink)]" />
      {status === 'error' && <p className="text-[var(--terra)] text-xs">Something went wrong — try again.</p>}
      <button onClick={submit} disabled={!form.full_name || !form.email || status === 'sending'}
        className="w-full py-2 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
        {status === 'sending' ? 'Sending…' : 'Send enquiry'}
      </button>
    </div>
  )
}

export default function ResaleMarketplacePage() {
  const [listings, setListings] = useState<PublicResaleListing[]>([])
  const [maxPriceCr, setMaxPriceCr] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  useReveal([maxPriceCr])

  useEffect(() => {
    document.title = 'Resale Marketplace for NRI-Owned Units | Y-AXIS Proptech'
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchResaleListings(maxPriceCr ? { max_price_inr: Math.round(maxPriceCr * 10000000) } : undefined)
      .then((l) => { setListings(l); setLoading(false) })
  }, [maxPriceCr])

  return (
    <main className="max-w-6xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Resale marketplace</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        Units listed<em className="font-medium text-[var(--ink-3)]"> by NRI owners, ready to exit</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        Every listing here is an existing Y-AXIS-tracked unit whose owner wants to sell — moderated before it goes live. The seller's capital-gains and repatriation handling reuses the same calculator and guidance already on the site.
      </p>

      <div className="sr mt-10 flex flex-wrap gap-2">
        <button onClick={() => setMaxPriceCr(null)}
          className={`px-4 py-2.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${maxPriceCr === null ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
          Any price
        </button>
        {[1, 2, 3, 5].map((cr) => (
          <button key={cr} onClick={() => setMaxPriceCr(cr)}
            className={`px-4 py-2.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${maxPriceCr === cr ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
            Under ₹{cr} Cr
          </button>
        ))}
      </div>

      <div className="sr mt-12">
        {loading ? (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
        ) : listings.length ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {listings.map((l) => (
              <div key={l.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6 flex flex-col">
                <div className="text-[12px] tracking-[0.25em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">{l.micro_market}{l.city ? `, ${l.city}` : ''}</div>
                <h3 className="font-display text-xl mb-1">{l.project_name}</h3>
                <div className="text-[15px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">{l.unit_label}</div>
                <div className="font-display text-2xl text-[var(--terra)] mb-3">₹{fmt(Number(l.asking_price_inr) / 10000000, 2)} Cr</div>
                <p className="text-sm text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed mb-4 flex-1">{l.description}</p>
                {l.available_from && <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-3">Available from {new Date(l.available_from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
                <div className="flex items-center justify-between border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pt-4">
                  <Link to={`/projects/${l.project_slug}`} className="text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">View project →</Link>
                  <EnquiryBox listing={l} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">No resale listings match this filter yet.</p>
        )}
      </div>
    </main>
  )
}
