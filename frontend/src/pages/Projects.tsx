import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  fetchProjects, fetchSavedProjects, saveProject, unsaveProject, trackEvent,
  type Project,
} from '../lib/api'
import { useApp } from '../context/AppState'
import { fmt, GOAL_META, PROPERTY_TYPE_META } from '../lib/constants'
import { useReveal } from '../lib/useReveal'
import { getSessionId, getRecentlyViewed, type RecentProject } from '../lib/session'
import { POSSESSION_META, possessionStatus, pricePerSqft, mapUrl, timeAgo, whatsappUrl, type PossessionKey } from '../lib/listings'
import ProjectsMap from '../components/ProjectsMap'
import { BedIcon, RulerIcon, TrendUpIcon, ClockIcon, ExpandIcon, HeartIcon, WhatsAppIcon } from '../components/Icons'

type SortKey = 'recommended' | 'newest' | 'featured' | 'price_asc' | 'price_desc' | 'yield_desc' | 'possession_asc' | 'name_asc' | 'name_desc'
type ViewMode = 'grid' | 'list' | 'map'

const BUDGET_BANDS = [
  { key: 'any', label: 'Any budget', min: undefined as number | undefined, max: undefined as number | undefined },
  { key: 'u1', label: 'Under ₹1 Cr', min: undefined, max: 10_000_000 },
  { key: '1-2', label: '₹1 – 2 Cr', min: 10_000_000, max: 20_000_000 },
  { key: '2-4', label: '₹2 – 4 Cr', min: 20_000_000, max: 40_000_000 },
  { key: '4-8', label: '₹4 – 8 Cr', min: 40_000_000, max: 80_000_000 },
  { key: '8plus', label: '₹8 Cr+', min: 80_000_000, max: undefined },
]

const AREA_BANDS = [
  { key: 'any', label: 'Any size', min: undefined as number | undefined, max: undefined as number | undefined },
  { key: 'u1000', label: 'Under 1,000 sq ft', min: undefined, max: 1000 },
  { key: '1000-2000', label: '1,000 – 2,000 sq ft', min: 1000, max: 2000 },
  { key: '2000-3500', label: '2,000 – 3,500 sq ft', min: 2000, max: 3500 },
  { key: '3500plus', label: '3,500+ sq ft', min: 3500, max: undefined },
]

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'featured', label: 'Featured first' },
  { key: 'newest', label: 'Newest listings' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'yield_desc', label: 'Yield: high to low' },
  { key: 'possession_asc', label: 'Possession: soonest' },
  { key: 'name_asc', label: 'Name: A to Z' },
  { key: 'name_desc', label: 'Name: Z to A' },
]

function priceLabel(p: Project, audience: string, usd: number) {
  const cr = (n: number) => (n / 10000000).toFixed(2)
  const base = `₹ ${cr(Number(p.price_min_inr))} – ${cr(Number(p.price_max_inr))} Cr`
  if (audience === 'nri') {
    const lo = Math.round(Number(p.price_min_inr) / usd / 1000)
    const hi = Math.round(Number(p.price_max_inr) / usd / 1000)
    return `${base} · $${fmt(lo)}k – $${fmt(hi)}k`
  }
  return base
}

function recommendationScore(p: Project, markets: Record<string, number>, angles: Record<string, number>) {
  const angle = p.presentation?.angle || ''
  return (markets[p.micro_market] || 0) * 3 + (angles[angle] || 0) * 2 + (p.rera_verified ? 1 : 0)
}

function sortProjects(list: Project[], sort: SortKey, markets: Record<string, number>, angles: Record<string, number>) {
  const arr = [...list]
  switch (sort) {
    case 'featured': return arr.sort((a, b) => Number(b.featured) - Number(a.featured))
    case 'newest': return arr.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    case 'price_asc': return arr.sort((a, b) => Number(a.price_min_inr) - Number(b.price_min_inr))
    case 'price_desc': return arr.sort((a, b) => Number(b.price_max_inr) - Number(a.price_max_inr))
    case 'yield_desc': return arr.sort((a, b) => Number(b.expected_yield) - Number(a.expected_yield))
    case 'possession_asc': return arr.sort((a, b) => new Date(a.possession_by).getTime() - new Date(b.possession_by).getTime())
    case 'name_asc': return arr.sort((a, b) => a.name.localeCompare(b.name))
    case 'name_desc': return arr.sort((a, b) => b.name.localeCompare(a.name))
    default: return arr.sort((a, b) => recommendationScore(b, markets, angles) - recommendationScore(a, markets, angles))
  }
}

function cardImages(p: Project): string[] {
  const fromMedia = (p.media || []).filter((m) => m.kind === 'hero' || m.kind === 'gallery').map((m) => m.url)
  if (fromMedia.length) return fromMedia
  if (p.gallery_urls?.length) return p.gallery_urls
  return p.hero_image_url ? [p.hero_image_url] : []
}

function AuthorRow({ p }: { p: Project }) {
  return (
    <div className="flex items-center gap-1.5 text-[12px] text-[color-mix(in_srgb,var(--ink)_40%,transparent)] mt-2">
      <span className="w-5 h-5 rounded-full bg-[var(--ink)] text-[var(--gold-bright)] flex items-center justify-center text-[11px] font-semibold shrink-0">Y</span>
      <span>Listed by Y-AXIS</span>
      <span aria-hidden>·</span>
      <ClockIcon />
      <span>{timeAgo(p.created_at)}</span>
    </div>
  )
}

