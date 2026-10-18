import { PropstockError } from './db.js'

// External providers (KYC, bank, custodian) are simulated in this pilot. Simulation is only
// allowed when PROPSTOCK_SANDBOX=true and never in production, so a missing integration
// fails closed instead of recording money or identity events that did not happen.

export function sandboxEnabled() {
  return process.env.PROPSTOCK_SANDBOX === 'true' && process.env.NODE_ENV !== 'production'
}

export function requireSandbox(what) {
  if (!sandboxEnabled()) {
    throw new PropstockError(
      `${what} is not connected to a real provider, and sandbox mode is off. Set PROPSTOCK_SANDBOX=true for local testing.`,
      503, 'provider_unavailable')
  }
}
