// The retention lifecycle sequence from the marketing plan (§6). Triggers on
// any lead that hasn't booked a tour and hasn't been marked qualified/closed —
// not a generic drip, each step earns the next open. Merge fields: {{name}}.

function render(template, lead) {
  return template
    .replace(/\{\{name\}\}/g, lead.full_name?.split(' ')[0] || 'there')
    .replace(/\{\{app_url\}\}/g, process.env.APP_URL || 'https://yaxisproptech.com')
}

export const EMAIL_SEQUENCE = [
  {
    step: 'day3_nudge',
    delayDays: 3,
    subject: 'A question most NRI buyers ask around now',
    text: (lead) => render(
`Hi {{name}},

Most people who look into buying property from abroad hit the same wall around day three: it's not "should I buy," it's "how do I actually trust what I'm being shown from here."

That's the real problem — not distance, not paperwork, trust. So instead of another listing, here's the short version of how we handle it: every property we show you has a RERA number verified against the state portal directly (not just quoted to you), and a dated video walkthrough from our team, not the seller's.

If you want to see what that looks like on a specific property, just reply — a real person reads this inbox.

— Y-AXIS`, lead),
  },
  {
    step: 'day7_verification',
    delayDays: 7,
    subject: 'How we verify a listing before you ever see it',
    text: (lead) => render(
`Hi {{name}},

A quick, concrete one: here's what happens before any property reaches our listings, in order.

1. RERA number checked against the state portal — registration status, promised possession date, any open complaints.
2. Developer track record pulled — delivered vs. delayed projects, litigation history.
3. A dated site visit, on video, by someone on our team — not the seller.
4. Only then does it go live.

Most platforms show you what a developer submits. We show you what we've checked ourselves. If there's a specific project you're weighing, send it over and we'll walk you through exactly what we found.

— Y-AXIS`, lead),
  },
  {
    step: 'day14_checklist',
    delayDays: 14,
    subject: 'The pre-purchase checklist (so nothing catches you by surprise)',
    text: (lead) => render(
`Hi {{name}},

If you're still in research mode, this is worth having on hand: reply to this email and we'll send over our full pre-purchase checklist — RERA verification, document set, Power of Attorney, the works. No pitch, just the list.

The single biggest point of failure for remote buyers is the Power of Attorney step — worth asking us about specifically if you haven't sorted that out yet.

You can also re-run your numbers any time at {{app_url}}/calculator.

— Y-AXIS`, lead),
  },
  {
    step: 'day30_checkin',
    delayDays: 30,
    subject: 'No pressure — just checking in',
    text: (lead) => render(
`Hi {{name}},

It's been about a month since you looked into this, so a genuine check-in rather than a pitch: still exploring, or has the timeline changed?

Either is fine — if it's "not right now," we'll leave you alone. If it's "still interested but stuck on something specific," reply and tell us what — currency risk, a particular micro-market, the paperwork — and we'll answer that one thing directly.

— Y-AXIS`, lead),
  },
]
