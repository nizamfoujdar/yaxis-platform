const KEY = 'yaxis_session_id'

export function getSessionId(): string {
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
  }
  return id
}

// lightweight client-side "recently viewed" cache, capped at 8 — separate from
// the server-side event stream, which is for behaviour analytics, not display.
const RECENT_KEY = 'yaxis_recently_viewed'

export interface RecentProject {
  slug: string
  name: string
  micro_market: string
  angle?: string
  viewedAt: number
}

export function getRecentlyViewed(): RecentProject[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
  } catch {
    return []
  }
}

export function pushRecentlyViewed(entry: Omit<RecentProject, 'viewedAt'>) {
  const list = getRecentlyViewed().filter((r) => r.slug !== entry.slug)
  list.unshift({ ...entry, viewedAt: Date.now() })
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)))
}
