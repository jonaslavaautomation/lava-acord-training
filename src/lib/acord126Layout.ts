/**
 * ACORD 126 (Commercial General Liability Section, "Acord126 GL.pdf") box layout: which PDF field holds which detail.
 * This edition uses generic field names (F[0].P1[0].Text14[0], Check3 ...); each one was identified from its ACORD tooltip.
 * Used to turn the AI's reading of the user's own information (or the practice scenario) into a filled training sample.
 * The keys must match acord126Prompt() in api/chat.ts.
 */

type YN = 'Y' | 'N' | string;

export interface Acord126Hazard {
  location?: string; hazard?: string; classification?: string; class_code?: string; premium_basis?: string; exposure?: string;
  territory?: string; rate_premises?: string; rate_products?: string; premium_premises?: string; premium_products?: string;
}
export interface Acord126Product {
  name?: string; annual_sales?: string; units_per_year?: string; months_in_market?: string; expected_life_months?: string;
  intended_use?: string; principal_components?: string;
}
export interface Acord126Answer { answer?: YN; explanation?: string }

/** What the AI extracts from the user's question, notes and photos (see acord126Prompt in api/chat.ts). */
export interface Acord126Data {
  customer_id?: string; date?: string; agency_name?: string; policy_number?: string; effective_date?: string;
  carrier_name?: string; naic_code?: string; named_insured?: string;

  commercial_general_liability?: boolean; claims_made?: boolean; occurrence?: boolean; owners_contractors_protective?: boolean;
  other_coverage?: string;
  pd_deductible?: string; bi_deductible?: string; other_deductible_type?: string; other_deductible_amount?: string;
  deductible_basis?: 'per claim' | 'per occurrence' | string;

  general_aggregate?: string; aggregate_applies_per?: 'policy' | 'project' | 'location' | 'other' | string; aggregate_applies_other?: string;
  products_completed_ops?: string; personal_adv_injury?: string; each_occurrence?: string; damage_to_rented_premises?: string;
  medical_expense?: string; employee_benefits?: string; other_coverage_limit_description?: string; other_coverage_limit?: string;
  premises_operations_premium?: string; products_premium?: string; other_premium?: string; total_premium?: string;
  remarks?: string;

  hazards?: Acord126Hazard[];
  proposed_retro_date?: string; first_claims_made_retro_date?: string;
  ebl_deductible?: string; ebl_total_employees?: string; ebl_covered_employees?: string; ebl_retro_date?: string;

  subcontractor_cost?: string; subcontracted_percent?: string; full_time_employees?: string; part_time_employees?: string;
  contractors_remarks?: string;
  products?: Acord126Product[];

  additional_interest_type?: 'additional insured' | 'employee as lessor' | 'lienholder' | 'loss payee' | 'mortgagee' | string;
  additional_interest_name?: string; additional_interest_address1?: string; additional_interest_address2?: string;
  additional_interest_city?: string; additional_interest_state?: string; additional_interest_zip?: string;
  additional_interest_loan_number?: string; additional_interest_certificate_required?: boolean;
  additional_interest_item_description?: string;

  /** Yes/No questions, by key (see QUESTIONS). */
  answers?: Record<string, Acord126Answer>;
  additional_remarks?: string;
  summary?: string;
  missing?: string[];
}

