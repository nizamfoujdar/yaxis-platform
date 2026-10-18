import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSessionId } from '../lib/session'
import { sendChatMessage, fetchMyChatThread, type ChatMessage } from '../lib/api'
import { matchFaq, wantsHuman } from '../lib/chatFaq'
import { getConsent } from '../lib/consent'

interface DisplayMessage {
  id: string
  sender: 'visitor' | 'bot' | 'staff'
  body: string
  linkTo?: string
  linkLabel?: string
}

const GREETING: DisplayMessage = {
  id: 'greeting',
  sender: 'bot',
  body: 'Hi — ask about RERA verification, financing, repatriation, or anything else. I\'ll try to answer instantly, or connect you with the team.',
}

export default function ChatWidget() {
  const [visible, setVisible] = useState(getConsent() !== null)
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<DisplayMessage[]>([GREETING])
  const [input, setInput] = useState('')
  const [escalated, setEscalated] = useState(false)
  const [sending, setSending] = useState(false)
  const knownIds = useRef(new Set<string>(['greeting']))
  const scrollRef = useRef<HTMLDivElement>(null)
  const sessionId = getSessionId()

  useEffect(() => {
    const onConsent = () => setVisible(true)
    window.addEventListener('yaxis-consent-set', onConsent)
    return () => window.removeEventListener('yaxis-consent-set', onConsent)
  }, [])

  useEffect(() => {
    if (!open || !escalated) return
    const poll = async () => {
      const { messages: thread } = await fetchMyChatThread(sessionId)
      const staffMsgs = thread.filter((m) => m.sender === 'staff' && !knownIds.current.has(m.id))
      if (staffMsgs.length) {
        staffMsgs.forEach((m) => knownIds.current.add(m.id))
        setMessages((prev) => [...prev, ...staffMsgs.map((m: ChatMessage) => ({ id: m.id, sender: 'staff' as const, body: m.body }))])
      }
    }
    poll()
    const id = setInterval(poll, 4000)
    return () => clearInterval(id)
  }, [open, escalated, sessionId])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  async function send() {
    const text = input.trim()
    if (!text || sending) return
    setInput('')
    const visitorMsg: DisplayMessage = { id: `local-${Date.now()}`, sender: 'visitor', body: text }
    setMessages((prev) => [...prev, visitorMsg])

    if (!escalated) {
      const faq = !wantsHuman(text) ? matchFaq(text) : null
      if (faq) {
        setMessages((prev) => [...prev, { id: `bot-${faq.id}-${Date.now()}`, sender: 'bot', body: faq.answer, linkTo: faq.linkTo, linkLabel: faq.linkLabel }])
        return
      }
    }

    setSending(true)
    if (!escalated) {
      setEscalated(true)
      setMessages((prev) => [...prev, { id: 'connecting', sender: 'bot', body: 'Connecting you with the team — they typically reply within a few minutes during business hours.' }])
    }
    const res = await sendChatMessage({ session_id: sessionId, body: text })
    setSending(false)
    if (res.ok && res.message) knownIds.current.add(res.message.id)
  }

  if (!visible) return null

  return (
    <div className="fixed bottom-6 right-6 z-[101] flex flex-col items-end">
      {open && (
        <div className="mb-3 w-[340px] max-w-[calc(100vw-3rem)] h-[440px] flex flex-col border border-[var(--ink)] bg-[var(--cream)] shadow-xl">
          <div className="flex items-center justify-between px-4 py-3 bg-[var(--ink)] text-[var(--cream)]">
            <span className="text-[12px] tracking-[0.2em] uppercase text-[var(--gold-bright)]">Y-AXIS chat</span>
            <button onClick={() => setOpen(false)} className="text-[color-mix(in_srgb,var(--cream)_60%,transparent)] hover:text-[var(--cream)]" aria-label="Close chat">✕</button>
          </div>
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === 'visitor' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] px-3 py-2 text-[15px] leading-relaxed ${
                  m.sender === 'visitor' ? 'bg-[var(--ink)] text-[var(--cream)]' : 'bg-[var(--cream-2)] text-[var(--ink)]'
                }`}>
                  {m.body}
                  {m.linkTo && (
                    <Link to={m.linkTo} onClick={() => setOpen(false)} className="block mt-1.5 text-[var(--terra)] underline text-[14px]">
                      {m.linkLabel || 'Learn more'} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 p-3 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
            <input
              value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()}
              placeholder="Ask a question…"
              className="flex-1 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[var(--ink)]"
            />
            <button onClick={send} disabled={sending || !input.trim()} className="px-4 py-2 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
              Send
            </button>
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-14 h-14 rounded-full bg-[var(--ink)] text-[var(--gold-bright)] shadow-lg flex items-center justify-center text-xl hover:bg-[var(--ink-3)] transition-colors"
        aria-label="Open chat"
      >
        {open ? '✕' : '💬'}
      </button>
    </div>
  )
}
