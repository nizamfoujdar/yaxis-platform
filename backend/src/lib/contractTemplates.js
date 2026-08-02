// Merge-field contract drafting — same spirit as emailSequence.js's render()
// helper. Output is a starting draft for your lawyer to review, not a final
// executable agreement; it deliberately doesn't attempt clauses that need
// real legal judgment (indemnity scope, dispute forum, force majeure limits —
// see the risk-flag scanner for what to watch for in whatever you sign).
function formatInr(n) {
  if (n == null) return '[amount to be confirmed]'
  return `Rs. ${Number(n).toLocaleString('en-IN')}/-`
}

function formatDate(d) {
  if (!d) return '[date to be confirmed]'
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}

const TEMPLATES = {
  sale_agreement: (data) => `AGREEMENT FOR SALE (DRAFT)

This Agreement for Sale ("Agreement") is made on ${formatDate(new Date())}, between:

SELLER: ${data.developer_name || '[Developer name]'}, developer of "${data.project_name}", ${data.micro_market || ''}${data.city ? `, ${data.city}` : ''}.

PURCHASER: ${data.owner_name || '[Buyer name]'}, residing at ${data.owner_country || '[buyer address]'}, holding email ${data.owner_email || '[buyer email]'}.

RECITALS
1. The Seller is developing the project known as "${data.project_name}"${data.rera_number ? `, bearing RERA registration number ${data.rera_number}` : ''}.
2. The Purchaser has agreed to purchase, and the Seller has agreed to sell, Unit ${data.unit_label} in the said project ("the Unit"), on the terms set out below.

1. SALE CONSIDERATION
The total sale consideration for the Unit is ${formatInr(data.purchase_price_inr)}, payable as per the payment schedule to be annexed to this Agreement.

2. POSSESSION
The Seller shall hand over possession of the Unit to the Purchaser on or before ${formatDate(data.possession_by)}. In the event of delay beyond this date, the Seller shall pay the Purchaser interest on amounts paid, at the rate prescribed under the Real Estate (Regulation and Development) Act, 2016, calculated from the promised date until the date of actual possession.

3. TITLE & ENCUMBRANCE
The Seller confirms the Unit is free from all encumbrances, charges, and liens as of the date of this Agreement, save as may be disclosed in the Encumbrance Certificate annexed hereto.

4. RERA COMPLIANCE
This Agreement is executed in accordance with the Real Estate (Regulation and Development) Act, 2016 and the rules made thereunder.

5. REGISTRATION
Stamp duty and registration charges for this Agreement and the subsequent sale deed shall be borne by the Purchaser, unless otherwise agreed in writing.

6. GOVERNING LAW
This Agreement shall be governed by the laws of India, and disputes shall be subject to the jurisdiction of the courts at ${data.city || 'Bengaluru'}.

---
This is a system-generated draft for review purposes only. It must be reviewed, completed, and executed under the supervision of a qualified lawyer before it has any legal effect. Generated ${formatDate(new Date())} for ${data.unit_label}, ${data.project_name}.`,
}

export function generateContract(templateKey, data) {
  const template = TEMPLATES[templateKey]
  if (!template) throw new Error(`Unknown contract template: ${templateKey}`)
  return template(data)
}

export const CONTRACT_TEMPLATE_KEYS = Object.keys(TEMPLATES)