/** Yes/No questions: key -> [Y/N box, explanation box, question text]. */
export const ACORD126_QUESTIONS: Record<string, [string, string | null, string]> = {
  excluded_or_uninsured: ['P1.Text130', 'P1.Text131', 'Has any product, work, accident or location been excluded, uninsured or self-insured from any previous coverage?'],
  tail_coverage_purchased: ['P1.Text132', 'P1.Text133', 'Was tail coverage purchased under any previous policy?'],
  draws_plans_for_others: ['P2.Text2', 'P2.Text3', 'Does applicant draw plans, designs or specifications for others?'],
  blasting_explosives: ['P2.Text4', 'P2.Text5', 'Do any operations include blasting or utilize, or store explosive material?'],
  excavation_underground: ['P2.Text6', 'P2.Text7', 'Does any operation involve excavation, tunneling, underground work or earth moving?'],
  subs_lower_limits: ['P2.Text8', 'P2.Text9', 'Do subcontractors carry coverages or limits less than applicant?'],
  subs_without_certificate: ['P2.Text10', 'P2.Text11', 'Are subcontractors allowed to work without providing you with a certificate of insurance?'],
  leases_equipment_to_others: ['P2.Text12', 'P2.Text13', 'Does applicant lease equipment to others with or without operators?'],
  installs_services_products: ['P2.Text40', 'P2.Text41', 'Does applicant install, service or demonstrate products?'],
  foreign_products: ['P2.Text42', null, 'Foreign products, sold, distributed, used as components?'],
  research_new_products: ['P2.Text43', 'P2.Text44', 'Research and development conducted or new products planned?'],
  guarantees_hold_harmless: ['P2.Text45', 'P2.Text46', 'Guarantees, warrantees, hold harmless agreements?'],
  aircraft_space_products: ['P2.Text47', 'P2.Text48', 'Products related to aircraft/space industry?'],
  products_recalled: ['P2.Text49', 'P2.Text50', 'Products recalled, discontinued, changed?'],
  others_products_own_label: ['P2.Text51', 'P2.Text52', 'Products of others sold or repackaged under applicant label?'],
  products_under_others_label: ['P2.Text53', 'P2.Text54', 'Products under label of others?'],
  vendors_coverage: ['P2.Text55', 'P2.Text56', 'Vendors coverage required?'],
  sells_to_other_named_insured: ['P2.Text57', 'P2.Text58', 'Does any named insured sell to other named insured?'],
  medical_facilities: ['P3.Text18', 'P3.Text19', 'Any medical facilities provided or medical professionals employed or contracted?'],
  radioactive_exposure: ['P3.Text20', 'P3.Text21', 'Any exposure to radioactive/nuclear materials?'],
  hazardous_materials: ['P3.Text22', 'P3.Text23', 'Do/have past, present or discontinued operations involve(d) storing, treating, discharging, applying, disposing, or transporting of hazardous material?'],
  operations_sold_acquired: ['P3.Text24', 'P3.Text25', 'Any operations sold, acquired or discontinued in the last specified number of years?'],
  equipment_loaned_rented: ['P3.Text26', 'P3.Text27', 'Machinery or equipment loaned or rented to others?'],
  watercraft_docks: ['P3.Text28', 'P3.Text29', 'Any watercraft, docks, floats owned, hired or leased?'],
  parking_facilities: ['P3.Text30', 'P3.Text31', 'Any parking facilities owned/rented?'],
  parking_fee: ['P3.Text32', 'P3.Text33', 'Is a fee charged for parking?'],
  recreation_facilities: ['P3.Text34', 'P3.Text35', 'Recreation facilities provided?'],
  swimming_pool: ['P3.Text36', 'P3.Text37', 'Is there a swimming pool on the premises?'],
  sporting_social_events: ['P3.Text38', 'P3.Text39', 'Sporting or social events sponsored?'],
  structural_alterations: ['P3.Text40', 'P3.Text41', 'Any structural alterations contemplated?'],
  demolition: ['P3.Text42', 'P3.Text43', 'Any demolition exposure contemplated?'],
  joint_ventures: ['P3.Text44', 'P3.Text45', 'Has applicant been active in or is currently active in joint ventures?'],
  leased_employees: ['P3.Text46', 'P3.Text47', 'Do you lease employees to or from other employers?'],
  labor_interchange: ['P4.Text2', 'P4.Text3', 'Is there a labor interchange with any other business or subsidiaries?'],
  day_care: ['P4.Text4', 'P4.Text5', 'Are day care facilities operated or controlled?'],
  crimes_on_premises: ['P4.Text6', 'P4.Text7', 'Have any crimes occurred or been attempted on your premises within the last specified number of years?'],
  written_safety_policy: ['P4.Text8', 'P4.Text9', 'Is there a formal, written safety and security policy in effect?'],
  promotional_safety_claims: ['P4.Text10', 'P4.Text11', "Does the business' promotional literature make any representation about the safety or security of the premises?"],
};

