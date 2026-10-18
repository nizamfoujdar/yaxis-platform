import { useEffect, useState } from 'react'
import { fetchSsoProviders } from '../lib/api'

const PROVIDER_META: Record<string, { label: string }> = {
  google: { label: 'Google' },
  linkedin: { label: 'LinkedIn' },
}

export default function SsoButtons() {
  const [configured, setConfigured] = useState<string[]>([])

  useEffect(() => { fetchSsoProviders().then(setConfigured) }, [])

  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="h-px flex-1 bg-[color-mix(in_srgb,var(--ink)_15%,transparent)]" />
        <span className="text-[12px] tracking-[0.2em] uppercase text-[color-mix(in_srgb,var(--ink)_40%,transparent)]">or</span>
        <div className="h-px flex-1 bg-[color-mix(in_srgb,var(--ink)_15%,transparent)]" />
      </div>
      <div className="flex gap-2">
        {Object.entries(PROVIDER_META).map(([key, meta]) => {
          const live = configured.includes(key)
          return (
            <button
              key={key}
              type="button"
              disabled={!live}
              onClick={() => { window.location.href = `/api/auth/sso/${key}/start` }}
              title={live ? undefined : `${meta.label} sign-in isn't configured yet`}
              className="flex-1 py-3 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] text-[12px] tracking-[0.1em] uppercase disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--ink)] transition-colors"
            >
              {meta.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
