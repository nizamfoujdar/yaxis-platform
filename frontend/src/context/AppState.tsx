import { createContext, useContext, useEffect, useState } from 'react'
import { fetchRates, type Rates } from '../lib/api'
import { CURRENCY_META } from '../lib/constants'

export type Audience = 'resident' | 'nri'

interface AppState {
  audience: Audience
  setAudience: (a: Audience) => void
  rates: Rates
}

const Ctx = createContext<AppState | null>(null)

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [audience, setAudienceState] = useState<Audience>(() => {
    const saved = localStorage.getItem('yaxis_audience')
    return saved === 'resident' || saved === 'nri' ? saved : 'nri'
  })
  const [rates, setRates] = useState<Rates>(
    Object.fromEntries(Object.entries(CURRENCY_META).map(([c, m]) => [c, m.rate]))
  )

  useEffect(() => {
    const load = () => fetchRates().then(({ rates }) => setRates(rates))
    load()
    // Server caches live rates for an hour; poll well under that so an open
    // tab picks up a refresh without hammering the endpoint.
    const id = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [])

  const setAudience = (a: Audience) => {
    setAudienceState(a)
    localStorage.setItem('yaxis_audience', a)
  }

  return <Ctx.Provider value={{ audience, setAudience, rates }}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside AppStateProvider')
  return v
}
