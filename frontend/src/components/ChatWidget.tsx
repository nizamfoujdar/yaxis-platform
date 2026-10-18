import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getSessionId } from '../lib/session'
import { sendChatMessage, fetchMyChatThread, fetchChatConfig, type ChatMessage, type ChatMode } from '../lib/api'
import { matchFaq, wantsHuman } from '../lib/chatFaq'
import { getConsent } from '../lib/consent'

// Two modes, decided by the server (/api/chat/config):
// - AI concierge on: every message goes to the server, which answers with
//   Claude and can save contact details, request tours, or hand the chat to a
//   person. After a handoff the widget polls for the team's replies.
// - AI concierge off (no API key): the original behaviour — instant keyword
//   FAQ answers, then a live conversation with the team.

interface DisplayMessage {
  id: string
  sender: 'visitor' | 'bot' | 'staff' | 'ai'
  body: string
  staffName?: string | null
  linkTo?: string
  linkLabel?: string
}

const GREETING_FAQ: DisplayMessage = {
  id: 'greeting',
  sender: 'bot',
  body: 'Hi — ask about RERA verification, financing, repatriation, or anything else. I\'ll try to answer instantly, or connect you with the team.',
}

const GREETING_AI: DisplayMessage = {
  id: 'greeting',
  sender: 'ai',
  body: 'Hi — I\'m the Y-AXIS concierge. Ask me about listings, RERA checks, Power of Attorney, loans or getting sale money home, or I can set up a site visit or video tour. A person from the team can step in any time.',
}

// Only paths that really exist become links, so a mistyped path in an AI
// answer stays plain text instead of leading to a 404.
const LINKABLE = /^\/(projects|guides|calculator|financial-tools|advisor|loan-marketplace|resale|reviews|services|land|portal)(\/[a-z0-9-]+)*$/
const PATH_RE = /(^|\s)(\/[a-z][a-z0-9-]*(?:\/[a-z0-9-]+)*)(?=[\s.,;:!?)]|$)/gi

