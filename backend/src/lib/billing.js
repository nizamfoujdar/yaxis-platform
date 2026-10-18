// Payment provider integration point. No live provider is wired yet — until
// RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET (or STRIPE_SECRET_KEY) are set, charges
// are simulated: logged and recorded as successful, but no money moves. This
// mirrors src/lib/mailer.js's original log-until-configured pattern, so the
// membership flow is fully demoable and swaps to real billing later with no
// changes to the routes or frontend that call it.
const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, STRIPE_SECRET_KEY } = process.env
const configured = !!(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) || !!STRIPE_SECRET_KEY

export async function chargeSubscription({ email, tier, amountInr }) {
  if (!configured) {
    console.log(`[billing] no payment provider configured — would charge ₹${amountInr.toLocaleString('en-IN')} to ${email} for ${tier} membership`)
    return { ok: true, charged: false, provider: 'log' }
  }
  // Real provider call goes here once keys are present — e.g.
  // razorpay.orders.create({ amount: amountInr * 100, currency: 'INR', ... })
  // or stripe.checkout.sessions.create({ ... }). Not implemented: there are
  // no live keys yet to build and test this against.
  throw new Error('A payment provider is configured but not yet implemented — see billing.js')
}

// Escrow token-money hold. Same log-until-configured scaffold as
// chargeSubscription — until a real gateway is wired in, no money actually
// moves; the record is still created so the milestone-release workflow is
// fully demoable. Even once a real provider is connected, release/refund
// stays a manual admin action in escrow.js — this function only ever moves
// funds INTO holding, never out of it.
export async function chargeEscrow({ email, amountInr, milestone }) {
  if (!configured) {
    console.log(`[billing] no payment provider configured — would hold ₹${amountInr.toLocaleString('en-IN')} in escrow from ${email}, released on: ${milestone}`)
    return { ok: true, charged: false, provider: 'log' }
  }
  throw new Error('A payment provider is configured but not yet implemented — see billing.js')
}

// Utility/RWA bill auto-pay. Ops posts the bill (see utilityAccounts.js);
// if the buyer's autopay is on for that account, it's charged immediately
// through this same scaffold — otherwise the bill sits 'due' until paid
// manually. Same log-until-configured behavior as every other charge here.
export async function chargeUtilityBill({ email, amountInr, utilityType }) {
  if (!configured) {
    console.log(`[billing] no payment provider configured — would auto-pay ₹${amountInr.toLocaleString('en-IN')} ${utilityType} bill for ${email}`)
    return { ok: true, charged: false, provider: 'log' }
  }
  throw new Error('A payment provider is configured but not yet implemented — see billing.js')
}

// Insurance premium collection at policy bind time — see insurance.js for
// the transparent, disclosed premium calculation. Same scaffold again.
export async function chargeInsurancePremium({ email, amountInr, policyType }) {
  if (!configured) {
    console.log(`[billing] no payment provider configured — would charge ₹${amountInr.toLocaleString('en-IN')} premium to ${email} for ${policyType} insurance`)
    return { ok: true, charged: false, provider: 'log' }
  }
  throw new Error('A payment provider is configured but not yet implemented — see billing.js')
}
