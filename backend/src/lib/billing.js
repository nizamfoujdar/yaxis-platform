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