function Linkified({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const parts: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(PATH_RE)) {
    const path = m[2]
    if (!LINKABLE.test(path)) continue
    const start = m.index! + m[1].length
    parts.push(text.slice(last, start))
    parts.push(<Link key={start} to={path} onClick={onNavigate} className="underline text-[var(--terra)] break-all">{path}</Link>)
    last = start + path.length
  }
  parts.push(text.slice(last))
  return <>{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</>
}

const fromServer = (m: ChatMessage): DisplayMessage => ({ id: m.id, sender: m.sender, body: m.body, staffName: m.staff_name })

export default function ChatWidget() {
  const { pathname } = useLocation()
  const [visible, setVisible] = useState(getConsent() !== null)
  const [open, setOpen] = useState(false)
  const [aiEnabled, setAiEnabled] = useState(false)
  const [mode, setMode] = useState<ChatMode | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([GREETING_FAQ])
  const [input, setInput] = useState('')
  const [escalated, setEscalated] = useState(false)
  const [sending, setSending] = useState(false)
  const [restored, setRestored] = useState(false)
  const knownIds = useRef(new Set<string>(['greeting']))
  const scrollRef = useRef<HTMLDivElement>(null)
  const sessionId = getSessionId()

  useEffect(() => {
    const onConsent = () => setVisible(true)
    window.addEventListener('yaxis-consent-set', onConsent)
    return () => window.removeEventListener('yaxis-consent-set', onConsent)
  }, [])

  useEffect(() => {
    fetchChatConfig().then(({ ai }) => {
      setAiEnabled(ai)
      if (ai) setMessages((prev) => prev.map((m) => (m.id === 'greeting' ? GREETING_AI : m)))
    })
  }, [])

  // First open: pick the visitor's open conversation back up (they may have
  // chatted on another page, or the team may have replied since).
  useEffect(() => {
    if (!open || restored) return
    setRestored(true)
    fetchMyChatThread(sessionId).then(({ conversation, messages: thread }) => {
      if (!conversation || conversation.status !== 'open' || !thread.length) return
      thread.forEach((m) => knownIds.current.add(m.id))
      setMessages((prev) => [prev[0], ...thread.map(fromServer)])
      setMode(conversation.mode)
      if (conversation.mode === 'human') setEscalated(true)
    })
  }, [open, restored, sessionId])

  useEffect(() => {
    if (!open || !escalated) return
    const poll = async () => {
      const { messages: thread } = await fetchMyChatThread(sessionId)
      const fresh = thread.filter((m) => m.sender !== 'visitor' && !knownIds.current.has(m.id))
      if (fresh.length) {
        fresh.forEach((m) => knownIds.current.add(m.id))
        setMessages((prev) => [...prev, ...fresh.map(fromServer)])
      }
    }
    poll()
    const id = setInterval(poll, 4000)
    return () => clearInterval(id)
  }, [open, escalated, sessionId])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open, sending])

  const useAi = aiEnabled && mode !== 'human'

  async function send(override?: string) {
    const text = (override ?? input).trim()
    if (!text || sending) return
    if (!override) setInput('')
    setMessages((prev) => [...prev, { id: `local-${Date.now()}`, sender: 'visitor', body: text }])

    if (!useAi && !escalated) {
      const faq = !wantsHuman(text) ? matchFaq(text) : null
      if (faq) {
        setMessages((prev) => [...prev, { id: `bot-${faq.id}-${Date.now()}`, sender: 'bot', body: faq.answer, linkTo: faq.linkTo, linkLabel: faq.linkLabel }])
        return
      }
      setEscalated(true)
      setMessages((prev) => [...prev, { id: 'connecting', sender: 'bot', body: 'Connecting you with the team — they typically reply within a few minutes during business hours.' }])
    }

    setSending(true)
    const res = await sendChatMessage({ session_id: sessionId, body: text, page: pathname })
    setSending(false)
    if (!res.ok) {
      setMessages((prev) => [...prev, { id: `err-${Date.now()}`, sender: 'bot', body: res.error || 'That didn\'t send — please check your connection and try again.' }])
      return
    }
    if (res.message) knownIds.current.add(res.message.id)
    const replies = (res.replies || []).filter((m) => !knownIds.current.has(m.id))
    replies.forEach((m) => knownIds.current.add(m.id))
    if (replies.length) setMessages((prev) => [...prev, ...replies.map(fromServer)])
    if (res.mode) setMode(res.mode)
    if (res.mode === 'human') setEscalated(true)
  }

  if (!visible) return null
  const close = () => setOpen(false)

  return (
    <div className="fixed bottom-6 right-6 z-[101] flex flex-col items-end">
      {open && (
        <div className="mb-3 w-[360px] max-w-[calc(100vw-3rem)] h-[500px] max-h-[calc(100vh-7rem)] flex flex-col border border-[var(--ink)] bg-[var(--cream)] shadow-xl">
          <div className="flex items-center justify-between px-4 py-3 bg-[var(--ink)] text-[var(--cream)]">
            <span className="flex items-center gap-2">
              <span className="text-[12px] tracking-[0.2em] uppercase text-[var(--gold-bright)]">{aiEnabled ? 'Y-AXIS concierge' : 'Y-AXIS chat'}</span>
              {useAi && <span className="text-[10px] tracking-[0.12em] uppercase border border-[color-mix(in_srgb,var(--cream)_40%,transparent)] px-1.5 py-px">AI</span>}
              {aiEnabled && mode === 'human' && <span className="text-[10px] tracking-[0.12em] uppercase border border-[color-mix(in_srgb,var(--cream)_40%,transparent)] px-1.5 py-px">Team</span>}
            </span>
            <button onClick={close} className="text-[color-mix(in_srgb,var(--cream)_60%,transparent)] hover:text-[var(--cream)]" aria-label="Close chat">✕</button>
          </div>
          {aiEnabled && (
            <div className="px-4 py-1.5 text-[11px] text-[color-mix(in_srgb,var(--ink)_60%,transparent)] border-b border-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
              {mode === 'human' ? 'A member of the team is handling this chat.' : 'AI assistant — it can make mistakes. Not tax or legal advice.'}
            </div>
          )}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.sender === 'visitor' ? 'items-end' : 'items-start'}`}>
                {m.sender === 'staff' && <span className="text-[11px] mb-0.5 text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">{m.staffName || 'Team'} · Y-AXIS team</span>}
                {m.sender === 'ai' && m.id !== 'greeting' && mode === 'human' && <span className="text-[11px] mb-0.5 text-[color-mix(in_srgb,var(--ink)_55%,transparent)]">AI concierge</span>}
                <div className={`max-w-[85%] px-3 py-2 text-[15px] leading-relaxed whitespace-pre-line ${
                  m.sender === 'visitor' ? 'bg-[var(--ink)] text-[var(--cream)]' : 'bg-[var(--cream-2)] text-[var(--ink)]'
                }`}>
                  {m.sender === 'visitor' ? m.body : <Linkified text={m.body} onNavigate={close} />}
                  {m.linkTo && (
                    <Link to={m.linkTo} onClick={close} className="block mt-1.5 text-[var(--terra)] underline text-[14px]">
                      {m.linkLabel || 'Learn more'} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
            {sending && useAi && (
              <div className="flex justify-start" aria-label="Concierge is typing">
                <div className="px-3 py-3 bg-[var(--cream-2)] flex gap-1">
                  {[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_50%,transparent)] animate-pulse" style={{ animationDelay: `${i * 0.2}s` }} />)}
                </div>
              </div>
            )}
          </div>
          {useAi && messages.length > 1 && (
            <button onClick={() => send('I\'d like to talk to a person from the team, please.')} disabled={sending}
              className="mx-3 mb-0 mt-1 self-start text-[12px] underline text-[color-mix(in_srgb,var(--ink)_65%,transparent)] hover:text-[var(--ink)] disabled:opacity-40">
              Talk to a person
            </button>
          )}
          <div className="flex gap-2 p-3 border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
            <input
              value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000}
              onKeyDown={(e) => e.key === 'Enter' && send()}
              placeholder={useAi ? 'Ask about a project, RERA, PoA, tax…' : 'Ask a question…'}
              aria-label="Chat message"
              className="flex-1 min-w-0 border border-[color-mix(in_srgb,var(--ink)_30%,transparent)] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[var(--ink)]"
            />
            <button onClick={() => send()} disabled={sending || !input.trim()} className="px-4 py-2 bg-[var(--ink)] text-[var(--gold-bright)] text-[12px] tracking-[0.15em] uppercase disabled:opacity-40">
              Send
            </button>
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-14 h-14 rounded-full bg-[var(--ink)] text-[var(--gold-bright)] shadow-lg flex items-center justify-center text-xl hover:bg-[var(--ink-3)] transition-colors"
        aria-label={open ? 'Close chat' : 'Open chat'}
      >
        {open ? '✕' : '💬'}
      </button>
    </div>
  )
}
