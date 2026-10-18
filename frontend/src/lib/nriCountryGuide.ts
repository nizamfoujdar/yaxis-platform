// Country-specific DTAA (Double Taxation Avoidance Agreement) and POA
// notarization guidance — one data source powering both the country guide
// page and cross-links from the capital gains calculator and POA generator.
// Keyed the same as CURRENCY_META so the two stay easy to cross-reference.
// General orientation only — treaty text and consular procedure change; the
// buyer's CA and the relevant consulate's own published process are the
// authority, not this page.

export interface CountryGuide {
  currency: string
  country: string
  dtaa: {
    status: string
    capitalGains: string
    foreignCredit: string
    homeFilingNote: string
  }
  notarization: {
    consulate: string
    process: string[]
    apostille: string
    timeline: string
  }
}

export const COUNTRY_GUIDES: CountryGuide[] = [
  {
    currency: 'USD',
    country: 'United States',
    dtaa: {
      status: 'India–US DTAA in force since 1991. Capital gains on Indian immovable property are taxable in India (source country) under Article 13 — the US does not get first right of taxation here.',
      capitalGains: 'India taxes the gain (LTCG/STCG as computed under Indian law, with TDS deducted at sale). The US separately taxes the same gain as part of worldwide income, since US citizens/green-card holders are taxed on worldwide income regardless of residence.',
      foreignCredit: 'Claim the Indian tax paid as a Foreign Tax Credit on Form 1116 against US tax on the same gain, so the income isn\'t taxed twice in full — the mechanics (character of gain, basis in USD at date of purchase vs. sale) are where a cross-border CA earns their fee.',
      homeFilingNote: 'Also relevant: FBAR (FinCEN 114) if aggregate foreign accounts exceed $10,000, and Form 8938 (FATCA) above its thresholds — an Indian property sale routing through an NRO account can trigger both.',
    },
    notarization: {
      consulate: 'The Indian Consulate/Embassy with jurisdiction over your US state of residence (e.g. Consulate General of India, New York/San Francisco/Chicago/Houston/Atlanta, or the Embassy in Washington D.C.).',
      process: [
        'Draft the POA (use the generator on this page as a starting point — a lawyer should still review it).',
        'Book a notarial/attestation appointment with the consulate — most now route through their outsourced visa/consular-services partner (e.g. CGi/VFS in several jurisdictions); check the specific consulate\'s current portal.',
        'Sign the POA in person before the consular officer with a valid passport, OCI/visa status, and the property documents (sale deed or allotment letter) for reference.',
        'The consulate attests the document — this is what makes it acceptable for stamping/registration in India, not a US notary public\'s stamp alone.',
        'Courier the attested original to your attorney/agent in India for adjudication and, where required, stamping and registration within the applicable time limit.',
      ],
      apostille: 'A US notary\'s apostille (under the Hague Convention) is not a substitute for consular attestation on a POA meant for use in India — India is now a Hague Apostille member, but Indian sub-registrars have historically insisted on consular attestation for POAs specifically. Confirm current practice with your attorney before relying on apostille alone.',
      timeline: 'Typically 2–6 weeks end to end, dominated by consular appointment availability — book as early as the sale timeline allows.',
    },
  },
  {
    currency: 'GBP',
    country: 'United Kingdom',
    dtaa: {
      status: 'India–UK DTAA in force since 1993 (revised). Capital gains on Indian immovable property are taxable in India under Article 14 — the source-country rule applies here too.',
      capitalGains: 'India taxes the gain and deducts TDS at sale. If you\'re UK tax-resident, the same gain may also fall into UK Capital Gains Tax on foreign property, reportable via Self Assessment.',
      foreignCredit: 'Claim Foreign Tax Credit Relief in the UK for the Indian tax already paid, via the Self Assessment foreign pages — relief is capped at the UK tax that would otherwise be due on the same gain, so it doesn\'t eliminate a UK top-up if UK rates are higher.',
      homeFilingNote: 'UK residents (not just domiciled) generally report worldwide gains; remittance-basis users have different rules — this is a genuinely fact-specific area, get it checked before the sale, not after.',
    },
    notarization: {
      consulate: 'The Consulate General of India or High Commission of India with jurisdiction over your UK region (London High Commission, or Consulates General in Birmingham/Edinburgh where applicable).',
      process: [
        'Draft the POA and have it reviewed by a lawyer familiar with Indian property law.',
        'Book an attestation appointment — UK consular services are frequently handled through an outsourced partner; check the current booking portal for your jurisdiction.',
        'Attend in person with passport, visa/BRP status, and property documents; sign before the consular officer.',
        'Collect the attested POA and courier the original to India for adjudication/stamping/registration.',
      ],
      apostille: 'UK notarial apostille alone is generally not accepted for a POA used to transact Indian immovable property — consular attestation is the safer, more widely accepted route; confirm with your Indian lawyer before the sale closes.',
      timeline: 'Typically 2–4 weeks, appointment availability permitting.',
    },
  },
  {
    currency: 'AED',
    country: 'United Arab Emirates',
    dtaa: {
      status: 'India–UAE DTAA in force since 1993 (amended 2007). Capital gains on Indian immovable property are taxable in India under Article 13.',
      capitalGains: 'India taxes the gain and deducts TDS at sale, same as any other NRI seller. The UAE has no personal income tax or capital gains tax, so there is generally no second layer of home-country tax to credit against — this is the single biggest practical difference from a US/UK-resident NRI\'s exposure.',
      foreignCredit: 'Not usually applicable, given no UAE personal tax — but confirm your specific residency/visa category doesn\'t create exposure elsewhere (e.g. if you retain tax residency in another country for treaty purposes).',
      homeFilingNote: 'No UAE income tax filing obligation for individuals. The main compliance item remains the Indian side — TDS, Form 15CA/15CB for repatriating sale proceeds, and any Indian ITR filing obligation the sale itself triggers.',
    },
    notarization: {
      consulate: 'The Consulate General of India in Dubai, or the Embassy of India in Abu Dhabi, depending on your Emirate of residence.',
      process: [
        'Draft the POA for review by an Indian property lawyer.',
        'Many UAE-based NRIs also get the POA notarized locally (UAE Ministry of Justice notary) and then attested by the Ministry of Foreign Affairs and the Indian Consulate/Embassy — a two-step local + consular chain rather than consulate-only.',
        'Attend the consular appointment in person with passport, Emirates ID/visa, and property documents.',
        'Courier the fully attested original to India for adjudication and registration.',
      ],
      apostille: 'The UAE is a Hague Apostille member as of 2022 — but for a POA specifically intended for Indian property transactions, Indian Consulate attestation remains the route most Indian sub-registrars expect; treat apostille as a possible supplement, not a replacement.',
      timeline: 'Typically 2–3 weeks — UAE consular services are generally faster to book than in the US/UK given proximity and volume.',
    },
  },
  {
    currency: 'SGD',
    country: 'Singapore',
    dtaa: {
      status: 'India–Singapore DTAA in force since 1994 (amended several times, most recently aligned with the India-Mauritius protocol changes). Capital gains on Indian immovable property are taxable in India under Article 13.',
      capitalGains: 'India taxes the gain and deducts TDS at sale. Singapore does not tax capital gains for individuals (no general CGT regime), so — similar to UAE — there is usually no second layer of Singapore tax on the property sale itself.',
      foreignCredit: 'Not typically applicable given Singapore\'s no-CGT regime — but if any part of the proceeds is treated as trading/business income under Singapore rules (e.g. frequent property transactions), that changes the analysis; get this checked if it applies to you.',
      homeFilingNote: 'No Singapore filing obligation on the capital gain itself for most individual sellers. Indian-side compliance (TDS, Form 15CA/15CB, ITR) remains the primary obligation.',
    },
    notarization: {
      consulate: 'The High Commission of India, Singapore.',
      process: [
        'Draft the POA for review by an Indian property lawyer.',
        'Book an attestation appointment with the High Commission (or its outsourced consular-services partner where applicable).',
        'Attend in person with passport, employment pass/PR card, and property documents.',
        'Courier the attested original to India for adjudication and registration.',
      ],
      apostille: 'Singapore is a Hague Apostille member, but Indian consular attestation is still the more reliably accepted route for a property POA — confirm current sub-registrar practice with your lawyer.',
      timeline: 'Typically 2–3 weeks.',
    },
  },
  {
    currency: 'CAD',
    country: 'Canada',
    dtaa: {
      status: 'India–Canada DTAA in force since 1997. Capital gains on Indian immovable property are taxable in India under Article 13.',
      capitalGains: 'India taxes the gain and deducts TDS at sale. Canada separately taxes 50% of the capital gain (the taxable capital gain inclusion rate) as part of worldwide income for residents.',
      foreignCredit: 'Claim a Foreign Tax Credit on your Canadian T1 return (Form T2209) for the Indian tax paid, up to the Canadian tax otherwise payable on the same gain — currency conversion (INR→CAD at the right dates) and correctly computing adjusted cost base are the common error points.',
      homeFilingNote: 'Canadian residents must also report specified foreign property over CAD 100,000 on Form T1135 — an Indian property held (not just sold) can trigger this reporting obligation independently of the sale.',
    },
    notarization: {
      consulate: 'The Consulate General of India (Toronto, Vancouver) or the High Commission of India (Ottawa), by jurisdiction.',
      process: [
        'Draft the POA for review by an Indian property lawyer.',
        'Book an attestation appointment — Canadian consular services are frequently routed through an outsourced partner; check the specific office\'s current process.',
        'Attend in person with passport, PR card/status document, and property documents.',
        'Courier the attested original to India for adjudication and registration.',
      ],
      apostille: 'Canada is not yet a Hague Apostille member for all document types in the way some other jurisdictions are — consular attestation is the standard, expected route for a POA used on Indian property.',
      timeline: 'Typically 3–5 weeks — plan earlier given fewer appointment slots outside Toronto/Vancouver.',
    },
  },
  {
    currency: 'EUR',
    country: 'Eurozone (illustrative — Germany)',
    dtaa: {
      status: 'India has separate DTAAs with most Eurozone countries (Germany\'s dates to 1995/1996 revision) — this entry illustrates the general pattern using Germany; check the specific treaty for your country of residence, as rates and mechanisms differ across the Eurozone.',
      capitalGains: 'Under most India–EU-country treaties, capital gains on Indian immovable property are taxable in India under the equivalent of Article 13. India deducts TDS at sale as usual.',
      foreignCredit: 'Most Eurozone countries allow a foreign tax credit for the Indian tax paid, claimed through your home-country annual tax return — the exact form and credit-cap mechanics are country-specific, unlike the UK/US/Canada entries above which are single-country and more precisely statable.',
      homeFilingNote: 'Because "Eurozone" spans many separate tax systems, get country-specific confirmation from a CA licensed in your actual country of residence before relying on this summary for a real transaction.',
    },
    notarization: {
      consulate: 'The Embassy of India or nearest Consulate General in your specific European country of residence — jurisdiction varies country by country within the Eurozone.',
      process: [
        'Draft the POA for review by an Indian property lawyer.',
        'Book an attestation appointment with the Indian embassy/consulate for your country.',
        'Attend in person with passport, residence permit, and property documents.',
        'Courier the attested original to India for adjudication and registration.',
      ],
      apostille: 'Most Eurozone countries are Hague Apostille members, but Indian consular attestation is still the more reliably accepted route for a property POA in India — confirm current practice with your lawyer.',
      timeline: 'Typically 2–4 weeks, varies by country and consular appointment availability.',
    },
  },
]

export function getCountryGuide(currency: string): CountryGuide {
  return COUNTRY_GUIDES.find((c) => c.currency === currency) || COUNTRY_GUIDES[0]
}
