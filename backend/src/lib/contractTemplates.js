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

// Power-of-attorney clause catalog — the buyer picks which powers to grant;
// each maps to one numbered clause in the draft. Kept as plain, specific
// grants rather than a single "do everything" clause, since a narrower POA
// is both safer for the principal and easier for a sub-registrar to accept.
const POA_POWERS = {
  register: 'To present documents for registration, and to appear before the Sub-Registrar of Assurances or any other competent registering authority on my behalf in connection with the Property.',
  execute_sale_deed: 'To sign, execute and deliver the sale deed, conveyance deed, or any other document necessary to complete the purchase or sale of the Property.',
  possession: 'To take or give possession of the Property on my behalf, and to sign any possession certificate or handover document required.',
  tenancy: 'To let out the Property, collect rent and other dues, issue receipts, and take any lawful action to recover possession from a tenant if required.',
  authorities: 'To represent me before RERA, the local municipal or development authority, the housing society or association, and any other statutory authority in matters concerning the Property.',
  banking: 'To operate a bank account opened specifically for receiving payments connected with the Property, including depositing and withdrawing funds and applying for a Lower or NIL TDS certificate under Section 197 where applicable.',
  taxes: 'To pay property tax, maintenance charges, utility bills, and any other outgoings on the Property on my behalf.',
  general: 'To do all other lawful acts, deeds and things incidental or necessary to the above powers, as fully as I could do myself if personally present.',
}

const TEMPLATES = {
  power_of_attorney: (data) => {
    const powers = Array.isArray(data.powers) && data.powers.length
      ? data.powers.filter((p) => POA_POWERS[p])
      : Object.keys(POA_POWERS)
    const clauses = powers.map((key, i) => `${i + 1}. ${POA_POWERS[key]}`).join('\n\n')

    return `POWER OF ATTORNEY (DRAFT)

I, ${data.owner_name || '[Principal name]'}, presently residing at ${data.owner_country || '[country of residence]'}, holding email ${data.owner_email || '[email]'} ("the Principal"), being the owner of Unit ${data.unit_label} in "${data.project_name}"${data.micro_market ? `, ${data.micro_market}` : ''}${data.city ? `, ${data.city}` : ''} ("the Property"), do hereby appoint:

${data.attorney_name || '[Attorney/agent name]'}, my ${data.attorney_relationship || '[relationship to Principal]'}, residing at ${data.attorney_address || '[attorney address in India]'} ("the Attorney"),

as my true and lawful Attorney, to do the following acts, deeds and things in my name and on my behalf, in connection with the Property:

${clauses}

This Power of Attorney is intended for execution ${data.execution_country ? `in ${data.execution_country}` : 'outside India'}, and must be attested/notarized in accordance with the requirements of the Indian Embassy or Consulate having jurisdiction there before it has any legal effect in India — see the country-specific notarization guide for the exact process. Once executed, it should be adjudicated and, where the Property is in a state that requires it, stamped and registered in India within the applicable time limit.

All acts done by the Attorney under this Power of Attorney shall be binding on me as if done by me personally. This Power of Attorney shall remain in force until revoked by me in writing.

---
This is a system-generated draft for review purposes only. It must be reviewed and finalized by a qualified lawyer, and properly executed and notarized, before it has any legal effect. It does not become valid by generating it here. Generated ${formatDate(new Date())} for ${data.unit_label}, ${data.project_name}.`
  },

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

export const POA_POWER_KEYS = Object.keys(POA_POWERS)

export const CONTRACT_TEMPLATE_KEYS = Object.keys(TEMPLATES)
