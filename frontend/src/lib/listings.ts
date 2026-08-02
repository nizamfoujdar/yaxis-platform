import type { Project } from './api'

export type PossessionKey = 'any' | 'ready' | 'new_launch' | 'under_construction'

export const POSSESSION_META: Record<PossessionKey, { label: string; dot: string }> = {
  any: { label: 'Any possession', dot: 'var(--ink)' },
  ready: { label: 'Ready to move', dot: 'var(--sage)' },
  new_launch: { label: 'New launch', dot: 'var(--gold)' },
  under_construction: { label: 'Under construction', dot: 'var(--terra)' },
}

export function possessionStatus(p: Project): Exclude<PossessionKey, 'any'> {
  const now = Date.now()
  const possessionTime = new Date(p.possession_by).getTime()
  if (possessionTime <= now) return 'ready'
  const createdTime = p.created_at ? new Date(p.created_at).getTime() : 0
  if (createdTime && now - createdTime < 90 * 24 * 3600 * 1000) return 'new_launch'
  return 'under_construction'
}

export function pricePerSqft(p: Project): number | null {
  if (!p.area_sqft_min || !p.area_sqft_max) return null
  const avgPrice = (Number(p.price_min_inr) + Number(p.price_max_inr)) / 2
  const avgArea = (p.area_sqft_min + p.area_sqft_max) / 2
  return Math.round(avgPrice / avgArea)
}

export function mapUrl(p: Project) {
  if (p.lat && p.lng) return `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=15/${p.lat}/${p.lng}`
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${p.micro_market}, ${p.city || 'Bengaluru'}`)}`
}

// Returns an iframe-embeddable URL for YouTube/Vimeo links, or null if the
// URL should be played directly via <video> instead (e.g. a raw .mp4 file).
export function videoEmbedUrl(url: string): string | null {
  const youtube = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/)
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`
  const vimeo = url.match(/vimeo\.com\/(\d+)/)
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`
  return null
}

export function timeAgo(dateStr?: string): string {
  if (!dateStr) return ''
  const days = Math.floor((Date.now() - new Date(dateStr).getTime()) / (24 * 3600 * 1000))
  if (days < 1) return 'Listed today'
  if (days === 1) return 'Listed 1 day ago'
  if (days < 30) return `Listed ${days} days ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `Listed ${months} month${months > 1 ? 's' : ''} ago`
  const years = Math.floor(months / 12)
  return `Listed ${years} year${years > 1 ? 's' : ''} ago`
}

export function whatsappUrl(p: Project, audience: string) {
  const text = `Hi Y-AXIS, I'm interested in ${p.name} (${audience === 'nri' ? 'NRI' : 'resident'} buyer).`
  return `https://wa.me/919999999999?text=${encodeURIComponent(text)}`
}
