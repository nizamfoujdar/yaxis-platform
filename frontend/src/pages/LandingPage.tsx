import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { fetchLandingPage, type PublicLandingPage } from '../lib/api'
import { setReferralCode } from '../lib/referral'
import { useReveal } from '../lib/useReveal'
import EnquiryForm from '../components/EnquiryForm'

export default function LandingPage() {
  const { slug } = useParams()
  const [page, setPage] = useState<PublicLandingPage | null>(null)
  const [loading, setLoading] = useState(true)
  useReveal([page?.id])

  useEffect(() => {
    if (!slug) return
    fetchLandingPage(slug).then((p) => {
      setPage(p)
      setLoading(false)
      if (p) {
        document.title = `${p.headline} | Y-AXIS Proptech`
        if (p.referral_code) setReferralCode(p.referral_code)
      }
    })
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [slug])

  if (loading) return <main className="min-h-[60vh] flex items-center justify-center text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</main>

  if (!page) return (
    <main className="max-w-3xl mx-auto px-6 py-32 text-center">
      <h1 className="font-display text-3xl mb-4">Page not found</h1>
      <Link to="/" className="text-[var(--terra)] uppercase text-xs tracking-[0.2em]">← Back home</Link>
    </main>
  )

  return (
    <main>
      {page.hero_image_url && (
        <div className="w-full h-[40vh] md:h-[52vh] bg-[var(--cream-2)] overflow-hidden">
          <img src={page.hero_image_url} alt={page.headline} className="w-full h-full object-cover" />
        </div>
      )}
      <div className="max-w-7xl mx-auto px-6 py-20">
        <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">{page.headline}</h1>
        {page.subheadline && <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{page.subheadline}</p>}
        {page.body && <p className="sr mt-4 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">{page.body}</p>}

        <section className="sr mt-16 max-w-md">
          <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">{page.cta_label}</div>
          <EnquiryForm source={`landing_${page.slug}`} defaultInterest={page.default_interest} />
        </section>
      </div>
    </main>
  )
}
