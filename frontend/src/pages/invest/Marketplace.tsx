import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { call, hasSession, inr, newKey, units, type Listing, type Me } from '../../lib/propstock'
import { btnGhost, btnPrimary, countdown, Eyebrow, InvestNav, Notice, Pill, Table, Td, useNow } from '../../components/propstock/ui'

export default function Marketplace() {
  const [listings, setListings] = useState<Listing[] | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState('')
  const now = useNow()
  const signedIn = hasSession('investor')

  async function load() {
    if (!signedIn) return
    const [l, m] = await Promise.all([
      call<{ listings: Listing[] }>('/listings', { who: 'investor' }),
      call<Me>('/me', { who: 'investor' }),
    ])
    if (l.ok) setListings(l.data!.listings); else setMsg({ tone: 'error', text: l.error! })
    if (m.ok) setMe(m.data!)
  }
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function buy(l: Listing) {
    setMsg(null); setBusy(l.id)
    const r = await call(`/listings/${l.id}/buy`, { who: 'investor', idempotencyKey: newKey() })
    setBusy('')
    if (r.ok) setMsg({ tone: 'success', text: `Bought ${units(l.units)} ${l.symbol} units. They are in your wallet now.` })
    else setMsg({ tone: 'error', text: r.error! })
    load()
  }

  async function cancel(l: Listing) {
    setMsg(null); setBusy(l.id)
    const r = await call(`/listings/${l.id}/cancel`, { who: 'investor', body: {} })
    setBusy('')
    if (!r.ok) setMsg({ tone: 'error', text: r.error! })
    load()
  }

  const holds = new Set((me?.holdings || []).map((h) => h.class_id))
  const active = (listings || []).filter((l) => ['rofr', 'open', 'settling'].includes(l.status))
  const mine = (listings || []).filter((l) => !['rofr', 'open', 'settling'].includes(l.status))

  return (
    <main>
      <InvestNav />
      <div className="max-w-7xl mx-auto px-6 py-10 grid gap-8">
        <div className="grid md:grid-cols-[1.4fr_1fr] gap-8 items-end">
          <div>
            <Eyebrow>Resale board</Eyebrow>
            <h1 className="font-display text-4xl mb-3">Buy and sell units between verified investors</h1>
            <p className="text-[var(--ink)]/70 max-w-xl">Each new listing is offered to the asset's existing holders first. After that window, any verified investor can buy.
              Units and cash change hands in one settlement: the units move on-chain, then the cash is released to the seller.</p>
          </div>
          <ul className="text-sm text-[var(--ink)]/70 border-l border-[var(--gold)] pl-5 grid gap-1.5">
            <li>Prices must stay within ±15% of the reference price</li>
            <li>0.5% platform fee, paid by the seller</li>
            <li>Listed units are frozen on-chain until sold or withdrawn</li>
          </ul>
        </div>

        {!signedIn && <Notice><Link to="/invest/account" className="underline text-[var(--terra)]">Sign in</Link> to see and trade listings.</Notice>}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

        {signedIn && (
          <section>
            <h2 className="font-display text-2xl mb-3">Available now</h2>
            <Table head={['Asset', 'Units', 'Price / unit', 'Total', 'Window', '']} empty={listings ? 'No units are listed right now.' : 'Loading…'}>
              {active.map((l) => {
                const rofr = l.status === 'rofr' && new Date(l.rofr_ends_at).getTime() > now
                const canBuy = !l.is_mine && l.status !== 'settling' && (!rofr || holds.has(l.class_id))
                return (
                  <tr key={l.id}>
                    <Td><div className="font-mono text-xs text-[var(--gold)]">{l.symbol}</div><div>{l.asset_name}</div></Td>
                    <Td>{units(l.units)}</Td>
                    <Td>{inr(l.price_minor)}</Td>
                    <Td className="font-semibold">{inr((BigInt(l.units) * BigInt(l.price_minor)).toString())}</Td>
                    <Td>{rofr ? <><Pill status="rofr" /> <span className="text-xs text-[var(--ink)]/60 ml-1">opens to all in {countdown(l.rofr_ends_at, now)}</span></>
                      : <Pill status={l.status === 'settling' ? 'settling' : 'open'} label={l.status === 'settling' ? undefined : 'Open to all'} />}</Td>
                    <Td className="text-right whitespace-nowrap">
                      {l.is_mine
                        ? <button className={btnGhost} disabled={busy === l.id} onClick={() => cancel(l)}>Withdraw listing</button>
                        : <button className={btnPrimary} disabled={!canBuy || busy === l.id} onClick={() => buy(l)}
                          title={!canBuy && rofr ? 'Existing holders only during this window' : undefined}>
                          {busy === l.id ? 'Settling…' : 'Buy all'}</button>}
                    </Td>
                  </tr>
                )
              })}
            </Table>
          </section>
        )}

        {signedIn && mine.length > 0 && (
          <section>
            <h2 className="font-display text-2xl mb-3">Your past listings and purchases</h2>
            <Table head={['Asset', 'Units', 'Price / unit', 'Status', 'Role']}>
              {mine.map((l) => (
                <tr key={l.id}><Td>{l.symbol}</Td><Td>{units(l.units)}</Td><Td>{inr(l.price_minor)}</Td><Td><Pill status={l.status} /></Td>
                  <Td>{l.is_mine ? 'Seller' : 'Buyer'}</Td></tr>
              ))}
            </Table>
          </section>
        )}
      </div>
    </main>
  )
}
