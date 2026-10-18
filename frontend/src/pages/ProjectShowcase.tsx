import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MapContainer, TileLayer, Marker } from 'react-leaflet'
import {
  fetchProject, submitLead, fetchSimilarProjects, fetchSavedProjects,
  saveProject, unsaveProject, trackEvent, submitTour, submitVerificationRequest,
  fetchPublishedReviews, type Project, type NearbyItem, type PublishedReview,
} from '../lib/api'
import { useApp } from '../context/AppState'
import { fmt, GOAL_META, PROPERTY_TYPE_META } from '../lib/constants'
import { useReveal } from '../lib/useReveal'
import { getSessionId, pushRecentlyViewed } from '../lib/session'
import { POSSESSION_META, possessionStatus, pricePerSqft, mapUrl, videoEmbedUrl } from '../lib/listings'
import { pinIcon } from '../components/ProjectsMap'
import { BedIcon, RulerIcon, TrendUpIcon } from '../components/Icons'
import 'leaflet/dist/leaflet.css'

export default function ProjectShowcase() {
  const { slug } = useParams()
  const { audience, rates } = useApp()
  const sessionId = useMemo(() => getSessionId(), [])
  const [p, setP] = useState<Project | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [gate, setGate] = useState<'closed' | 'open' | 'done'>('closed')
  const [gateForm, setGateForm] = useState({ full_name: '', email: '' })
  const [similar, setSimilar] = useState<Project[]>([])
  const [saved, setSaved] = useState(false)
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle')

  useEffect(() => {
    if (!slug) return
    fetchProject(slug).then((proj) => { setP(proj); setLoaded(true) })
    fetchSimilarProjects(slug).then(setSimilar)
  }, [slug])

  useEffect(() => {
    if (!p) return
    trackEvent(sessionId, 'view', p.id)
    pushRecentlyViewed({ slug: p.slug, name: p.name, micro_market: p.micro_market, angle: p.presentation?.angle })
    fetchSavedProjects(sessionId).then((list) => setSaved(list.some((x) => x.id === p.id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id])

  useReveal([loaded])

  async function toggleSave() {
    if (!p) return
    const next = !saved
    setSaved(next)
    trackEvent(sessionId, next ? 'save' : 'unsave', p.id)
    if (next) await saveProject(sessionId, p.id)
    else await unsaveProject(sessionId, p.id)
  }

  function trackCta(cta: 'soft' | 'medium' | 'hard') {
    if (p) trackEvent(sessionId, 'contact_click', p.id, { cta })
  }

  async function share() {
    if (!p) return
    const shareData = { title: p.name, text: p.presentation?.tagline || p.summary, url: window.location.href }
    if (navigator.share) {
      try { await navigator.share(shareData) } catch { /* user cancelled */ }
      return
    }
    await navigator.clipboard.writeText(window.location.href)
    setShareState('copied')
    setTimeout(() => setShareState('idle'), 2000)
  }

  if (loaded && !p) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-32 text-center">
        <h1 className="font-display text-3xl mb-4">Project not found</h1>
        <Link to="/projects" className="text-[var(--terra)] uppercase text-xs tracking-[0.2em]">← Back to projects</Link>
      </main>
    )
  }
  if (!p) return <main className="py-32 text-center text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Loading…</main>

  const pres = p.presentation || {}
  const accent = pres.accent || 'var(--gold)'
  const usd = rates.USD ?? 90
  const cr = (n: number) => (n / 10000000).toFixed(2)
  const photos = (p.media || []).filter((m) => m.kind === 'hero' || m.kind === 'gallery')
  const walkthrough = (p.media || []).find((m) => m.kind === 'walkthrough')

  async function unlockDossier() {
    if (!gateForm.full_name || !gateForm.email) return
    trackCta('soft')
    await submitLead({
      ...gateForm,
      interest: p!.slug,
      message: `Requested dossier: ${pres.cta?.soft || 'cost sheet'}`,
      // @ts-expect-error extended payload accepted by API
      client_type: audience, vertical: 'channel_partner',
    })
    setGate('done')
  }

  const hardCta = audience === 'nri'
    ? (pres.angle === 'luxury' ? pres.cta?.hard || 'Book a video walkthrough' : 'Book a video walkthrough')
    : (pres.cta?.hard || 'Book a site visit')

  return (
    <main style={{ ['--accent' as string]: accent }}>
      {/* breadcrumb */}
      <div className="border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] bg-[var(--cream)]">
        <div className="max-w-7xl mx-auto px-6 py-3 text-[14px] tracking-[0.08em] text-[color-mix(in_srgb,var(--ink)_50%,transparent)] flex items-center gap-2 flex-wrap">
          <Link to="/" className="hover:text-[var(--ink)]">Home</Link>
          <span aria-hidden>/</span>
          <Link to="/projects" className="hover:text-[var(--ink)]">Projects</Link>
          <span aria-hidden>/</span>
          <span className="text-[var(--ink)]">{p.name}</span>
        </div>
      </div>

      {/* hero */}
      <section className="relative overflow-hidden" style={{ background: 'var(--ink)' }}>
        <div className="absolute inset-0 opacity-25" style={{ background: `radial-gradient(ellipse at 70% 30%, ${accent}, transparent 60%)` }} />
        <div className="relative max-w-7xl mx-auto px-6 py-24 text-[var(--cream)]">
          <div className="flex items-center justify-between gap-4">
            <Link to="/projects" className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--cream)_50%,transparent)] hover:text-[var(--gold-bright)]">
              ← All projects
            </Link>
            <div className="flex items-center gap-3">
              <button
                onClick={share}
                className="min-h-11 flex items-center gap-2 px-4 py-2.5 border border-[color-mix(in_srgb,var(--cream)_30%,transparent)] text-[12px] tracking-[0.25em] uppercase hover:border-[var(--gold-bright)] text-[var(--cream)] transition-colors"
              >
                {shareState === 'copied' ? 'Link copied' : 'Share'}
              </button>
              <button
                onClick={toggleSave}
                aria-pressed={saved}
                className="min-h-11 flex items-center gap-2 px-4 py-2.5 border border-[color-mix(in_srgb,var(--cream)_30%,transparent)] text-[12px] tracking-[0.25em] uppercase hover:border-[var(--gold-bright)] transition-colors"
                style={{ color: saved ? 'var(--gold-bright)' : 'var(--cream)' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <path d="M12 20.5s-7.5-4.6-10-9.2C0.3 7.8 2 4 6 4c2.2 0 3.8 1.2 6 3.4C14.2 5.2 15.8 4 18 4c4 0 5.7 3.8 4 7.3-2.5 4.6-10 9.2-10 9.2Z" strokeLinejoin="round" />
                </svg>
                {saved ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-8 mb-5 text-[12px] tracking-[0.25em] uppercase">
            {p.featured && <span className="px-3 py-1.5 bg-[var(--terra)] text-[var(--cream)]">Featured</span>}
            <span className="px-3 py-1.5 border border-[color-mix(in_srgb,var(--cream)_30%,transparent)]">{p.micro_market}, {p.city}</span>
            {p.property_type && <span className="px-3 py-1.5 border border-[color-mix(in_srgb,var(--cream)_30%,transparent)]">{PROPERTY_TYPE_META[p.property_type] || p.property_type}</span>}
            {p.rera_verified && <span className="px-3 py-1.5 bg-[var(--gold)] text-[var(--ink)]">RERA {p.rera_number}</span>}
            <span className="px-3 py-1.5 border border-[color-mix(in_srgb,var(--cream)_30%,transparent)]">Site-visited by Y-AXIS</span>
            <a href={mapUrl(p)} target="_blank" rel="noreferrer" className="px-3 py-1.5 border border-[color-mix(in_srgb,var(--cream)_30%,transparent)] hover:border-[var(--gold-bright)] hover:text-[var(--gold-bright)] transition-colors">
              Map ↗
            </a>
          </div>
          <h1 className="rise d1 font-display font-light text-5xl md:text-7xl max-w-3xl leading-[1.05]">{p.name}</h1>
          <p className="rise d2 font-display italic text-2xl mt-4" style={{ color: accent }}>{pres.tagline}</p>
          <p className="rise d3 mt-6 max-w-xl text-[color-mix(in_srgb,var(--cream)_70%,transparent)] leading-relaxed">{pres.narrative || p.summary}</p>
          {(!!p.configs?.length || !!p.area_sqft_min) && (
            <p className="rise d3 mt-3 text-[15px] text-[color-mix(in_srgb,var(--cream)_50%,transparent)] tracking-wide">
              {p.configs?.join(' · ')}
              {p.configs?.length && p.area_sqft_min ? ' — ' : ''}
              {p.area_sqft_min && p.area_sqft_max ? `${fmt(p.area_sqft_min)} – ${fmt(p.area_sqft_max)} sq ft` : ''}
              {pricePerSqft(p) ? ` · ₹${fmt(pricePerSqft(p)!)}/sq ft` : ''}
            </p>
          )}

          <div className="rise d4 mt-10 grid grid-cols-2 md:grid-cols-4 gap-px bg-[color-mix(in_srgb,var(--cream)_15%,transparent)] border border-[color-mix(in_srgb,var(--cream)_15%,transparent)] max-w-3xl">
            {[
              [`₹ ${cr(p.price_min_inr)}–${cr(p.price_max_inr)} Cr`, audience === 'nri' ? `$${fmt(p.price_min_inr / usd / 1000)}k – $${fmt(p.price_max_inr / usd / 1000)}k` : 'All-inclusive pricing'],
              [`${p.expected_yield}%`, 'projected rental yield'],
              [new Date(p.possession_by).getFullYear().toString(), POSSESSION_META[possessionStatus(p)].label],
              [p.credibility ? `${p.credibility}/10` : '—', `${p.developer_name || 'developer'} credibility`],
            ].map(([n, l]) => (
              <div key={l} className="bg-[var(--ink)] p-5">
                <div className="font-display text-xl md:text-2xl">{n}</div>
                <div className="text-[12px] tracking-wide text-[color-mix(in_srgb,var(--cream)_50%,transparent)] mt-1">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {!!photos.length && (
        <section className="max-w-7xl mx-auto px-6 pt-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {photos.map((m, i) => (
              <img
                key={m.id} src={m.url} alt={m.caption || `${p.name} — photo ${i + 1}`} loading="lazy"
                className={`w-full object-cover bg-[var(--cream-2)] ${i === 0 ? 'col-span-2 row-span-2 h-64 md:h-[21.5rem]' : 'h-32 md:h-40'}`}
              />
            ))}
          </div>
        </section>
      )}

      {walkthrough && (
        <section className="max-w-7xl mx-auto px-6 pt-10">
          <h2 className="font-display text-2xl mb-4">Video walkthrough</h2>
          <div className="aspect-video bg-[var(--ink)] overflow-hidden">
            {videoEmbedUrl(walkthrough.url) ? (
              <iframe
                src={videoEmbedUrl(walkthrough.url)!}
                title={walkthrough.caption || `${p.name} — video walkthrough`}
                className="w-full h-full" allowFullScreen
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              />
            ) : (
              <video src={walkthrough.url} controls className="w-full h-full" />
            )}
          </div>
          {walkthrough.caption && <p className="text-sm text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mt-3">{walkthrough.caption}</p>}
        </section>
      )}

      {/* quick facts */}
      <section className="max-w-7xl mx-auto px-6 mt-10">
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-[color-mix(in_srgb,var(--ink)_10%,transparent)] border border-[color-mix(in_srgb,var(--ink)_15%,transparent)] text-center">
          {p.property_type && (
            <div className="p-5">
              <div className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-1.5">Property type</div>
              <div className="font-medium">{PROPERTY_TYPE_META[p.property_type] || p.property_type}</div>
            </div>
          )}
          {!!p.configs?.length && (
            <div className="p-5">
              <div className="flex items-center justify-center gap-1.5 text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-1.5"><BedIcon />Configuration</div>
              <div className="font-medium">{p.configs.join(' / ')}</div>
            </div>
          )}
          {!!p.area_sqft_min && !!p.area_sqft_max && (
            <div className="p-5">
              <div className="flex items-center justify-center gap-1.5 text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-1.5"><RulerIcon />Area size</div>
              <div className="font-medium">{fmt(p.area_sqft_min)} – {fmt(p.area_sqft_max)} sq ft</div>
            </div>
          )}
          {!!p.expected_yield && (
            <div className="p-5">
              <div className="flex items-center justify-center gap-1.5 text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-1.5"><TrendUpIcon />Yield</div>
              <div className="font-medium">{Number(p.expected_yield)}%</div>
            </div>
          )}
        </div>
      </section>

      {/* highlights + CTA ladder */}
      <section className="max-w-7xl mx-auto px-6 py-20 grid lg:grid-cols-2 gap-14">
        <div className="sr">
          <h2 className="font-display text-3xl mb-8">Why this address</h2>
          <ul className="space-y-4">
            {(pres.highlights || []).map((h) => (
              <li key={h} className="flex gap-4 items-baseline text-lg">
                <span style={{ color: accent }}>◆</span>{h}
              </li>
            ))}
          </ul>
          <div className="gold-rule my-10" />
          <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] leading-relaxed">
            {audience === 'nri'
              ? 'Every fact above is verified by our on-ground team. Ask for the geo-tagged site-visit report, or schedule a live walkthrough in your time zone.'
              : 'Every fact above is verified by our on-ground team. Visit the site with us — weekday and weekend slots available.'}
          </p>
        </div>

        <div className="sr space-y-4">
          {/* soft: gated dossier */}
          <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-7">
            <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Start here</div>
            <div className="font-display text-xl mb-4">{pres.cta?.soft || 'Download the project dossier'}</div>
            {gate === 'closed' && (
              <button onClick={() => setGate('open')} className="w-full py-3.5 border border-[var(--ink)] text-[12px] tracking-[0.2em] uppercase hover:bg-[var(--ink)] hover:text-[var(--cream)] transition-colors">
                Get the dossier
              </button>
            )}
            {gate === 'open' && (
              <div className="space-y-3">
                <input className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]" placeholder="Full name" value={gateForm.full_name} onChange={(e) => setGateForm({ ...gateForm, full_name: e.target.value })} />
                <input className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-3 text-sm focus:outline-none focus:border-[var(--ink)]" placeholder="Email" type="email" value={gateForm.email} onChange={(e) => setGateForm({ ...gateForm, email: e.target.value })} />
                <button onClick={unlockDossier} className="w-full py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase">Send it to me</button>
              </div>
            )}
            {gate === 'done' && <p className="text-sm text-[var(--sage)]">Dossier on its way — check your inbox shortly.</p>}
          </div>

          {/* medium: WhatsApp */}
          <a
            href={`https://wa.me/919999999999?text=${encodeURIComponent(`Hi Y-AXIS, I'm interested in ${p.name} (${audience === 'nri' ? 'NRI' : 'resident'} buyer).`)}`}
            target="_blank" rel="noreferrer"
            onClick={() => trackCta('medium')}
            className="block border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-7 hover:bg-[var(--cream-2)] transition-colors"
          >
            <div className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-2">Talk it through</div>
            <div className="font-display text-xl">{pres.cta?.medium || 'WhatsApp an advisor'} →</div>
          </a>

          {/* hard: audience-aware booking */}
          <div className="p-7 text-[var(--cream)]" style={{ background: 'var(--ink)' }}>
            <div className="text-[12px] tracking-[0.3em] uppercase mb-2" style={{ color: accent }}>Ready when you are</div>
            <div className="font-display text-xl mb-4">{hardCta}</div>
            <Link to="/#pricing" onClick={() => trackCta('hard')} className="block text-center w-full py-3.5 text-[12px] tracking-[0.2em] uppercase text-[var(--ink)] transition-opacity hover:opacity-90" style={{ background: accent }}>
              {audience === 'nri' ? 'Pick a slot in your time zone' : 'Choose a visit slot'}
            </Link>
          </div>
        </div>
      </section>

      {/* location intelligence */}
      <section className="max-w-7xl mx-auto px-6 pb-20">
        <div className="gold-rule mb-14" />
        <h2 className="font-display text-3xl mb-8">Location intelligence</h2>
        <div className="grid lg:grid-cols-2 gap-10">
          <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] overflow-hidden">
            <MapContainer
              center={p.lat && p.lng ? [p.lat, p.lng] : [12.9716, 77.5946]}
              zoom={13} scrollWheelZoom={false} style={{ height: '360px', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {p.lat && p.lng && <Marker position={[p.lat, p.lng]} icon={pinIcon(accent)} />}
            </MapContainer>
            <div className="p-4 flex items-center justify-between text-[14px] text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">
              <span>{p.micro_market}, {p.city}</span>
              <a href={mapUrl(p)} target="_blank" rel="noreferrer" className="text-[var(--terra)] uppercase tracking-[0.15em]">Open in Maps ↗</a>
            </div>
          </div>
          <div className="space-y-7">
            {!!p.nearby?.transit?.length && <NearbyGroup title="Transit &amp; travel" items={p.nearby.transit} />}
            {!!p.nearby?.corporate?.length && <NearbyGroup title="Corporate proximity" items={p.nearby.corporate} />}
            {!!p.nearby?.social?.length && <NearbyGroup title="Social infrastructure" items={p.nearby.social} />}
            {!p.nearby?.transit?.length && !p.nearby?.corporate?.length && !p.nearby?.social?.length && (
              <p className="text-sm text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">Location intelligence for this project is being compiled — ask your advisor for a live briefing.</p>
            )}
          </div>
        </div>
      </section>

      {/* buyer reviews */}
      <section className="max-w-7xl mx-auto px-6 pb-24">
        <div className="gold-rule mb-14" />
        <ProjectReviews projectId={p.id} />
      </section>

      {/* schedule a tour */}
      <section className="max-w-7xl mx-auto px-6 pb-24">
        <div className="gold-rule mb-14" />
        <ScheduleTour project={p} audience={audience} sessionId={sessionId} />
      </section>

      {/* independent verification */}
      <section className="max-w-7xl mx-auto px-6 pb-24">
        <div className="gold-rule mb-14" />
        <IndependentVerification project={p} />
      </section>

      {!!similar.length && (
        <section className="max-w-7xl mx-auto px-6 pb-24">
          <div className="gold-rule mb-14" />
          <h2 className="font-display text-3xl mb-8">You may also consider</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {similar.map((s) => {
              const sAccent = s.presentation?.accent || 'var(--gold)'
              const goalMeta = s.presentation?.angle ? GOAL_META[s.presentation.angle] : undefined
              return (
                <Link
                  key={s.id} to={`/projects/${s.slug}`}
                  className="group border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] bg-[var(--cream)] hover:bg-[var(--cream-2)] transition-colors flex flex-col"
                >
                  <div className="h-2" style={{ background: sAccent }} />
                  <div className="p-6 flex flex-col flex-1">
                    <div className="text-[12px] tracking-[0.25em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">
                      {s.micro_market}{goalMeta ? ` · ${goalMeta.short}` : ''}
                    </div>
                    <h3 className="font-display text-xl mb-3 group-hover:text-[var(--ink-3)]">{s.name}</h3>
                    <div className="mt-auto text-[15px] flex justify-between items-baseline pt-3 border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                      <span>₹ {(Number(s.price_min_inr) / 10000000).toFixed(2)}–{(Number(s.price_max_inr) / 10000000).toFixed(2)} Cr</span>
                      <span className="text-[var(--terra)] text-[12px] tracking-[0.2em] uppercase">View →</span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      )}
    </main>
  )
}

function NearbyGroup({ title, items }: { title: string; items: NearbyItem[] }) {
  return (
    <div>
      <h3 className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-3">{title}</h3>
      <div className="space-y-2">
        {items.map((i) => (
          <div key={i.label} className="flex justify-between items-baseline gap-4 border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pb-2 text-sm">
            <span className="text-[color-mix(in_srgb,var(--ink)_75%,transparent)]">{i.label}</span>
            <span className="font-display text-[var(--terra)] whitespace-nowrap">{i.time}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const TOUR_TIME_SLOTS = ['10:00 AM', '11:00 AM', '12:00 PM', '01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM']
const TOUR_ROLES = [
  { value: '', label: "I'm a…" },
  { value: 'buyer', label: 'End-use buyer' },
  { value: 'investor', label: 'Investor' },
  { value: 'nri', label: 'NRI buyer' },
  { value: 'agent', label: 'Channel partner / agent' },
  { value: 'other', label: 'Other' },
]

function ProjectReviews({ projectId }: { projectId: string }) {
  const [reviews, setReviews] = useState<PublishedReview[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchPublishedReviews({ project_id: projectId }).then((r) => { setReviews(r); setLoading(false) })
  }, [projectId])

  if (loading || !reviews.length) return null

  return (
    <div>
      <h2 className="font-display text-3xl mb-2">What buyers are saying</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-8">
        Verified buyers of this project, by their own city of residence — see more on <Link to="/reviews" className="text-[var(--terra)] hover:underline">every review</Link>.
      </p>
      <div className="grid md:grid-cols-3 gap-6">
        {reviews.slice(0, 3).map((r) => (
          <div key={r.id} className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-6">
            <span className="text-[var(--terra)]">{'★'.repeat(r.rating)}<span className="text-[color-mix(in_srgb,var(--ink)_20%,transparent)]">{'★'.repeat(5 - r.rating)}</span></span>
            <p className="text-sm text-[color-mix(in_srgb,var(--ink)_75%,transparent)] leading-relaxed my-4">&ldquo;{r.review_text}&rdquo;</p>
            <div className="text-[15px] border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pt-3">
              <div className="font-medium">{r.reviewer_name}</div>
              <div className="text-[color-mix(in_srgb,var(--ink)_50%,transparent)]">{r.reviewer_city}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ScheduleTour({ project, audience, sessionId }: { project: Project; audience: string; sessionId: string }) {
  const [tourType, setTourType] = useState<'in_person' | 'video_chat'>('in_person')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [role, setRole] = useState('')
  const [form, setForm] = useState({ full_name: '', email: '', phone: '' })
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle')
  const today = new Date().toISOString().slice(0, 10)

  async function submit() {
    if (!form.full_name || !form.email) return
    setStatus('submitting')
    trackEvent(sessionId, 'contact_click', project.id, { cta: 'schedule_tour', tourType })
    const res = await submitTour({
      project_id: project.id, tour_type: tourType,
      preferred_date: date || undefined, preferred_time: time || undefined,
      full_name: form.full_name, email: form.email, phone: form.phone || undefined,
      role: role || (audience === 'nri' ? 'nri' : undefined),
    })
    setStatus(res.ok ? 'done' : 'error')
  }

  if (status === 'done') {
    return (
      <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-10 text-center max-w-2xl">
        <h2 className="font-display text-2xl mb-3">Tour request received</h2>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">
          {tourType === 'video_chat' ? 'A specialist will call you to confirm the video walkthrough.' : 'A specialist will call you to confirm the in-person visit.'}
          {date && ` Requested: ${date}${time ? ` at ${time}` : ''}.`}
        </p>
      </div>
    )
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-7 md:p-10 max-w-3xl">
      <h2 className="font-display text-3xl mb-2">Schedule a tour</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-8">
        {audience === 'nri' ? 'Pick a video-call slot in your time zone, or ask us to arrange an in-person visit on your behalf.' : 'Book an in-person visit or a live video walkthrough.'}
      </p>

      <div className="flex gap-3 mb-6">
        {(['in_person', 'video_chat'] as const).map((t) => (
          <button
            key={t} onClick={() => setTourType(t)}
            className={`min-h-11 px-5 py-2.5 text-[12px] tracking-[0.15em] uppercase border transition-colors ${
              tourType === t ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'
            }`}
          >
            {t === 'in_person' ? 'In person' : 'Video call'}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5" htmlFor="tour-date">Preferred date</label>
          <input
            id="tour-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)}
            className="w-full min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
          />
        </div>
        <div>
          <label className="block text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5" htmlFor="tour-time">Preferred time</label>
          <select
            id="tour-time" value={time} onChange={(e) => setTime(e.target.value)}
            className="w-full min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
          >
            <option value="">Select a time</option>
            {TOUR_TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      <div className="mb-4">
        <label className="block text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1.5" htmlFor="tour-role">I am a</label>
        <select
          id="tour-role" value={role} onChange={(e) => setRole(e.target.value)}
          className="w-full sm:w-auto min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        >
          {TOUR_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <input
          placeholder="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        />
        <input
          placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        />
        <input
          placeholder="Phone (optional)" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        />
      </div>

      {status === 'error' && <p className="text-[var(--terra)] text-sm mb-4">Something went wrong — please try again or WhatsApp us directly.</p>}

      <button
        onClick={submit} disabled={!form.full_name || !form.email || status === 'submitting'}
        className="min-h-11 px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {status === 'submitting' ? 'Sending…' : 'Request this tour'}
      </button>
    </div>
  )
}

const VERIFY_ITEMS = [
  { key: 'title_rera', label: 'Title & RERA registration' },
  { key: 'site_condition', label: 'Site condition, dated video walkthrough' },
  { key: 'developer_reputation', label: 'Developer track record & litigation check' },
  { key: 'construction_stage', label: 'Construction stage matches what you were told' },
]

function IndependentVerification({ project }: { project: Project }) {
  const [items, setItems] = useState<string[]>([])
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', message: '' })
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle')

  function toggle(key: string) {
    setItems((i) => i.includes(key) ? i.filter((k) => k !== key) : [...i, key])
  }

  async function submit() {
    if (!form.full_name || !form.email) return
    setStatus('submitting')
    const res = await submitVerificationRequest({
      project_id: project.id, full_name: form.full_name, email: form.email,
      phone: form.phone || undefined, what_to_verify: items, message: form.message || undefined,
    })
    setStatus(res.ok ? 'done' : 'error')
  }

  if (status === 'done') {
    return (
      <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-10 text-center max-w-2xl">
        <h2 className="font-display text-2xl mb-3">Verification request received</h2>
        <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">
          Someone with no stake in this sale — not the developer, not a broker, not anyone connected to you locally — will check what you asked for and send a written report to your email.
        </p>
      </div>
    )
  }

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-7 md:p-10 max-w-3xl">
      <h2 className="font-display text-3xl mb-2">Get a second opinion, from no one's cousin</h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--ink)_60%,transparent)] mb-8">
        A relative "on the ground" often has an undisclosed reason to say a deal looks fine. This is a verifier with no relationship to the developer, the seller, or you — just a written report on exactly what you asked them to check.
      </p>

      <div className="mb-6">
        <span className="block text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-3">What should we verify?</span>
        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2.5">
          {VERIFY_ITEMS.map((v) => (
            <label key={v.key} className="flex items-start gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" checked={items.includes(v.key)} onChange={() => toggle(v.key)} className="mt-0.5" />
              <span>{v.label}</span>
            </label>
          ))}
        </div>
      </div>

      <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
        placeholder="Anything specific you want checked? (optional)" rows={2}
        className="w-full border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm mb-4 focus:outline-none focus:border-[var(--ink)]" />

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <input
          placeholder="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        />
        <input
          placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        />
        <input
          placeholder="Phone (optional)" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
        />
      </div>

      {status === 'error' && <p className="text-[var(--terra)] text-sm mb-4">Something went wrong — please try again or WhatsApp us directly.</p>}

      <button
        onClick={submit} disabled={!form.full_name || !form.email || status === 'submitting'}
        className="min-h-11 px-8 py-3.5 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.2em] uppercase disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {status === 'submitting' ? 'Sending…' : 'Request independent verification'}
      </button>
    </div>
  )
}
