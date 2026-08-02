// E-signature integration point. No real provider (DocuSign, Aadhaar eSign,
// Adobe Sign) is wired up — every "signature" recorded through this scaffold
// is a captured intent (name, email, timestamp), not a legally binding
// execution under the IT Act 2000 or any e-signature framework. The status
// model (sent → signed/declined) mirrors what a real provider integration
// would look like, so swapping one in later doesn't change the call sites —
// but until that happens, every signature must be labeled non-binding
// wherever it's shown to a user.
const { DOCUSIGN_API_KEY, ADOBE_SIGN_API_KEY, ESIGN_PROVIDER } = process.env
export const ESIGN_CONFIGURED = !!(DOCUSIGN_API_KEY || ADOBE_SIGN_API_KEY || ESIGN_PROVIDER)

export function esignProviderName() {
  return ESIGN_CONFIGURED ? (ESIGN_PROVIDER || 'configured-provider') : 'none'
}
