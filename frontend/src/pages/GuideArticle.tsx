import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useReveal } from '../lib/useReveal'
import { getGuide, type GuideBlock } from '../lib/guides'
import EnquiryForm from '../components/EnquiryForm'

function Block({ block }: { block: GuideBlock }) {
  switch (block.type) {
    case 'p':
      return <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{block.text}</p>
    case 'step':
      return (
        <div className="flex gap-4">
          <span className="font-display text-2xl text-[var(--gold-deep)] shrink-0">{block.number}</span>
          <div>
            <div className="font-display text-lg mb-1.5">{block.title}</div>
            <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{block.body}</p>
          </div>
        </div>
      )
    case 'checklist':
      return (
        <div>
          <div className="font-display text-lg mb-3">{block.heading}</div>
          <ul className="space-y-2.5">
            {block.items.map((item) => (
              <li key={item} className="flex gap-3 text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
                <span className="mt-1 w-3.5 h-3.5 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      )
    case 'note':
      return (
        <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed italic border-l-2 border-[var(--gold)] pl-5">{block.text}</p>
      )
  }
}

export default function GuideArticle() {
  const { slug } = useParams()
  const guide = slug ? getGuide(slug) : undefined

  useEffect(() => {
    if (!guide) return
    document.title = `${guide.title} | Y-AXIS Proptech`
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [guide])

  useReveal([guide?.slug])

  if (!guide) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-32 text-center">
        <h1 className="font-display text-3xl mb-4">Guide not found</h1>
        <Link to="/guides" className="text-[var(--terra)] uppercase text-xs tracking-[0.2em]">← Back to guides</Link>
      </main>
    )
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-20">
      <Link to="/guides" className="sr text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] hover:text-[var(--terra)]">← All guides</Link>
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mt-6 mb-4">Guide</p>
      <h1 className="sr font-display font-light text-4xl md:text-5xl max-w-3xl leading-[1.1]">{guide.title}</h1>
      <p className="sr mt-6 max-w-2xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{guide.dek}</p>

      <section className="mt-16 max-w-3xl">
        <div className="sr space-y-8">
          {guide.blocks.map((b, i) => <Block key={i} block={b} />)}
        </div>
      </section>

      <section className="mt-24 grid lg:grid-cols-2 gap-14 max-w-4xl">
        <div className="sr">
          <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Next step</div>
          <h2 className="font-display text-2xl mb-6">Match this to a real, verified property</h2>
          <EnquiryForm source={`guide_${guide.slug}`} defaultInterest="explorer" />
        </div>
      </section>
    </main>
  )
}
