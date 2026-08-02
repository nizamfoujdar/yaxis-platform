// SSO / social login — log-only scaffold until real OAuth app credentials exist.
// Once GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET (etc.) are set, routes/auth.js's
// /sso/:provider/start handler is where the real authorization-code redirect,
// callback exchange, and claim-or-create-by-email logic would be implemented.

export const SSO_PROVIDERS = ['google', 'linkedin']

export function isProviderConfigured(provider) {
  const key = provider.toUpperCase()
  return !!(process.env[`${key}_CLIENT_ID`] && process.env[`${key}_CLIENT_SECRET`])
}

export function ssoConfiguredProviders() {
  return SSO_PROVIDERS.filter(isProviderConfigured)
}
