import { Router } from 'express'
import { q } from '../db/pool.js'

const router = Router()

const GOAL_LABELS = { investment: 'investment', luxury: 'end-use / luxury living', plotted: 'land / plot & build' }

// Mirrors frontend/src/lib/listings.ts possessionStatus() so the shortlist
// reasons stay consistent with what the buyer sees on the listing itself.
function possessionStatus(p) {
  const now = Date.now()
  const possessionTime = new Date(p.possession_by).getTime()
  if (!p.possession_by || possessionTime <= now) return 'ready'
  const createdTime = p.created_at ? new Date(p.created_at).getTime() : 0
  if (createdTime && now - createdTime < 90 * 24 * 3600 * 1000) return 'new_launch'
  return 'under_construction'
}

// Transparent weighted scoring, not a black box — every point added has a
// matching plain-English reason returned alongside it.
function scoreProject(p, input) {
  let score = 0
  const reasons = []

  if (p.presentation?.angle === input.goal) {
    score += 40
    reasons.push(`Matches your ${GOAL_LABELS[input.goal]} goal`)
  }

  const priceMinCr = Number(p.price_min_inr) / 10000000
  const priceMaxCr = Number(p.price_max_inr) / 10000000
  if (input.budget_min_cr != null || input.budget_max_cr != null) {
    const withinBudget =
      (input.budget_max_cr == null || priceMinCr <= input.budget_max_cr) &&
      (input.budget_min_cr == null || priceMaxCr >= input.budget_min_cr)
    if (withinBudget) { score += 25; reasons.push('Within your budget range') }
    else { score -= 20 }
  }

  if (input.timeline && input.timeline !== 'any') {
    const status = possessionStatus(p)
    if (status === input.timeline) {
      score += 15
      reasons.push(status === 'ready' ? 'Ready to move in' : status === 'new_launch' ? 'Newly launched' : 'Under construction, as you specified')
    }
  }

  if (input.goal === 'investment' && p.expected_yield) {
    const yieldPct = Number(p.expected_yield)
    score += Math.min(yieldPct * 3, 24)
    if (yieldPct >= 4) reasons.push(`${yieldPct}% projected rental yield`)
  }

  if (p.rera_verified) { score += 5; reasons.push('RERA-verified') }
  if (p.credibility) score += Number(p.credibility)

  return { score, reasons }
}

// POST /api/advisor/shortlist  { goal, budget_min_cr?, budget_max_cr?, timeline? }
// A transparent scoring engine, not machine learning — every project's rank
// comes with the specific reasons it matched, not a black-box confidence number.
router.post('/shortlist', async (req, res, next) => {
  try {
    const { goal, budget_min_cr, budget_max_cr, timeline } = req.body || {}
    if (!['investment', 'luxury', 'plotted'].includes(goal)) {
      return res.status(400).json({ ok: false, error: 'goal must be investment, luxury or plotted' })
    }

    const { rows } = await q(
      `SELECT p.id, p.slug, p.name, p.micro_market, p.rera_verified, p.price_min_inr, p.price_max_inr,
              p.expected_yield, p.possession_by, p.presentation, p.created_at,
              (SELECT m.url FROM project_media m WHERE m.project_id = p.id AND m.kind = 'hero'
                ORDER BY m.sort_order LIMIT 1) AS hero_image_url,
              d.name AS developer_name, d.credibility
         FROM projects p LEFT JOIN developers d ON d.id = p.developer_id
        WHERE p.status = 'active'`
    )

    const input = {
      goal,
      budget_min_cr: budget_min_cr != null && budget_min_cr !== '' ? Number(budget_min_cr) : null,
      budget_max_cr: budget_max_cr != null && budget_max_cr !== '' ? Number(budget_max_cr) : null,
      timeline: timeline || 'any',
    }

    const ranked = rows
      .map((p) => ({ project: p, ...scoreProject(p, input) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((r) => ({ ...r.project, match_reasons: r.reasons }))

    res.json({ ok: true, projects: ranked })
  } catch (e) { next(e) }
})

export default router
