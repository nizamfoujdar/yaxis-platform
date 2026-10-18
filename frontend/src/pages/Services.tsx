import { useEffect, useState } from 'react'
import { fetchServices, submitServiceRequest, type Service } from '../lib/api'
import { useApp } from '../context/AppState'
import { useReveal } from '../lib/useReveal'

export default function Services() {
  const { audience } = useApp()
  const [services, setServices] = useState<Service[]>([])
  const [loaded, setLoaded] = useState(false)
  const [active, setActive] = useState<Service | null>(null)
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', detail: '' })
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  useEffect(() => {
    fetchServices(audience).then((s) => { setServices(s); setLoaded(true) })
  }, [audience])
  useReveal([loaded])

  async function send() {
    if (!active || !form.full_name || !form.email) { setState('error'); return }
    setState('sending')
    const res = await submitServiceRequest({
      service_slug: active.slug, client_type: audience, ...form,
    })
    setState(res.ok ? 'done' : 'error')
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Real estate services</p>
      <h1 className="font-display font-light text-4xl md:text-6xl mb-4">
        One firm, <em className="font-medium">every property need.</em>
      </h1>
      <p className="max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] mb-14">
        {audience === 'nri'
          ? 'Services built for owners abroad — from tenant placement to repatriation, handled by one accountable team in Bengaluru.'
          : 'From your first site visit to registration and beyond — one accountable team through the entire journey.'}
      </p>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-[color-mix(in_srgb,var(--ink)_15%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] mb-16">
        {services.map((s) => (
          <button
            key={s.id}
            onClick={() => { setActive(s); setState('idle') }}
            className={`sr text-left p-8 transition-colors ${active?.id === s.id ? 'bg-[var(--ink)] text-[var(--cream)]' : 'bg-[var(--cream)] hover:bg-[var(--cream-2)]'}`}
          >
            <div className={`text-[12px] tracking-[0.25em] uppercase mb-3 ${active?.id === s.id ? 'text-[var(--gold-bright)]' : 'text-[var(--terra)]'}`}>
              {s.audience === 'nri' ? 'NRI focused' : 'All clients'}
            </div>
            <div className="font-display text-2xl mb-2">{s.name}</div>
            <p className={`text-[15px] leading-relaxed ${active?.id === s.id ? 'text-[color-mix(in_srgb,var(--cream)_65%,transparent)]' : 'text-[color-mix(in_srgb,var(--ink)_65%,transparent)]'}`}>{s.summary}</p>
          </button>
        ))}
      </div>

      {active && (
        <div className="border border-[var(--ink)] p-8 md:p-10 max-w-2xl">
          {state === 'done' ? (
            <p className="font-display text-2xl text-[var(--ink-3)]">
              Request received for {active.name}. An advisor will reach out within one business day.
            </p>
          ) : (
            <>
              <div className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-2">Request this service</div>
              <div className="font-display text-2xl mb-6">{active.name}</div>
              <div className="grid md:grid-cols-2 gap-4 mb-4">
                <input className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]" placeholder="Full name *" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                <input className="border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]" placeholder="Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <input className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm mb-4 focus:outline-none focus:border-[var(--ink)]" placeholder="Phone / WhatsApp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <textarea className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm mb-6 min-h-[80px] focus:outline-none focus:border-[var(--ink)]" placeholder="Tell us about the property / requirement…" value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} />
              {state === 'error' && <p className="text-[var(--terra)] text-xs mb-4">Name and email are required.</p>}
              <button onClick={send} disabled={state === 'sending'} className="px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-50">
                {state === 'sending' ? 'Sending…' : 'Submit request'}
              </button>
            </>
          )}
        </div>
      )}
    </main>
  )
}
