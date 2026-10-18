import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useReveal } from '../lib/useReveal'
import { fetchPublishedReviews, fetchReviewCities, type PublishedReview } from '../lib/api'

function Stars({ rating }: { rating: number }) {
  return <span className="text-[var(--terra)]">{'★'.repeat(rating)}<span className="text-[color-mix(in_srgb,var(--ink)_20%,transparent)]">{'★'.repeat(5 - rating)}</span></span>
}

export default function ReviewsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [cities, setCities] = useState<{ city: string; n: number }[]>([])
  // Seeded from the URL and written back on change, so "reviews from Bengaluru"
  // is a link an advisor can actually send, not just a client-side toggle.
  const [city, setCity] = useState<string | null>(searchParams.get('city'))
  const [reviews, setReviews] = useState<PublishedReview[]>([])
  const [loading, setLoading] = useState(true)
  useReveal([city])

  function selectCity(next: string | null) {
    setCity(next)
    const params = new URLSearchParams()
    if (next) params.set('city', next)
    setSearchParams(params, { replace: true })
  }

  useEffect(() => {
    document.title = 'Buyer Reviews by City | Y-AXIS Proptech'
    fetchReviewCities().then(setCities)
    return () => { document.title = 'Y-AXIS Proptech — NRI Real Estate Intelligence Platform' }
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchPublishedReviews(city ? { city } : undefined).then((r) => { setReviews(r); setLoading(false) })
  }, [city])

  return (
    <main className="max-w-6xl mx-auto px-6 py-20">
      <p className="sr text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">Buyer reviews</p>
      <h1 className="sr font-display font-light text-4xl md:text-6xl max-w-3xl leading-[1.05]">
        Hear it from someone<em className="font-medium text-[var(--ink-3)]"> in your own city</em>
      </h1>
      <p className="sr mt-6 max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] leading-relaxed">
        Every review here is from a verified buyer — filter by city of residence to find one who bought the way you're about to.
      </p>

      <div className="sr mt-10 flex flex-wrap gap-2">
        <button onClick={() => selectCity(null)}
          className={`px-4 py-2.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${city === null ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
          All cities
        </button>
        {cities.map((c) => (
          <button key={c.city} onClick={() => selectCity(c.city)}
            className={`px-4 py-2.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${city === c.city ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_30%,transparent)] hover:border-[var(--ink)]'}`}>
            {c.city} <span className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">({c.n})</span>
          </button>
        ))}
      </div>

      <div className="sr mt-12">
        {loading ? (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</p>
        ) : reviews.length ? (
          <div className="grid md:grid-cols-2 gap-6">
            {reviews.map((r) => (
              <div key={r.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-7">
                <div className="flex items-center justify-between mb-3">
                  <Stars rating={r.rating} />
                  <span className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">
                    {new Date(r.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                  </span>
                </div>
                <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_80%,transparent)] leading-relaxed mb-5">&ldquo;{r.review_text}&rdquo;</p>
                <div className="flex items-center justify-between text-sm border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pt-4">
                  <div>
                    <div className="font-medium">{r.reviewer_name}</div>
                    <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)] text-[15px]">{r.reviewer_city}</div>
                  </div>
                  <Link to={`/projects/${r.project_slug}`} className="text-[14px] text-[var(--terra)] hover:underline text-right">
                    {r.project_name}<br /><span className="text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">{r.micro_market}</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
            {city ? `No published reviews from ${city} yet.` : 'No published reviews yet — check back soon.'}
          </p>
        )}
      </div>
    </main>
  )
}
