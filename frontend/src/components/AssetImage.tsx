import { useState } from 'react'

export type AssetStatus = 'loading' | 'ok' | 'missing'

// Renders nothing until the image actually loads, and unmounts itself on
// error — so referencing a not-yet-uploaded static asset (e.g. a Higgsfield
// export dropped into /public/marketing/) never shows a broken-image icon.
// Pass onStatus if a parent wrapper (heading, padding, section chrome)
// also needs to collapse away when the asset is missing.
export default function AssetImage({ src, alt, className, onStatus }: {
  src: string; alt: string; className?: string; onStatus?: (s: AssetStatus) => void
}) {
  const [status, setStatus] = useState<AssetStatus>('loading')
  function update(s: AssetStatus) { setStatus(s); onStatus?.(s) }
  if (status === 'missing') return null
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      style={status === 'loading' ? { visibility: 'hidden' } : undefined}
      onLoad={() => update('ok')}
      onError={() => update('missing')}
    />
  )
}