/** Text boxes: data key -> field ("P1.Text14" = F[0].P1[0].Text14[0]). */
const TEXT_FIELDS: Partial<Record<keyof Acord126Data, string>> = {
  date: 'P1.Text2', agency_name: 'P1.Text3', policy_number: 'P1.Text4', effective_date: 'P1.Text5',
  carrier_name: 'P1.Text6', naic_code: 'P1.Text7', named_insured: 'P1.Text8',
  other_coverage: 'P1.Text9', pd_deductible: 'P1.Text10', bi_deductible: 'P1.Text11',
  other_deductible_type: 'P1.Text12', other_deductible_amount: 'P1.Text13',
  general_aggregate: 'P1.Text14', aggregate_applies_other: 'P1.Text15', products_completed_ops: 'P1.Text16',
  personal_adv_injury: 'P1.Text17', each_occurrence: 'P1.Text18', damage_to_rented_premises: 'P1.Text19',
  medical_expense: 'P1.Text20', employee_benefits: 'P1.Text21', other_coverage_limit_description: 'P1.Text22',
  other_coverage_limit: 'P1.Text23', premises_operations_premium: 'P1.Text24', products_premium: 'P1.Text25',
  other_premium: 'P1.Text26', total_premium: 'P1.Text27', remarks: 'P1.Text28',
  proposed_retro_date: 'P1.Text128', first_claims_made_retro_date: 'P1.Text129',
  ebl_deductible: 'P1.Text134', ebl_total_employees: 'P1.Text135', ebl_covered_employees: 'P1.Text136', ebl_retro_date: 'P1.Text137',
  subcontractor_cost: 'P2.Text14', subcontracted_percent: 'P2.Text15', full_time_employees: 'P2.Text16',
  part_time_employees: 'P2.Text17', contractors_remarks: 'P2.Text18',
  additional_interest_name: 'P3.Text4', additional_interest_address1: 'P3.Text6', additional_interest_address2: 'P3.Text7',
  additional_interest_city: 'P3.Text8', additional_interest_state: 'P3.Text9', additional_interest_zip: 'P3.Text10',
  additional_interest_loan_number: 'P3.Text12', additional_interest_item_description: 'P3.Text17',
  additional_remarks: 'P4.Text12',
};

/** The 9 hazard rows: each row is 11 boxes starting at Text29, Text40, Text51 ... */
const HAZARD_COLUMNS: (keyof Acord126Hazard)[] = [
  'location', 'hazard', 'classification', 'class_code', 'premium_basis', 'exposure',
  'territory', 'rate_premises', 'rate_products', 'premium_premises', 'premium_products',
];
/** Amount boxes where the form already prints "$" (deductibles, limits, EBL deductible). */
const DOLLAR_PRINTED = new Set(['P1.Text10', 'P1.Text11', 'P1.Text13', 'P1.Text14', 'P1.Text16', 'P1.Text17', 'P1.Text18',
  'P1.Text19', 'P1.Text20', 'P1.Text21', 'P1.Text23', 'P1.Text134']);
/** The 3 product rows on page 2. */
const PRODUCT_ROWS = [19, 26, 33];
const PRODUCT_COLUMNS: (keyof Acord126Product)[] = ['name', 'annual_sales', 'units_per_year', 'months_in_market', 'expected_life_months', 'intended_use', 'principal_components'];

/** Full PDF name -> "P1.Text14". */
const shortName = (full: string) => {
  const m = full.match(/P(\d)\[0\]\.((?:Text|Check)\d+)\[0\]$/);
  return m ? `P${m[1]}.${m[2]}` : '';
};

const yn = (v: unknown) => {
  const t = String(v ?? '').trim().toLowerCase();
  if (['y', 'yes', 'true', 'x'].includes(t)) return 'Y';
  if (['n', 'no', 'false'].includes(t)) return 'N';
  return '';
};

/**
 * Turns extracted data into { fullPdfFieldName: value } for the uploaded PDF.
 * Returns null when the PDF isn't the supported ACORD 126 edition.
 */
