// "How buying from abroad works" — four steps joined by a moving dashed path
// (wide screens only; on phones the cards simply stack).
const STEPS = [
  { title: 'Shortlist', body: 'RERA-verified projects matched to rental yield, your own use, or moving back.' },
  { title: 'Visit on video', body: 'A live walkthrough in your time zone, plus a dated site-visit report.' },
  { title: 'Buy safely', body: 'Video KYC, a drafted Power of Attorney and token money held in escrow.' },
  { title: 'We stay on', body: "Construction photos, rent, maintenance — and resale when you're ready." },
]

export default function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="max-w-7xl mx-auto px-6 pb-16 md:pb-24">
      <h2 id="how-heading" className="font-display font-bold text-[30px] md:text-[36px] leading-tight mb-8">How buying from abroad works</h2>
      <div className="relative">
        <div aria-hidden="true" className="gt-path hidden lg:block absolute left-16 right-16 top-[52px] h-[3px] rounded-full" />
        <ol className="relative list-none m-0 p-0 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map((s, k) => (
            <li key={s.title} className="hp-glass hp-lift p-6 flex flex-col gap-3">
              <span
                className={`w-[52px] h-[52px] rounded-full flex items-center justify-center font-display font-extrabold text-[20px] ${
                  k === STEPS.length - 1 ? 'bg-white text-[var(--hp-btn)] border-2 border-[var(--hp-btn)]' : 'bg-[var(--hp-btn)] text-white'
                }`}
                aria-hidden="true"
              >
                {k + 1}
              </span>
              <h3 className="text-[18px] font-bold m-0">{s.title}</h3>
              <p className="text-[15px] leading-relaxed text-[var(--hp-ink-muted)] m-0">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
