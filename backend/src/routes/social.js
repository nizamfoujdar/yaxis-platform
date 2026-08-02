import { Router } from 'express'
import { q } from '../db/pool.js'
import { requireAuth } from '../middleware/auth.js'
import { publishPost, SOCIAL_CONFIGURED } from '../lib/socialPost.js'

const router = Router()
router.use(requireAuth('admin', 'staff'))

// GET /api/social-posts — every post, newest first
router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT sp.id, sp.platforms, sp.body, sp.status, sp.source, sp.posted_at, sp.created_by, sp.created_at,
              p.name AS related_project_name
         FROM social_posts sp LEFT JOIN projects p ON p.id = sp.related_project_id
        ORDER BY sp.created_at DESC`
    )
    res.json({ ok: true, posts: rows, configured: SOCIAL_CONFIGURED })
  } catch (e) { next(e) }
})

// POST /api/social-posts  { platforms: string[], body }
router.post('/', async (req, res, next) => {
  try {
    const { platforms, body } = req.body || {}
    if (!Array.isArray(platforms) || !platforms.length || !body || !body.trim()) {
      return res.status(400).json({ ok: false, error: 'platforms (non-empty array) and body are required' })
    }
    const { rows } = await q(
      `INSERT INTO social_posts (platforms, body, source, created_by) VALUES ($1,$2,'manual',$3)
       RETURNING id, platforms, body, status, source, posted_at, created_by, created_at`,
      [platforms, body.trim(), req.user.name || req.user.email]
    )
    res.status(201).json({ ok: true, post: rows[0] })
  } catch (e) { next(e) }
})

// POST /api/social-posts/:id/publish — simulated unless a real provider is configured
router.post('/:id/publish', async (req, res, next) => {
  try {
    const post = await q('SELECT id, platforms, body, status FROM social_posts WHERE id = $1', [req.params.id])
    if (!post.rows.length) return res.status(404).json({ ok: false, error: 'Post not found' })
    if (post.rows[0].status === 'posted') return res.status(400).json({ ok: false, error: 'Already posted' })

    const result = await publishPost({ platforms: post.rows[0].platforms, body: post.rows[0].body })
    const { rows } = await q(
      `UPDATE social_posts SET status = 'posted', posted_at = now() WHERE id = $1
       RETURNING id, platforms, body, status, posted_at`,
      [req.params.id]
    )
    res.json({ ok: true, post: rows[0], published: result.published })
  } catch (e) { next(e) }
})

export default router
