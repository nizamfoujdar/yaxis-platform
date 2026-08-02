import { useState } from 'react'
import { submitLead } from '../lib/api'

const COUNTRIES = ['United States', 'United Kingdom', 'UAE', 'Singapore', 'Canada', 'Australia', 'Other']
const INTERESTS = [
  { value: 'explorer', label: 'Exploring properties' },
  { value: 'concierge', label: 'Concierge membership' },
  { value: 'developer_portal', label: 'Developer partnership' },
]

export default function EnquiryForm({ source = 'website', defaultInterest = 'concierge' }: { source?: string; defaultInterest?: string }) {
  const [form, setForm] = useState({
    full_name: '', email: '', phone: '', country: 'United States',
    interest: defaultInterest, message: '',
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
      <div className="border border-[var(--gold)] bg-[var(--ink-2)] p-10 text-center">
        <div className="font-display text-3xl text-[var(--gold-bright)] mb-3">Shukriya. We'll be in touch.</div>
        <p className="text-sm text-[var(--cream)]/60">
          An advisor will reach out within one business day — scheduled around your time zone.
        </p>
      </div>
    )
  }

  const input =
    'w-full bg-transparent border border-[var(--cream)]/25 px-4 py-3 text-[var(--cream)] text-sm ' +
    'placeholder:text-[var(--cream)]/35 focus:outline-none focus:border-[var(--gold)] transition-colors'

  return (
    <div className="border border-[var(--cream)]/20 bg-[var(--ink-2)] p-8 md:p-10">
      <div className="text-[10px] tracking-[0.3em] uppercase text-[var(--gold)] mb-6">
        Begin the conversation
      </div>
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <input className={input} placeholder="Full name *" value={form.full_name} onChange={set('full_name')} />
        <input className={input} placeholder="Email *" type="email" value={form.email} onChange={set('email')} />
        <input className={input} placeholder="Phone / WhatsApp" value={form.phone} onChange={set('phone')} />
        <select className={input} value={form.country} onChange={set('country')}>
          {COUNTRIES.map((c) => <option key={c} value={c} className="text-[var(--ink)]">{c}</option>)}
        </select>
      </div>
      <select className={`${input} mb-4`} value={form.interest} onChange={set('interest')}>
        {INTERESTS.map((i) => <option key={i.value} value={i.value} className="text-[var(--ink)]">{i.label}</option>)}
      </select>
      <textarea
        className={`${input} mb-6 min-h-[90px]`}
        placeholder="Tell us about your goals — budget, micro-market, timeline…"
        value={form.message}
        onChange={set('message')}
      />
      {state === 'error' && <p className="text-[var(--terra)] text-xs mb-4">{errMsg}</p>}
      <button
        onClick={handleSubmit}
        disabled={state === 'sending'}
        className="w-full py-4 bg-[var(--gold)] text-[var(--ink)] text-[12px] tracking-[0.25em] uppercase hover:bg-[var(--gold-bright)] transition-colors disabled:opacity-50"
      >
        {state === 'sending' ? 'Sending…' : 'Request advisory call'}
      </button>
    </div>
  )
}
