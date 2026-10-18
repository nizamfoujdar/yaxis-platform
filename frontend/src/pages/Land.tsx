import { useState } from 'react'
import { submitLandIntake } from '../lib/api'
import { useReveal } from '../lib/useReveal'

const STAGES = ['Sourcing', 'Title DD', 'Feasibility', 'Term sheet', 'Agreement']

export default function Land() {
  useReveal()
  const [form, setForm] = useState({
    full_name: '', phone: '', email: '', locality: '', extent_acres: '',
    expectation: 'open', zoning: 'residential', notes: '',
  })
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  async function send() {
    if (!form.full_name || !form.phone || !form.locality) { setState('error'); return }
    setState('sending')
    const res = await submitLandIntake(form)
    setState(res.ok ? 'done' : 'error')
  }

  const input = 'w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]'

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Land aggregation · JD & JV</p>
      <h1 className="font-display font-light text-4xl md:text-6xl mb-4 max-w-3xl">
        Your land has more futures than <em className="font-medium">an outright sale.</em>
      </h1>
      <p className="max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] mb-16">
        We aggregate clear-title land parcels and match them with vetted developers — as outright
        purchases, joint developments, or joint ventures. Your identity and parcel details stay
        private until you approve a conversation.
      </p>

      <div className="grid lg:grid-cols-2 gap-14">
        {/* how it works + JD/JV pipeline */}
        <div className="sr">
          <h2 className="font-display text-3xl mb-8">How a JD/JV deal moves</h2>
          <div className="space-y-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
            {STAGES.map((s, i) => (
              <div key={s} className="bg-[var(--cream)] flex items-center gap-5 px-6 py-5">
                <span className="font-display text-2xl text-[var(--gold-deep)]">{String(i + 1).padStart(2, '0')}</span>
                <span className="font-display text-lg">{s}</span>
                <span className="ml-auto text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
                  {['We find the fit', 'Lawyers verify title', 'FAR & sharing ratio modelled', 'Terms negotiated', 'Registered & tracked'][i]}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mt-6 leading-relaxed">
            Every stage is logged in our deal room with documents, timelines, and who-said-what —
            the same accountability we bring to NRI buyers, applied to land.
          </p>
        </div>

        {/* landowner intake */}
        <div className="sr border border-[var(--ink)] p-8 md:p-10 h-fit">
          {state === 'done' ? (
            <p className="font-display text-2xl text-[var(--ink-3)]">
              Received. Our land desk will call you within two business days — discreetly.
            </p>
          ) : (
            <>
              <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Landowners</div>
              <div className="font-display text-2xl mb-6">Register your parcel — privately</div>
              <div className="grid md:grid-cols-2 gap-4 mb-4">
                <input className={input} placeholder="Full name *" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                <input className={input} placeholder="Phone *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="grid md:grid-cols-2 gap-4 mb-4">
                <input className={input} placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                <input className={input} placeholder="Locality (e.g. Devanahalli) *" value={form.locality} onChange={(e) => setForm({ ...form, locality: e.target.value })} />
              </div>
              <div className="grid md:grid-cols-3 gap-4 mb-4">
                <input className={input} placeholder="Extent (acres)" value={form.extent_acres} onChange={(e) => setForm({ ...form, extent_acres: e.target.value })} />
                <select className={input} value={form.expectation} onChange={(e) => setForm({ ...form, expectation: e.target.value })}>
                  <option value="open">Open to options</option>
                  <option value="outright">Outright sale</option>
                  <option value="jd">Joint development</option>
                  <option value="jv">Joint venture</option>
                </select>
                <select className={input} value={form.zoning} onChange={(e) => setForm({ ...form, zoning: e.target.value })}>
                  <option value="residential">Residential</option>
                  <option value="commercial">Commercial</option>
                  <option value="agricultural">Agricultural</option>
                  <option value="mixed">Mixed use</option>
                </select>
              </div>
              <textarea className={`${input} mb-6 min-h-[80px]`} placeholder="Anything else — approach road, title notes, timeline…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              {state === 'error' && <p className="text-[var(--terra)] text-xs mb-4">Name, phone and locality are required.</p>}
              <button onClick={send} disabled={state === 'sending'} className="w-full py-4 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.25em] uppercase disabled:opacity-50">
                {state === 'sending' ? 'Sending…' : 'Register privately'}
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