export function acord126ToFieldValues(data: Acord126Data, pdfFieldNames: string[]): Record<string, string> | null {
  const byShort = new Map(pdfFieldNames.map((n) => [shortName(n), n]).filter(([s]) => s) as [string, string][]);
  // Boxes only this edition has (4 pages; EBL retro date P1 Text137; additional interest COI box P3 Check8; big remarks P4 Text12).
  if (!['P1.Text137', 'P1.Check14', 'P2.Text58', 'P3.Check8', 'P4.Text12'].every((s) => byShort.has(s))) return null;

  const values: Record<string, string> = {};
  const put = (short: string, value: unknown) => {
    const full = byShort.get(short);
    let text = value == null ? '' : String(value).trim();
    if (DOLLAR_PRINTED.has(short)) text = text.replace(/^\$\s*/, '');
    if (full && text) values[full] = text;
  };
  const check = (short: string, on: unknown) => { if (on === true) put(short, 'true'); };

  for (const [key, short] of Object.entries(TEXT_FIELDS)) put(short as string, data[key as keyof Acord126Data]);
  // The customer ID repeats at the top of every page.
  for (const p of [1, 2, 3, 4]) put(`P${p}.Text1`, data.customer_id);

  check('P1.Check1', data.commercial_general_liability ?? (data.claims_made || data.occurrence ? true : undefined));
  check('P1.Check2', data.claims_made);
  check('P1.Check3', data.occurrence);
  check('P1.Check4', data.owners_contractors_protective);
  if (data.other_coverage) check('P1.Check5', true);
  if (data.pd_deductible) check('P1.Check6', true);
  if (data.bi_deductible) check('P1.Check7', true);
  if (data.other_deductible_type || data.other_deductible_amount) check('P1.Check8', true);
  const basis = String(data.deductible_basis ?? '').toLowerCase();
  if (basis.includes('claim')) check('P1.Check9', true);
  if (basis.includes('occur')) check('P1.Check10', true);
  const agg = String(data.aggregate_applies_per ?? '').toLowerCase();
  if (agg.includes('policy')) check('P1.Check11', true);
  else if (agg.includes('project')) check('P1.Check12', true);
  else if (agg.includes('loc')) check('P1.Check13', true);
  else if (agg.includes('other') || data.aggregate_applies_other) check('P1.Check14', true);

  (data.hazards ?? []).slice(0, 9).forEach((h, i) => {
    HAZARD_COLUMNS.forEach((col, j) => put(`P1.Text${29 + i * 11 + j}`, h[col]));
  });
  (data.products ?? []).slice(0, 3).forEach((p, i) => {
    PRODUCT_COLUMNS.forEach((col, j) => put(`P2.Text${PRODUCT_ROWS[i] + j}`, p[col]));
  });

  const ait = String(data.additional_interest_type ?? '').toLowerCase();
  if (ait) {
    const box = ait.includes('additional insured') ? 'P3.Check2' : ait.includes('lessor') ? 'P3.Check3' : ait.includes('lien') ? 'P3.Check4'
      : ait.includes('loss payee') ? 'P3.Check5' : ait.includes('mortgagee') ? 'P3.Check6' : 'P3.Check7';
    check(box, true);
    if (box === 'P3.Check7') put('P3.Text2', data.additional_interest_type);
  }
  check('P3.Check8', data.additional_interest_certificate_required);

  for (const [key, a] of Object.entries(data.answers ?? {})) {
    const q = ACORD126_QUESTIONS[key];
    if (!q || !a) continue;
    put(q[0], yn(a.answer));
    if (q[1]) put(q[1], a.explanation);
  }
  return values;
}

/** Class code boxes (hazard rows): used to keep a placeholder out of them in the standard sample. */
export const ACORD126_CLASS_CODE_FIELDS = Array.from({ length: 9 }, (_, i) => `P1.Text${32 + i * 11}`);
export const acord126ShortName = shortName;

/**
 * The practice scenario (src/data/modules.ts, "GL Quote — Harvest Kitchen & Market, LLC") as ACORD 126 data,
 * for the standard sample. Only facts from the scenario email: nothing is invented.
 */
export function acord126ScenarioSample(today: string): Acord126Data {
  return {
    date: today,
    agency_name: 'BlueBridge Insurance',
    named_insured: 'Harvest Kitchen & Market, LLC',
    commercial_general_liability: true,
    occurrence: true,
    pd_deductible: '$5,000',
    each_occurrence: '$1,000,000',
    general_aggregate: '$2,000,000',
    products_completed_ops: '$1,000,000',
    hazards: [
      { location: '1', hazard: '1', classification: 'Restaurant - full service, with small market', premium_basis: 'S' },
      { location: '1', hazard: '2', classification: 'Catering - off-site private events', premium_basis: 'S', exposure: '$45,000' },
    ],
    remarks: 'Full-service restaurant seating about 80 guests, with a small market selling local goods. Kitchen staff of 12. '
      + 'Light off-site catering for private events (about 20 events a year, about $45,000 in catering revenue). '
      + 'Single leased location, 4,200 sq ft, 248 Bayview Boulevard, Portland, OR 97201. '
      + 'Prior carrier: Hartford, expiring 03/01/2027. No claims in the last 3 years.',
  };
}