function RecentStrip({ recent }: { recent: RecentProject[] }) {
  if (!recent.length) return null
  return (
    <div className="mb-10">
      <p className="text-[12px] tracking-[0.3em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mb-3">Recently viewed</p>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {recent.map((r) => (
          <Link
            key={r.slug} to={`/projects/${r.slug}`}
            className="shrink-0 border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] px-4 py-2.5 text-[14px] hover:bg-[var(--cream-2)] transition-colors whitespace-nowrap"
          >
            <span className="font-medium">{r.name}</span>
            <span className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)]"> · {r.micro_market}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

function FeaturedStrip({ projects, audience, usd }: { projects: Project[]; audience: string; usd: number }) {
  if (!projects.length) return null
  return (
    <div className="mb-10">
      <p className="text-[12px] tracking-[0.3em] uppercase text-[var(--terra)] mb-3">Featured listings</p>
      <div className="flex gap-4 overflow-x-auto pb-1">
        {projects.map((p) => {
          const accent = p.presentation?.accent || 'var(--gold)'
          const images = cardImages(p)
          return (
            <Link
              key={p.id} to={`/projects/${p.slug}`}
              className="shrink-0 w-72 border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] bg-[var(--cream)] hover:bg-[var(--cream-2)] transition-colors flex flex-col"
            >
              {images.length ? (
                <img src={images[0]} alt={p.name} loading="lazy" className="w-full h-32 object-cover" />
              ) : (
                <div className="h-2" style={{ background: accent }} />
              )}
              <div className="p-4">
                <div className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_50%,transparent)] mb-1">{p.micro_market}</div>
                <div className="font-display text-lg mb-2 truncate">{p.name}</div>
                <div className="text-[14px] flex justify-between items-baseline">
                  <span>{priceLabel(p, audience, usd)}</span>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function FilterSelect({ value, onChange, options, ariaLabel }: {
  value: string; onChange: (v: string) => void
  options: { value: string; label: string }[]; ariaLabel: string
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
      className="min-h-11 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2.5 text-[12px] tracking-[0.1em] uppercase focus:outline-none focus:border-[var(--ink)]"
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

function ChipGroup({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mr-1 w-full sm:w-auto">{label}</span>
      <button
        onClick={() => onChange('all')}
        className={`min-h-9 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${value === 'all' ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}
      >
        All
      </button>
      {options.map((o) => (
        <button
          key={o.value} onClick={() => onChange(o.value)}
          className={`min-h-9 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${value === o.value ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function MultiChipGroup({ label, values, onToggle, options }: {
  label: string; values: string[]; onToggle: (v: string) => void
  options: string[]
}) {
  if (!options.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] mr-1 w-full sm:w-auto">{label}</span>
      {options.map((o) => {
        const active = values.includes(o)
        return (
          <button
            key={o} onClick={() => onToggle(o)} aria-pressed={active}
            className={`min-h-9 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border transition-colors ${active ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'}`}
          >
            {o}
          </button>
        )
      })}
    </div>
  )
}

function PossessionBadge({ p }: { p: Project }) {
  const meta = POSSESSION_META[possessionStatus(p)]
  return (
    <span className="px-2 py-1 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] inline-flex items-center gap-1.5">
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: meta.dot }} aria-hidden />
      {meta.label}
    </span>
  )
}

function FeaturedRibbon() {
  return (
    <span className="px-2 py-1 bg-[var(--terra)] text-[var(--cream)] text-[12px] tracking-[0.2em] uppercase">
      Featured
    </span>
  )
}

export default function Projects() {
  const { audience, rates } = useApp()
  const sessionId = useMemo(() => getSessionId(), [])
  const [searchParams, setSearchParams] = useSearchParams()
  const [projects, setProjects] = useState<Project[]>([])
  const [loaded, setLoaded] = useState(false)
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [view, setView] = useState<ViewMode>('grid')
  const [lightbox, setLightbox] = useState<{ images: string[]; name: string; index: number } | null>(null)
  const recent = useMemo(() => getRecentlyViewed(), [])

  // Every filter below is seeded from the URL and written back to it (see the
  // sync effect further down) — so a filtered view can be reloaded, bookmarked,
  // or shared (e.g. by an advisor sending a buyer "here's what I mean") and the
  // exact same set of projects comes back.
  const [search, setSearch] = useState(searchParams.get('q') || '')
  const [market, setMarket] = useState(searchParams.get('market') || 'all')
  const [propertyType, setPropertyType] = useState(searchParams.get('propertyType') || 'all')
  const [developer, setDeveloper] = useState(searchParams.get('developer') || 'all')
  const [goal, setGoal] = useState(searchParams.get('goal') || 'all')
  const [config, setConfig] = useState(searchParams.get('config') || 'all')
  const [budget, setBudget] = useState(searchParams.get('budget') || 'any')
  const [area, setArea] = useState(searchParams.get('area') || 'any')
  const [possession, setPossession] = useState<PossessionKey>((searchParams.get('possession') as PossessionKey) || 'any')
  const [amenities, setAmenities] = useState<string[]>(searchParams.get('amenities')?.split(',').filter(Boolean) || [])
  const [reraOnly, setReraOnly] = useState(searchParams.get('rera') === '1')
  const [featuredOnly, setFeaturedOnly] = useState(searchParams.get('featured') === '1')
  const [sort, setSort] = useState<SortKey>((searchParams.get('sort') as SortKey) || 'recommended')

  // Keep the URL in sync with the filter state (replace, not push, so every
  // keystroke/toggle doesn't add a back-button stop) — defaults are omitted
  // entirely so the unfiltered page keeps a clean /projects URL.
  useEffect(() => {
    const next = new URLSearchParams()
    if (search) next.set('q', search)
    if (market !== 'all') next.set('market', market)
    if (propertyType !== 'all') next.set('propertyType', propertyType)
    if (developer !== 'all') next.set('developer', developer)
    if (goal !== 'all') next.set('goal', goal)
    if (config !== 'all') next.set('config', config)
    if (budget !== 'any') next.set('budget', budget)
    if (area !== 'any') next.set('area', area)
    if (possession !== 'any') next.set('possession', possession)
    if (amenities.length) next.set('amenities', amenities.join(','))
    if (reraOnly) next.set('rera', '1')
    if (featuredOnly) next.set('featured', '1')
    if (sort !== 'recommended') next.set('sort', sort)
    setSearchParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, market, propertyType, developer, goal, config, budget, area, possession, amenities, reraOnly, featuredOnly, sort])

  useEffect(() => {
    fetchProjects().then((p) => { setProjects(p); setLoaded(true) })
    fetchSavedProjects(sessionId).then((p) => setSavedIds(new Set(p.map((x) => x.id))))
  }, [sessionId])
  useReveal([loaded, view])

  // debounced behaviour signal — track meaningful filter usage, not every keystroke
  const filterDebounce = useRef<ReturnType<typeof setTimeout>>()
  const isFirstFilter = useRef(true)
  useEffect(() => {
    if (isFirstFilter.current) { isFirstFilter.current = false; return }
    clearTimeout(filterDebounce.current)
    filterDebounce.current = setTimeout(() => {
      trackEvent(sessionId, 'filter_applied', undefined, { market, propertyType, developer, goal, config, budget, area, possession, amenities, reraOnly, featuredOnly, sort })
    }, 700)
    return () => clearTimeout(filterDebounce.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, market, propertyType, developer, goal, config, budget, area, possession, amenities, reraOnly, featuredOnly, sort])

  const markets = useMemo(() => [...new Set(projects.map((p) => p.micro_market))].sort(), [projects])
  const propertyTypes = useMemo(() => [...new Set(projects.map((p) => p.property_type).filter(Boolean))] as string[], [projects])
  const developers = useMemo(() => [...new Set(projects.map((p) => p.developer_name).filter(Boolean))].sort() as string[], [projects])
  const configs = useMemo(() => [...new Set(projects.flatMap((p) => p.configs || []))], [projects])
  const amenityOptions = useMemo(() => [...new Set(projects.flatMap((p) => p.amenities || []))].sort(), [projects])

  const recentSignals = useMemo(() => {
    const markets: Record<string, number> = {}
    const angles: Record<string, number> = {}
    for (const r of recent) {
      markets[r.micro_market] = (markets[r.micro_market] || 0) + 1
      if (r.angle) angles[r.angle] = (angles[r.angle] || 0) + 1
    }
    return { markets, angles }
  }, [recent])

  function toggleAmenity(a: string) {
    setAmenities((prev) => prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a])
  }

  const filtered = useMemo(() => {
    const priceBand = BUDGET_BANDS.find((b) => b.key === budget)
    const areaBand = AREA_BANDS.find((b) => b.key === area)
    const q = search.trim().toLowerCase()
    const list = projects.filter((p) => {
      if (q && !`${p.name} ${p.micro_market}`.toLowerCase().includes(q)) return false
      if (market !== 'all' && p.micro_market !== market) return false
      if (propertyType !== 'all' && p.property_type !== propertyType) return false
      if (developer !== 'all' && p.developer_name !== developer) return false
      if (goal !== 'all' && p.presentation?.angle !== goal) return false
      if (config !== 'all' && !(p.configs || []).includes(config)) return false
      if (reraOnly && !p.rera_verified) return false
      if (featuredOnly && !p.featured) return false
      if (possession !== 'any' && possessionStatus(p) !== possession) return false
      if (!amenities.every((a) => (p.amenities || []).includes(a))) return false
      if (priceBand?.min !== undefined && Number(p.price_max_inr) < priceBand.min) return false
      if (priceBand?.max !== undefined && Number(p.price_min_inr) > priceBand.max) return false
      if (areaBand?.min !== undefined && (p.area_sqft_max ?? Infinity) < areaBand.min) return false
      if (areaBand?.max !== undefined && (p.area_sqft_min ?? 0) > areaBand.max) return false
      return true
    })
    return sortProjects(list, sort, recentSignals.markets, recentSignals.angles)
  }, [projects, search, market, propertyType, developer, goal, config, budget, area, possession, amenities, reraOnly, featuredOnly, sort, recentSignals])

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = []
    if (search) chips.push({ key: 'search', label: `"${search}"`, onRemove: () => setSearch('') })
    if (market !== 'all') chips.push({ key: 'market', label: market, onRemove: () => setMarket('all') })
    if (propertyType !== 'all') chips.push({ key: 'ptype', label: PROPERTY_TYPE_META[propertyType] || propertyType, onRemove: () => setPropertyType('all') })
    if (developer !== 'all') chips.push({ key: 'dev', label: developer, onRemove: () => setDeveloper('all') })
    if (goal !== 'all') chips.push({ key: 'goal', label: GOAL_META[goal]?.short || goal, onRemove: () => setGoal('all') })
    if (config !== 'all') chips.push({ key: 'config', label: config, onRemove: () => setConfig('all') })
    if (budget !== 'any') chips.push({ key: 'budget', label: BUDGET_BANDS.find((b) => b.key === budget)?.label || budget, onRemove: () => setBudget('any') })
    if (area !== 'any') chips.push({ key: 'area', label: AREA_BANDS.find((b) => b.key === area)?.label || area, onRemove: () => setArea('any') })
    if (possession !== 'any') chips.push({ key: 'possession', label: POSSESSION_META[possession].label, onRemove: () => setPossession('any') })
    if (reraOnly) chips.push({ key: 'rera', label: 'RERA verified', onRemove: () => setReraOnly(false) })
    if (featuredOnly) chips.push({ key: 'featured', label: 'Featured', onRemove: () => setFeaturedOnly(false) })
    for (const a of amenities) chips.push({ key: `am-${a}`, label: a, onRemove: () => toggleAmenity(a) })
    return chips
  }, [search, market, propertyType, developer, goal, config, budget, area, possession, reraOnly, featuredOnly, amenities])

  function clearFilters() {
    setSearch(''); setMarket('all'); setPropertyType('all'); setDeveloper('all'); setGoal('all'); setConfig('all')
    setBudget('any'); setArea('any'); setPossession('any'); setAmenities([]); setReraOnly(false); setFeaturedOnly(false)
  }

  async function toggleSave(p: Project) {
    const isSaved = savedIds.has(p.id)
    setSavedIds((s) => {
      const next = new Set(s)
      isSaved ? next.delete(p.id) : next.add(p.id)
      return next
    })
    trackEvent(sessionId, isSaved ? 'unsave' : 'save', p.id)
    if (isSaved) await unsaveProject(sessionId, p.id)
    else await saveProject(sessionId, p.id)
  }

  function toggleCompare(p: Project) {
    setCompareIds((ids) => {
      if (ids.includes(p.id)) {
        trackEvent(sessionId, 'compare_remove', p.id)
        return ids.filter((id) => id !== p.id)
      }
      if (ids.length >= 3) return ids
      trackEvent(sessionId, 'compare_add', p.id)
      return [...ids, p.id]
    })
  }

  const compareProjects = compareIds.map((id) => projects.find((p) => p.id === id)).filter(Boolean) as Project[]
  const featuredProjects = useMemo(() => projects.filter((p) => p.featured), [projects])

  return (
    <main className={`max-w-7xl mx-auto px-6 py-20 ${compareIds.length >= 2 && !compareOpen ? 'pb-32' : ''}`}>
      <p className="text-[12px] tracking-[0.35em] uppercase text-[var(--terra)] mb-4">
        Channel partner · Curated inventory
      </p>
      <h1 className="font-display font-light text-4xl md:text-6xl mb-4">
        Every project, <em className="font-medium">verified before showcased.</em>
      </h1>
      <p className="max-w-xl text-[15px] text-[color-mix(in_srgb,var(--ink)_70%,transparent)] mb-14">
        {audience === 'nri'
          ? 'Each listing below has been site-visited by our team, RERA-checked, and priced in your currency. Video walkthroughs available in your time zone.'
          : 'Each listing below has been site-visited by our team and RERA-checked. Book a site visit at your convenience.'}
      </p>

      <RecentStrip recent={recent} />
      <FeaturedStrip projects={featuredProjects} audience={audience} usd={rates.USD ?? 90} />

      {/* toolbar */}
      <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] p-5 mb-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or micro-market…"
            className="min-h-11 flex-1 min-w-[200px] border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--ink)]"
          />
          <FilterSelect ariaLabel="Micro-market" value={market} onChange={setMarket}
            options={[{ value: 'all', label: 'All micro-markets' }, ...markets.map((m) => ({ value: m, label: m }))]} />
          <FilterSelect ariaLabel="Buying goal" value={goal} onChange={setGoal}
            options={[{ value: 'all', label: 'Any buying goal' }, ...Object.entries(GOAL_META).map(([k, v]) => ({ value: k, label: v.label }))]} />
          <FilterSelect ariaLabel="Budget" value={budget} onChange={setBudget}
            options={BUDGET_BANDS.map((b) => ({ value: b.key, label: b.label }))} />
          <FilterSelect ariaLabel="Area" value={area} onChange={setArea}
            options={AREA_BANDS.map((b) => ({ value: b.key, label: b.label }))} />
          <FilterSelect ariaLabel="Possession" value={possession} onChange={(v) => setPossession(v as PossessionKey)}
            options={(Object.entries(POSSESSION_META) as [PossessionKey, typeof POSSESSION_META[PossessionKey]][]).map(([k, v]) => ({ value: k, label: v.label }))} />
          <FilterSelect ariaLabel="Sort" value={sort} onChange={(v) => setSort(v as SortKey)}
            options={SORTS.map((s) => ({ value: s.key, label: s.label }))} />
        </div>

        <ChipGroup label="Property type" value={propertyType} onChange={setPropertyType}
          options={propertyTypes.map((t) => ({ value: t, label: PROPERTY_TYPE_META[t] || t }))} />

        <ChipGroup label="Developer" value={developer} onChange={setDeveloper}
          options={developers.map((d) => ({ value: d, label: d }))} />

        <ChipGroup label="Config" value={config} onChange={setConfig}
          options={configs.map((c) => ({ value: c, label: c }))} />

        <MultiChipGroup label="Amenities" values={amenities} onToggle={toggleAmenity} options={amenityOptions} />

        <div className="flex flex-wrap items-center gap-2">
          <label className="min-h-9 flex items-center gap-2 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] cursor-pointer">
            <input type="checkbox" checked={reraOnly} onChange={(e) => setReraOnly(e.target.checked)} className="accent-[var(--ink)]" />
            RERA verified only
          </label>
          <label className="min-h-9 flex items-center gap-2 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] cursor-pointer">
            <input type="checkbox" checked={featuredOnly} onChange={(e) => setFeaturedOnly(e.target.checked)} className="accent-[var(--ink)]" />
            Featured only
          </label>
          {!!activeChips.length && (
            <button onClick={clearFilters} className="min-h-9 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase text-[var(--terra)] hover:underline ml-auto">
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {/* active filter chips */}
      {!!activeChips.length && (
        <div className="flex flex-wrap gap-2 mb-6">
          {activeChips.map((c) => (
            <button
              key={c.key} onClick={c.onRemove}
              className="min-h-9 flex items-center gap-2 pl-3 pr-2 py-1.5 text-[14px] bg-[var(--ink)] text-[var(--gold-bright)]"
            >
              {c.label}
              <span aria-hidden className="text-[14px] leading-none">×</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
        <p className="text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">
          Showing {filtered.length} of {projects.length} project{projects.length === 1 ? '' : 's'}
        </p>
        <div className="flex gap-px bg-[color-mix(in_srgb,var(--ink)_20%,transparent)] border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] text-[12px] tracking-[0.15em] uppercase">
          {(['grid', 'list', 'map'] as const).map((v) => (
            <button
              key={v} onClick={() => setView(v)} aria-pressed={view === v} aria-label={`${v} view`}
              className={`min-h-9 px-4 ${view === v ? 'bg-[var(--ink)] text-[var(--gold-bright)]' : 'bg-[var(--cream)]'}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {loaded && projects.length === 0 && (
        <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-10 text-center text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">
          Inventory is being updated. Speak to an advisor for current availability.
        </div>
      )}
      {loaded && projects.length > 0 && filtered.length === 0 && (
        <div className="border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] p-10 text-center text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">
          No projects match these filters.{' '}
          <button onClick={clearFilters} className="text-[var(--terra)] underline">Clear filters</button>
        </div>
      )}

      {view === 'grid' && (
        <div className="grid md:grid-cols-3 gap-6 mb-16">
          {filtered.map((p) => (
            <GridCard
              key={p.id} p={p} audience={audience} usd={rates.USD ?? 90}
              isSaved={savedIds.has(p.id)} isComparing={compareIds.includes(p.id)}
              compareFull={compareIds.length >= 3}
              onSave={() => toggleSave(p)} onCompare={() => toggleCompare(p)}
              onPreview={(images, index) => setLightbox({ images, name: p.name, index })}
            />
          ))}
        </div>
      )}
      {view === 'list' && (
        <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] divide-y divide-[color-mix(in_srgb,var(--ink)_15%,transparent)] mb-16">
          {filtered.map((p) => (
            <ListRow
              key={p.id} p={p} audience={audience} usd={rates.USD ?? 90}
              isSaved={savedIds.has(p.id)} isComparing={compareIds.includes(p.id)}
              compareFull={compareIds.length >= 3}
              onSave={() => toggleSave(p)} onCompare={() => toggleCompare(p)}
              onPreview={(images, index) => setLightbox({ images, name: p.name, index })}
            />
          ))}
        </div>
      )}
      {view === 'map' && (
        <div className="mb-16">
          <ProjectsMap projects={filtered} audience={audience} usd={rates.USD ?? 90} />
        </div>
      )}

      {/* compare tray */}
      {compareIds.length >= 2 && !compareOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--ink)] text-[var(--cream)] px-6 py-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <span className="text-sm">{compareIds.length} projects selected to compare</span>
            <div className="flex gap-3">
              <button onClick={() => setCompareIds([])} className="text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--cream)_60%,transparent)] hover:text-[var(--cream)]">
                Clear
              </button>
              <button
                onClick={() => setCompareOpen(true)}
                className="min-h-11 px-5 py-2.5 bg-[var(--gold)] text-[var(--ink)] text-[12px] tracking-[0.2em] uppercase hover:bg-[var(--gold-bright)] transition-colors"
              >
                Compare now
              </button>
            </div>
          </div>
        </div>
      )}

      {compareOpen && (
        <CompareModal
          projects={compareProjects}
          audience={audience}
          usd={rates.USD ?? 90}
          onClose={() => setCompareOpen(false)}
          onRemove={(p) => setCompareIds((ids) => ids.filter((id) => id !== p.id))}
        />
      )}

      {lightbox && (
        <Lightbox images={lightbox.images} name={lightbox.name} startIndex={lightbox.index} onClose={() => setLightbox(null)} />
      )}
    </main>
  )
}

interface CardProps {
  p: Project; audience: string; usd: number
  isSaved: boolean; isComparing: boolean; compareFull: boolean
  onSave: () => void; onCompare: () => void; onPreview: (images: string[], index: number) => void
}

function CardCarousel({ images, name, idx, setIdx, heightClass, onPreview }: {
  images: string[]; name: string; idx: number; setIdx: (fn: (i: number) => number) => void
  heightClass: string; onPreview: () => void
}) {
  return (
    <div className={`relative overflow-hidden shrink-0 ${heightClass}`}>
      <img src={images[idx % images.length]} alt={name} loading="lazy" className="w-full h-full object-cover" />
      <button
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onPreview() }}
        aria-label={`Preview photos of ${name}`}
        className="absolute top-2 left-2 z-10 w-8 h-8 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_55%,transparent)] text-[var(--cream)] hover:bg-[color-mix(in_srgb,var(--ink)_80%,transparent)] transition-colors"
      >
        <ExpandIcon />
      </button>
      {images.length > 1 && (
        <>
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setIdx((i) => (i - 1 + images.length) % images.length) }}
            aria-label="Previous photo"
            className="absolute left-1.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[var(--cream)] hover:bg-[color-mix(in_srgb,var(--ink)_70%,transparent)] transition-colors text-lg leading-none"
          >‹</button>
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setIdx((i) => (i + 1) % images.length) }}
            aria-label="Next photo"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[var(--cream)] hover:bg-[color-mix(in_srgb,var(--ink)_70%,transparent)] transition-colors text-lg leading-none"
          >›</button>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex gap-1">
            {images.map((_, i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i === idx % images.length ? 'var(--cream)' : 'rgba(245,240,230,0.45)' }} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function GridCard({ p, audience, usd, isSaved, isComparing, compareFull, onSave, onCompare, onPreview }: CardProps) {
  const accent = p.presentation?.accent || 'var(--gold)'
  const goalMeta = p.presentation?.angle ? GOAL_META[p.presentation.angle] : undefined
  const psf = pricePerSqft(p)
  const images = cardImages(p)
  const [idx, setIdx] = useState(0)
  const showImage = images.length > 0

  return (
    <div className="sr relative border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] bg-[var(--cream)] hover:bg-[var(--cream-2)] transition-colors flex flex-col group">
      <button
        onClick={onSave}
        aria-label={isSaved ? `Remove ${p.name} from saved` : `Save ${p.name}`}
        aria-pressed={isSaved}
        className={`absolute z-10 w-10 h-10 flex items-center justify-center bg-[color-mix(in_srgb,var(--cream)_90%,transparent)] border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] backdrop-blur hover:border-[var(--ink)] transition-colors ${showImage ? 'top-40 right-4' : 'top-4 right-4'}`}
        style={{ color: isSaved ? 'var(--terra)' : 'var(--ink)' }}
      >
        <HeartIcon filled={isSaved} />
      </button>

      <Link to={`/projects/${p.slug}`} className="flex flex-col flex-1">
        {showImage ? (
          <CardCarousel images={images} name={p.name} idx={idx} setIdx={setIdx} heightClass="h-44" onPreview={() => onPreview(images, idx)} />
        ) : (
          <div className="h-2" style={{ background: accent }} />
        )}
        <div className="p-7 flex flex-col flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-4 text-[12px] tracking-[0.25em] uppercase pr-10">
            {p.featured && <FeaturedRibbon />}
            <span className="px-2 py-1 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{p.micro_market}</span>
            {p.property_type && <span className="px-2 py-1 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{PROPERTY_TYPE_META[p.property_type] || p.property_type}</span>}
            {p.developer_name && <span className="px-2 py-1 border border-[color-mix(in_srgb,var(--ink)_25%,transparent)] text-[color-mix(in_srgb,var(--ink)_60%,transparent)]">{p.developer_name}</span>}
            {p.rera_verified && <span className="px-2 py-1 bg-[var(--ink)] text-[var(--gold-bright)]">RERA ✓</span>}
          </div>
          <h2 className="font-display text-2xl mb-1 group-hover:text-[var(--ink-3)]">{p.name}</h2>
          <p className="font-display text-sm italic mb-4" style={{ color: accent }}>
            {p.presentation?.tagline}
          </p>
          <p className="text-[15px] text-[color-mix(in_srgb,var(--ink)_65%,transparent)] leading-relaxed mb-4 flex-1">{p.summary}</p>

          <div className="mb-4"><PossessionBadge p={p} /></div>

          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[14px] text-[color-mix(in_srgb,var(--ink)_55%,transparent)] mb-4">
            {goalMeta && <span>{goalMeta.short}</span>}
            {!!p.configs?.length && <span className="inline-flex items-center gap-1"><BedIcon />{p.configs.join(' / ')}</span>}
            {!!p.expected_yield && <span className="inline-flex items-center gap-1"><TrendUpIcon />{Number(p.expected_yield)}% yield</span>}
            {psf && <span className="inline-flex items-center gap-1"><RulerIcon />₹{fmt(psf)}/sq ft</span>}
          </div>

          <div className="text-[15px] border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)] pt-4 flex justify-between items-baseline">
            <span className="font-display">{priceLabel(p, audience, usd)}</span>
            <span className="text-[var(--terra)] text-[12px] tracking-[0.2em] uppercase">View →</span>
          </div>
          <AuthorRow p={p} />
        </div>
      </Link>

      <div className="flex items-center gap-3 mx-7 mb-6">
        <button
          onClick={onCompare}
          disabled={!isComparing && compareFull}
          className={`min-h-9 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
            isComparing ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'
          }`}
        >
          {isComparing ? '✓ Comparing' : '+ Compare'}
        </button>
        <a
          href={mapUrl(p)} target="_blank" rel="noreferrer"
          className="min-h-9 flex items-center px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase text-[color-mix(in_srgb,var(--ink)_55%,transparent)] hover:text-[var(--ink)] transition-colors"
        >
          Map ↗
        </a>
        <a
          href={whatsappUrl(p, audience)} target="_blank" rel="noreferrer"
          aria-label={`WhatsApp about ${p.name}`}
          className="min-h-9 min-w-9 flex items-center justify-center px-2 py-1.5 ml-auto text-[#25D366] hover:opacity-75 transition-opacity"
        >
          <WhatsAppIcon />
        </a>
      </div>
    </div>
  )
}

function ListRow({ p, audience, usd, isSaved, isComparing, compareFull, onSave, onCompare, onPreview }: CardProps) {
  const accent = p.presentation?.accent || 'var(--gold)'
  const goalMeta = p.presentation?.angle ? GOAL_META[p.presentation.angle] : undefined
  const psf = pricePerSqft(p)
  const images = cardImages(p)
  const [idx, setIdx] = useState(0)
  const showImage = images.length > 0

  return (
    <div className="sr flex flex-col sm:flex-row hover:bg-[var(--cream-2)] transition-colors">
      {showImage ? (
        <CardCarousel images={images} name={p.name} idx={idx} setIdx={setIdx} heightClass="h-32 w-full sm:w-32" onPreview={() => onPreview(images, idx)} />
      ) : (
        <div className="h-1.5 sm:h-auto sm:w-1.5 shrink-0" style={{ background: accent }} />
      )}
      <Link to={`/projects/${p.slug}`} className="flex-1 flex flex-col md:flex-row md:items-center gap-4 p-6">
        <div className="md:w-64 shrink-0">
          <div className="flex flex-wrap items-center gap-2 mb-2 text-[12px] tracking-[0.2em] uppercase">
            {p.featured && <FeaturedRibbon />}
            <span className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">{p.micro_market}</span>
            {p.property_type && <span className="text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">· {PROPERTY_TYPE_META[p.property_type] || p.property_type}</span>}
            {p.rera_verified && <span className="px-1.5 py-0.5 bg-[var(--ink)] text-[var(--gold-bright)]">RERA ✓</span>}
          </div>
          <h2 className="font-display text-xl">{p.name}</h2>
          <p className="font-display text-sm italic" style={{ color: accent }}>{p.presentation?.tagline}</p>
          <AuthorRow p={p} />
        </div>
        <div className="flex-1 flex flex-wrap gap-x-8 gap-y-2 text-[14px]">
          <div>
            <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Price</div>
            <div className="font-display text-base">{priceLabel(p, audience, usd)}</div>
          </div>
          {!!p.configs?.length && (
            <div>
              <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Config</div>
              <div className="inline-flex items-center gap-1"><BedIcon />{p.configs.join(' / ')}</div>
            </div>
          )}
          {!!p.expected_yield && (
            <div>
              <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Yield</div>
              <div className="inline-flex items-center gap-1"><TrendUpIcon />{Number(p.expected_yield)}%</div>
            </div>
          )}
          {psf && (
            <div>
              <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Rate</div>
              <div className="inline-flex items-center gap-1"><RulerIcon />₹{fmt(psf)}/sq ft</div>
            </div>
          )}
          {p.developer_name && (
            <div>
              <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Developer</div>
              <div>{p.developer_name}</div>
            </div>
          )}
          {goalMeta && (
            <div>
              <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Goal</div>
              <div>{goalMeta.short}</div>
            </div>
          )}
          <div>
            <div className="text-[color-mix(in_srgb,var(--ink)_45%,transparent)] text-[12px] uppercase tracking-[0.15em] mb-0.5">Status</div>
            <PossessionBadge p={p} />
          </div>
        </div>
      </Link>
      <div className="flex sm:flex-col items-center sm:items-end justify-end gap-2 p-6 sm:pl-0 shrink-0">
        <div className="flex gap-2">
          <button
            onClick={onSave}
            aria-label={isSaved ? `Remove ${p.name} from saved` : `Save ${p.name}`}
            aria-pressed={isSaved}
            className="w-10 h-10 flex items-center justify-center border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] hover:border-[var(--ink)] transition-colors"
            style={{ color: isSaved ? 'var(--terra)' : 'var(--ink)' }}
          >
            <HeartIcon filled={isSaved} />
          </button>
          <a
            href={whatsappUrl(p, audience)} target="_blank" rel="noreferrer"
            aria-label={`WhatsApp about ${p.name}`}
            className="w-10 h-10 flex items-center justify-center border border-[color-mix(in_srgb,var(--ink)_20%,transparent)] text-[#25D366] hover:border-[var(--ink)] transition-colors"
          >
            <WhatsAppIcon />
          </a>
        </div>
        <button
          onClick={onCompare}
          disabled={!isComparing && compareFull}
          className={`min-h-9 px-3 py-1.5 text-[12px] tracking-[0.1em] uppercase border whitespace-nowrap transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
            isComparing ? 'bg-[var(--ink)] text-[var(--gold-bright)] border-[var(--ink)]' : 'border-[color-mix(in_srgb,var(--ink)_25%,transparent)] hover:border-[color-mix(in_srgb,var(--ink)_50%,transparent)]'
          }`}
        >
          {isComparing ? '✓ Comparing' : '+ Compare'}
        </button>
      </div>
    </div>
  )
}

function Lightbox({ images, name, startIndex, onClose }: { images: string[]; name: string; startIndex: number; onClose: () => void }) {
  const [idx, setIdx] = useState(startIndex)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') setIdx((i) => (i - 1 + images.length) % images.length)
      if (e.key === 'ArrowRight') setIdx((i) => (i + 1) % images.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, images.length])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_90%,transparent)] p-6" onClick={onClose}>
      <button onClick={onClose} aria-label="Close preview" className="absolute top-4 right-4 sm:top-6 sm:right-6 w-11 h-11 flex items-center justify-center text-[var(--cream)] text-3xl leading-none">
        ×
      </button>
      {images.length > 1 && (
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => (i - 1 + images.length) % images.length) }}
          aria-label="Previous photo"
          className="absolute left-2 sm:left-8 w-11 h-11 flex items-center justify-center text-[var(--cream)] text-3xl leading-none"
        >‹</button>
      )}
      <img
        src={images[idx]} alt={`${name} — photo ${idx + 1} of ${images.length}`}
        className="max-h-[85vh] max-w-[90vw] object-contain" onClick={(e) => e.stopPropagation()}
      />
      {images.length > 1 && (
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => (i + 1) % images.length) }}
          aria-label="Next photo"
          className="absolute right-2 sm:right-8 w-11 h-11 flex items-center justify-center text-[var(--cream)] text-3xl leading-none"
        >›</button>
      )}
      {images.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[color-mix(in_srgb,var(--cream)_70%,transparent)] text-xs tracking-[0.15em]">
          {idx + 1} / {images.length}
        </div>
      )}
    </div>
  )
}

function CompareModal({ projects, audience, usd, onClose, onRemove }: {
  projects: Project[]; audience: string; usd: number
  onClose: () => void; onRemove: (p: Project) => void
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rows: { label: string; render: (p: Project) => React.ReactNode }[] = [
    { label: 'Property type', render: (p) => p.property_type ? (PROPERTY_TYPE_META[p.property_type] || p.property_type) : '—' },
    { label: 'Micro-market', render: (p) => p.micro_market },
    { label: 'Price', render: (p) => priceLabel(p, audience, usd) },
    { label: 'Rate', render: (p) => { const psf = pricePerSqft(p); return psf ? `₹${fmt(psf)}/sq ft` : '—' } },
    { label: 'Configuration', render: (p) => p.configs?.join(', ') || '—' },
    { label: 'Area (sq ft)', render: (p) => p.area_sqft_min && p.area_sqft_max ? `${fmt(p.area_sqft_min)} – ${fmt(p.area_sqft_max)}` : '—' },
    { label: 'Projected yield', render: (p) => `${Number(p.expected_yield) || 0}%` },
    { label: 'Possession', render: (p) => `${POSSESSION_META[possessionStatus(p)].label} · ${new Date(p.possession_by).getFullYear()}` },
    { label: 'RERA', render: (p) => p.rera_verified ? `Verified · ${p.rera_number}` : 'Pending' },
    { label: 'Developer', render: (p) => `${p.developer_name || '—'}${p.credibility ? ` · ${p.credibility}/10` : ''}` },
    { label: 'Featured', render: (p) => p.featured ? 'Yes' : 'No' },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--ink)_60%,transparent)]" onClick={onClose} />
      <div className="relative bg-[var(--cream)] w-full sm:max-w-4xl max-h-[85vh] overflow-auto border border-[color-mix(in_srgb,var(--ink)_20%,transparent)]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[color-mix(in_srgb,var(--ink)_15%,transparent)] sticky top-0 bg-[var(--cream)]">
          <h2 className="font-display text-2xl">Compare projects</h2>
          <button onClick={onClose} aria-label="Close comparison" className="min-w-11 min-h-11 flex items-center justify-center text-[color-mix(in_srgb,var(--ink)_60%,transparent)] hover:text-[var(--ink)] text-2xl leading-none">
            ×
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className="text-left px-6 py-4 text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)] w-32">&nbsp;</th>
                {projects.map((p) => (
                  <th key={p.id} className="text-left px-6 py-4 min-w-[220px] align-top">
                    <div className="font-display text-lg mb-2">{p.name}</div>
                    <button onClick={() => onRemove(p)} className="text-[12px] tracking-[0.15em] uppercase text-[var(--terra)] hover:underline">
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                  <td className="px-6 py-4 text-[12px] tracking-[0.15em] uppercase text-[color-mix(in_srgb,var(--ink)_45%,transparent)]">{row.label}</td>
                  {projects.map((p) => (
                    <td key={p.id} className="px-6 py-4">{row.render(p)}</td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
                <td className="px-6 py-4" />
                {projects.map((p) => (
                  <td key={p.id} className="px-6 py-4">
                    <Link to={`/projects/${p.slug}`} className="inline-block px-4 py-2 border border-[var(--ink)] text-[12px] tracking-[0.15em] uppercase hover:bg-[var(--ink)] hover:text-[var(--cream)] transition-colors">
                      View →
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
