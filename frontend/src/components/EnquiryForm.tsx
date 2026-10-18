import { useState } from 'react'
import { submitLead } from '../lib/api'
import { LANGUAGE_OPTIONS } from '../lib/constants'

const COUNTRIES = ['United States', 'United Kingdom', 'UAE', 'Singapore', 'Canada', 'Australia', 'Other']
const INTERESTS = [
  { value: 'explorer', label: 'Exploring properties' },
  { value: 'concierge', label: 'Concierge membership' },
  { value: 'developer_portal', label: 'Developer partnership' },
]

export default function EnquiryForm({ source = 'website', defaultInterest = 'concierge', theme = 'default' }: { source?: string; defaultInterest?: string; theme?: 'default' | 'ocean' }) {
  const ocean = theme === 'ocean'
  const [form, setForm] = useState({
    full_name: '', email: '', phone: '', country: 'United States',
    interest: defaultInterest, message: '', preferred_language: 'English',
  })
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [errMsg, setErrMsg] = useState('')

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value })

  async function handleSubmit() {
    if (!form.full_name.trim() || !form.email.trim()) {
      setErrMsg('Name and email are required.')
      setState('error')
      return
    }
    setState('sending')
    const res = await submitLead({ ...form, source })
    if (res.ok) {
      setState('done')
    } else {
      setErrMsg(res.error || 'Something went wrong.')
      setState('error')
    }
  }

  if (state === 'done') {
    return (
      <div className={ocean ? 'border border-[color-mix(in_srgb,var(--hp-cream)_20%,transparent)] p-10 text-center' : 'border border-[var(--gold)] bg-[var(--ink-2)] p-10 text-center'}>
        <div className={`font-display text-3xl mb-3 ${ocean ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--gold-bright)]'}`}>Shukriya. We'll be in touch.</div>
        <p className={`text-sm ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_60%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_60%,transparent)]'}`}>
          An advisor will reach out within one business day — scheduled around your time zone.
        </p>
      </div>
    )
  }

  const input = ocean
    ? 'w-full bg-transparent border border-[color-mix(in_srgb,var(--hp-cream)_25%,transparent)] px-4 py-3 text-[var(--hp-cream)] text-sm ' +
      'placeholder:text-[color-mix(in_srgb,var(--hp-cream)_35%,transparent)] focus:outline-none focus:border-[var(--hp-teal-bright)] transition-colors'
    : 'w-full bg-transparent border border-[color-mix(in_srgb,var(--cream)_25%,transparent)] px-4 py-3 text-[var(--cream)] text-sm ' +
      'placeholder:text-[color-mix(in_srgb,var(--cream)_35%,transparent)] focus:outline-none focus:border-[var(--gold)] transition-colors'
  const optionCls = ocean ? 'text-[var(--hp-navy)]' : 'text-[var(--ink)]'

  return (
    <div className={ocean ? 'p-0' : 'border border-[color-mix(in_srgb,var(--cream)_20%,transparent)] bg-[var(--ink-2)] p-8 md:p-10'}>
      <div className={`text-[12px] tracking-[0.3em] uppercase mb-6 ${ocean ? 'text-[var(--hp-teal-bright)]' : 'text-[var(--gold)]'}`}>
        Begin the conversation
      </div>
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <input className={input} placeholder="Full name *" value={form.full_name} onChange={set('full_name')} />
        <input className={input} placeholder="Email *" type="email" value={form.email} onChange={set('email')} />
        <input className={input} placeholder="Phone / WhatsApp" value={form.phone} onChange={set('phone')} />
        <select className={input} value={form.country} onChange={set('country')}>
          {COUNTRIES.map((c) => <option key={c} value={c} className={optionCls}>{c}</option>)}
        </select>
      </div>
      <select className={`${input} mb-4`} value={form.interest} onChange={set('interest')}>
        {INTERESTS.map((i) => <option key={i.value} value={i.value} className={optionCls}>{i.label}</option>)}
      </select>
      <div className="mb-4">
        <label className={`block text-[12px] tracking-[0.25em] uppercase mb-1.5 ${ocean ? 'text-[color-mix(in_srgb,var(--hp-cream)_45%,transparent)]' : 'text-[color-mix(in_srgb,var(--cream)_45%,transparent)]'}`}>Preferred language for calls</label>
        <select className={input} value={form.preferred_language} onChange={set('preferred_language')}>
          {LANGUAGE_OPTIONS.map((l) => <option key={l.value} value={l.value} className={optionCls}>{l.label}</option>)}
        </select>
      </div>
      <textarea
        className={`${input} mb-6 min-h-[90px]`}
        placeholder="Tell us about your goals — budget, micro-market, timeline…"
        value={form.message}
        onChange={set('message')}
      />
      {state === 'error' && <p className={`text-xs mb-4 ${ocean ? 'text-[var(--hp-error)]' : 'text-[var(--terra)]'}`}>{errMsg}</p>}
      <button
        onClick={handleSubmit}
        disabled={state === 'sending'}
        className={`w-full py-4 text-[12px] tracking-[0.25em] uppercase transition-colors disabled:opacity-50 ${
          ocean ? 'bg-[var(--hp-teal-deep)] text-[var(--hp-cream)] hover:bg-[var(--hp-teal)]' : 'bg-[var(--gold)] text-[var(--ink)] hover:bg-[var(--gold-bright)]'
        }`}
      >
        {state === 'sending' ? 'Sending…' : 'Request advisory call'}
      </button>
    </div>
  )
}
