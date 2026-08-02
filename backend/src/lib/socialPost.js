// Social platform integration point. No real API (Twitter/X, LinkedIn, Meta
// Graph API) is wired up, so publishing is simulated: logged and marked
// posted, but nothing actually reaches a real account. Set SOCIAL_PROVIDER
// once a real integration is built to switch this over — the call site
// (social.js) doesn't change.
const { SOCIAL_PROVIDER } = process.env
export const SOCIAL_CONFIGURED = !!SOCIAL_PROVIDER

export async function publishPost({ platforms, body }) {
  if (!SOCIAL_CONFIGURED) {
    console.log(`[social] no provider configured — would post to ${platforms.join(', ')}: ${body}`)
    return { ok: true, published: false, provider: 'log' }
  }
  // Real provider calls go here once SOCIAL_PROVIDER (and its credentials)
  // are set — e.g. the Twitter/X API v2 tweet endpoint, LinkedIn's UGC Posts
  // API, or Meta's Graph API. Not implemented: no live credentials yet.
  throw new Error('A social provider is configured but not yet implemented — see socialPost.js')
}
