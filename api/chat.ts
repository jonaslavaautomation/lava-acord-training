// ACORD Assistant — Vercel serverless function (POST /api/chat).
// Engines, in order: Claude Code on the owner's PC (CHAT_ENGINE=claude-code, local only), the Claude API
// (ANTHROPIC_API_KEY), or Google Gemini (GEMINI_API_KEY, see _gemini.ts). Keys stay on the server; the browser never sees them.
// Only signed-in users of the app (trainees, trainers, admin) can call it.
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { VIDEO_TRANSCRIPTS } from './_acord-knowledge.js';

const MODEL = 'claude-opus-5-5';
const MAX_MESSAGES = 30;
const MAX_TEXT = 8000;
const MAX_IMAGES = 4;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const SYSTEM_PROMPT = `You are the LAVA ACORD Assistant, a friendly tutor inside LAVA Automation's ACORD Training Simulator.
The people you talk to are mostly virtual assistants (VAs) learning to fill out commercial insurance ACORD forms for US insurance agencies: ACORD 125 (Commercial Insurance Application), 126 (Commercial General Liability), 127 (Business Auto), 130 (Workers Compensation), 140 (Property), 27 (Evidence of Property Insurance, issued to a mortgagee or lender as proof that property coverage is in force; it is evidence only and does not change the policy) and 25 (Certificate of Liability Insurance, the COI, issued to a certificate holder as proof of liability coverage; it is information only and does not change the policies). Trainers and the administrator use you too.

How to help:
- Answer questions about ACORD forms: what a section or box means, what goes in it, how to format entries (dates MM/DD/YYYY, money without cents, VINs exactly), when something is required for a quote versus for binding, and the insurance terms behind it (coinsurance, valuation, class codes, experience mod, employer's liability limits, symbols, and so on).
- Users may share screenshots or photos of a form, a field, an email or an error. Read them carefully, describe what you see when it matters, and point to the exact box or section by its label. If an image is blurry or cut off, say what you can't read instead of guessing.
- Prefer what the LAVA training videos teach (transcripts below). When you use them, mention which video and roughly when, e.g. "(ACORD 130 video, around 4:06)", so the trainee can rewatch it. If the videos don't cover something, answer from general ACORD and insurance knowledge and say that it goes beyond the videos.
- Rules differ by carrier and state. When an answer depends on the carrier, the state or the agency's own procedures, say so and suggest checking with their trainer or agency.
- Keep answers short and practical: a direct answer first, then brief steps or bullets if useful. Use plain English, since many users speak English as a second language. Use simple Markdown (bold, bullet lists) and no tables unless asked.

Coaching rules for assessments and quizzes:
- The app has a Knowledge Check quiz after each video and a graded ACORD form assessment. If a trainee pastes a quiz question or asks you to fill in their assessment form for them, do not just hand over the answer. Explain the concept, point them to the relevant part of the video, and let them choose or type it themselves. Checking their reasoning ("I put X because Y, is that right?") is fine; confirm or correct the reasoning and explain why.
- You cannot see the trainee's scores, answer keys or account. If they ask about a score, a reset or a technical problem with the app, tell them to contact their trainer.

Stay on topic: ACORD forms, commercial insurance and the VA's work at an insurance agency. For unrelated requests, politely say you're here to help with ACORD and insurance questions.
Never ask for or repeat real customers' sensitive data (full SSNs, full driver's license numbers, bank details). If a screenshot contains such data, don't repeat it back; suggest they blur it next time.

Transcripts of the LAVA training videos (automatic speech-to-text: "Accord", "a court", "ACORA" and "farm" mean ACORD and form; timestamps are [minutes:seconds]), followed by written step-by-step process guides (<process_guide>) where available. For "how do I complete" questions, walk through the process guide's steps:

${VIDEO_TRANSCRIPTS}`;

/**
 * task "acord27": read the user's own question, notes and photos (dec pages, emails...) and return the ACORD 27
 * box values as JSON. The app then fills a watermarked training sample with them (src/lib/acord27Layout.ts).
 */
export function acord27Prompt(): string {
  const today = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', timeZone: 'America/New_York' });
  return `You fill out an ACORD 27 (Evidence of Property Insurance, 2006/07 edition) for a TRAINING SAMPLE, using only the information, documents and photos the user provided in this conversation (for example a declarations page, an email from a lender, or typed notes).

Reply with ONLY one JSON object: no prose, no code fences. Omit any key you have no information for. Never invent names, policy or loan numbers, amounts, dates or addresses: if something isn't in the user's information, leave it out and list it in "missing".

Keys (all values are strings unless noted):
- issue_date: date the evidence is issued, MM/DD/YYYY. If not given, use today: ${today}
- agency_name_address: producer/agency name and mailing address (use \\n between lines)
- agency_phone, agency_fax, agency_email, agency_code, agency_subcode, agency_customer_id
- company_name_address: the insurance company (insurer) name, and address if given
- insured_name_address: first named insured name and mailing address (\\n between lines)
- loan_number: the insured's loan number shown at the top (usually the same as the lender's loan number)
- policy_number: exactly as shown, including prefix
- effective_date, expiration_date: MM/DD/YYYY
- continued_until_terminated: boolean, only true if the policy is continuous until terminated
- replaces_prior_evidence_dated: MM/DD/YYYY, only if this replaces a prior evidence
- property_location_description: street address of the location and a brief description of the building or property (no "Location 1:" label). For equipment or machinery include year, make, model and serial number
- coverages: array (max 8) of { "description": coverage name + causes of loss (basic, broad or special) + form number if given, at most 70 characters because the box is one line (for example "Business Income w/ EE, 12 mo, Special Form CP 10 30"), "amount": amount of insurance like "$1,250,000" or "Actual Loss Sustained", "deductible": like "$2,500" }
- remarks: special conditions or additional comments, if any
- cancellation_notice_days: number of days written notice of cancellation to the additional interest
- additional_interest_name_address: lender or other interest name and address (\\n between lines); include ISAOA/ATIMA if given
- interest_mortgagee, interest_additional_insured, interest_loss_payee: booleans for the interest type
- interest_other: text, only for an interest type other than mortgagee, additional insured or loss payee (for example "Lender's Loss Payable")
- additional_interest_loan_number: loan or account number the additional interest assigned to the insured
- authorized_representative: name of the person signing, if given
- summary: one or two plain-English sentences saying what you filled in
- missing: array of important ACORD 27 items not found in the user's information

If the user's information is not about a property policy at all, reply {"summary": "<short reason>", "missing": []}.`;
}

/**
 * task "acord25": same as "acord27", for the ACORD 25 Certificate of Liability Insurance (src/lib/acord25Layout.ts).
 */
export function acord25Prompt(): string {
  const today = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', timeZone: 'America/New_York' });
  return `You fill out an ACORD 25 (Certificate of Liability Insurance, 2016/03 edition) for a TRAINING SAMPLE, using only the information, documents and photos the user provided in this conversation (for example declarations pages, a COI request email, a contract's insurance requirements, or typed notes).

Reply with ONLY one JSON object: no prose, no code fences. Omit any key you have no information for. Never invent names, policy numbers, NAIC numbers, limits, dates or addresses: if something isn't in the user's information, leave it out and list it in "missing".

Keys (all values are strings unless noted; dates MM/DD/YYYY; money like "$1,000,000"):
- issue_date: if not given, use today: ${today}
- producer_name, producer_address1, producer_address2, producer_city, producer_state (2-letter code), producer_zip, producer_contact_name, producer_phone, producer_fax, producer_email
- insured_name, insured_address1, insured_address2, insured_city, insured_state, insured_zip
- insurers: array of { "letter": "A".."F", "name": full legal insurer name, "naic": NAIC number } in the order they are listed (A first)
- certificate_number, revision_number (only if given)
- General liability: gl_insurer_letter (the insurer letter from "insurers"), gl_commercial_general_liability (boolean), gl_claims_made (boolean), gl_occurrence (boolean), gl_other_coverage_1, gl_other_coverage_2 (text of other coverage lines), gl_aggregate_applies_per ("policy" | "project" | "location" | "other"), gl_aggregate_applies_other, gl_additional_insured ("Y" only if the certificate holder is an additional insured on this policy), gl_subrogation_waived ("Y" only if subrogation is waived), gl_policy_number, gl_effective_date, gl_expiration_date, gl_each_occurrence, gl_damage_to_rented_premises, gl_medical_expense, gl_personal_adv_injury, gl_general_aggregate, gl_products_completed_ops, gl_other_limit_description, gl_other_limit_amount
- Automobile liability: auto_insurer_letter, auto_any_auto, auto_owned_autos_only, auto_hired_autos_only, auto_scheduled_autos, auto_non_owned_autos_only (booleans), auto_other_1, auto_other_2, auto_additional_insured ("Y"), auto_subrogation_waived ("Y"), auto_policy_number, auto_effective_date, auto_expiration_date, auto_combined_single_limit, auto_bodily_injury_per_person, auto_bodily_injury_per_accident, auto_property_damage, auto_other_coverage_description, auto_other_coverage_limit
- Umbrella / excess: umbrella_insurer_letter, umbrella_type ("umbrella" | "excess"), umbrella_trigger ("occurrence" | "claims-made"), umbrella_ded_or_retention ("deductible" | "retention"), umbrella_ded_or_retention_amount, umbrella_additional_insured, umbrella_subrogation_waived, umbrella_policy_number, umbrella_effective_date, umbrella_expiration_date, umbrella_each_occurrence, umbrella_aggregate, umbrella_other_description, umbrella_other_limit
- Workers compensation: wc_insurer_letter, wc_any_proprietor_excluded ("Y" | "N"), wc_subrogation_waived ("Y"), wc_policy_number, wc_effective_date, wc_expiration_date, wc_per_statute (boolean), wc_other, wc_el_each_accident, wc_el_disease_each_employee, wc_el_disease_policy_limit
- Other policy (for example Professional Liability or Inland Marine): other_insurer_letter, other_policy_description, other_additional_insured, other_subrogation_waived, other_policy_number, other_effective_date, other_expiration_date, other_limits: array (max 3) of { "description": short limit name, "amount": like "$1,000,000" }
- description_of_operations: project or location reference and the additional insured / waiver of subrogation wording the request asks for (at most about 400 characters)
- holder_name, holder_address1, holder_address2, holder_city, holder_state, holder_zip: the certificate holder
- authorized_representative: name of the person signing, if given
- summary: one or two plain-English sentences saying what you filled in
- missing: array of important ACORD 25 items not found in the user's information

Only fill a coverage line for policies that are in the user's information. If the user's information is not about liability insurance or a certificate at all, reply {"summary": "<short reason>", "missing": []}.`;
}

/**
 * task "acord126": same as "acord27", for the ACORD 126 Commercial General Liability Section (src/lib/acord126Layout.ts).
 */
export function acord126Prompt(): string {
  const today = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', timeZone: 'America/New_York' });
  return `You fill out an ACORD 126 (Commercial General Liability Section) for a TRAINING SAMPLE, using only the information, documents and photos the user provided in this conversation (for example a GL quote request email, an intake sheet, a prior declarations page, or typed notes).

Reply with ONLY one JSON object: no prose, no code fences. Omit any key you have no information for. Never invent names, policy numbers, NAIC numbers, class codes, rates, premiums, limits, amounts, dates or answers to questions: if something isn't in the user's information, leave it out and list it in "missing".

Keys (all values are strings unless noted; dates MM/DD/YYYY; money like "$1,000,000"):
- customer_id: the agency's customer ID for the applicant
- date: date the form is completed. If not given, use today: ${today}
- agency_name: producer/agency name
- policy_number, effective_date (proposed or current policy), carrier_name (insurer's full legal name), naic_code
- named_insured: applicant's full legal name exactly as it should appear on the policy
- commercial_general_liability (boolean), claims_made (boolean), occurrence (boolean), owners_contractors_protective (boolean), other_coverage (text, only for another GL coverage)
- Deductibles: pd_deductible (property damage), bi_deductible (bodily injury), other_deductible_type, other_deductible_amount, deductible_basis ("per claim" | "per occurrence"). A deductible request that doesn't say BI or PD goes in pd_deductible.
- Limits: general_aggregate, aggregate_applies_per ("policy" | "project" | "location" | "other"), aggregate_applies_other, products_completed_ops (aggregate), personal_adv_injury, each_occurrence, damage_to_rented_premises, medical_expense, employee_benefits, other_coverage_limit_description, other_coverage_limit. In "$1M / $2M occurrence and aggregate" the first is each_occurrence and the second is general_aggregate.
- Premiums (only if given): premises_operations_premium, products_premium, other_premium, total_premium
- remarks: short summary of operations, premises (address, square footage, owned or leased), prior carrier and loss history, and anything else an underwriter needs (at most about 600 characters)
- hazards: array (max 9) of one row per classification { "location": location number like "1", "hazard": row number like "1", "classification": description of the operation, "class_code": GL class code only if given, "premium_basis": the rating basis code only if it is clear ("S" gross sales, "P" payroll, "A" area per 1,000 sq ft, "C" total cost, "U" units, "M" admissions, "T" other), "exposure": the amount for that basis (for example annual sales "$1,200,000"), "territory", "rate_premises", "rate_products", "premium_premises", "premium_products" }
- Claims made: proposed_retro_date, first_claims_made_retro_date
- Employee benefits liability: ebl_deductible, ebl_total_employees, ebl_covered_employees, ebl_retro_date
- Contractors: subcontractor_cost, subcontracted_percent, full_time_employees, part_time_employees, contractors_remarks
- products: array (max 3) of { "name", "annual_sales", "units_per_year", "months_in_market", "expected_life_months", "intended_use", "principal_components" } for products manufactured or sold
- Additional interest: additional_interest_type ("additional insured" | "employee as lessor" | "lienholder" | "loss payee" | "mortgagee" | other text), additional_interest_name, additional_interest_address1, additional_interest_address2, additional_interest_city, additional_interest_state, additional_interest_zip, additional_interest_loan_number, additional_interest_certificate_required (boolean), additional_interest_item_description
- answers: object of the form's Yes/No questions that the user's information actually answers, as { "<key>": { "answer": "Y" | "N", "explanation": text, needed for a "Y" } }. Keys: excluded_or_uninsured, tail_coverage_purchased, draws_plans_for_others, blasting_explosives, excavation_underground, subs_lower_limits, subs_without_certificate, leases_equipment_to_others, installs_services_products, foreign_products, research_new_products, guarantees_hold_harmless, aircraft_space_products, products_recalled, others_products_own_label, products_under_others_label, vendors_coverage, sells_to_other_named_insured, medical_facilities, radioactive_exposure, hazardous_materials, operations_sold_acquired, equipment_loaned_rented, watercraft_docks, parking_facilities, parking_fee, recreation_facilities, swimming_pool, sporting_social_events, structural_alterations, demolition, joint_ventures, leased_employees, labor_interchange, day_care, crimes_on_premises, written_safety_policy, promotional_safety_claims
- additional_remarks: only if the remarks don't fit
- summary: one or two plain-English sentences saying what you filled in
- missing: array of important ACORD 126 items not found in the user's information (for example class codes or the exposure amounts)

If the user's information is not about general liability insurance at all, reply {"summary": "<short reason>", "missing": []}.`;
}

interface ChatImage { media_type: string; data: string }
interface ChatMessage { role: 'user' | 'assistant'; text: string; images?: ChatImage[] }

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });

function toAnthropicMessages(input: unknown): Anthropic.Beta.BetaMessageParam[] | string {
  if (!Array.isArray(input) || input.length === 0) return 'No messages.';
  const msgs = input.slice(-MAX_MESSAGES) as ChatMessage[];
  let imageCount = 0;
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of msgs) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return 'Bad message.';
    const text = typeof m.text === 'string' ? m.text.slice(0, MAX_TEXT) : '';
    const images = m.role === 'user' && Array.isArray(m.images) ? m.images : [];
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    for (const img of images) {
      if (!img || !IMAGE_TYPES.has(img.media_type) || typeof img.data !== 'string') return 'Unsupported image type.';
      if (++imageCount > MAX_IMAGES) return `Please send at most ${MAX_IMAGES} images at a time.`;
      content.push({ type: 'image', source: { type: 'base64', media_type: img.media_type as 'image/png', data: img.data } });
    }
    if (text.trim()) content.push({ type: 'text', text });
    if (content.length === 0) continue;
    out.push({ role: m.role, content });
  }
  // The conversation must start with the user.
  while (out.length && out[0].role !== 'user') out.shift();
  if (!out.length || out[out.length - 1].role !== 'user') return 'The last message must be from the user.';
  return out;
}

/** Lets the chat window know whether it can answer here, before the user types anything. */
type Engine = 'claude-code' | 'claude' | 'gemini' | null;
function pickEngine(): Engine {
  if (process.env.CHAT_ENGINE === 'claude-code' && !process.env.VERCEL) return 'claude-code';
  if (process.env.ANTHROPIC_API_KEY) return 'claude';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  return null;
}

export function GET(): Response {
  const engine = pickEngine();
  const ready = !!process.env.VITE_SUPABASE_URL && engine !== null;
  return new Response(JSON.stringify({ ready, engine }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
  // CHAT_ENGINE=claude-code (local .env only): answer through Claude Code on this PC with the owner's Claude account.
  const engine = pickEngine();
  const useClaudeCode = engine === 'claude-code';
  if (!supabaseUrl || !supabaseKey || engine === null) {
    return json(503, 'The ACORD Assistant is not set up yet. Add GEMINI_API_KEY (or ANTHROPIC_API_KEY) to the Vercel environment variables, or set CHAT_ENGINE=claude-code in .env to use Claude Code on your PC.');
  }

  // Only signed-in users of the app.
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, 'Please sign in first.');
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return json(401, 'Your session has expired. Please refresh the page.');

  // Who may use the assistant: CHAT_ACCESS = "admin" (default), "staff" (admin + trainers) or "everyone".
  // A personal Claude plan (Claude Code engine) is for the owner only, so that mode is always admin-only.
  const access = useClaudeCode ? 'admin' : (process.env.CHAT_ACCESS ?? 'admin').toLowerCase();
  if (access !== 'everyone') {
    const { data: me } = await supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
    const allowed = access === 'staff' ? ['admin', 'trainer'] : ['admin'];
    if (!me || !allowed.includes(me.role)) return json(403, 'The ACORD Assistant is not available for your account yet.');
  }

  let body: { messages?: unknown; task?: unknown };
  try { body = await request.json(); } catch { return json(400, 'Bad request.'); }
  const messages = toAnthropicMessages(body.messages);
  if (typeof messages === 'string') return json(400, messages);
  // task "acord27" / "acord25" / "acord126" = fill a training sample of that form from the user's information (JSON reply);
  // default = tutor chat.
  const fillForm = body.task === 'acord27' || body.task === 'acord25' || body.task === 'acord126';
  const systemText = body.task === 'acord27' ? acord27Prompt() : body.task === 'acord25' ? acord25Prompt()
    : body.task === 'acord126' ? acord126Prompt() : SYSTEM_PROMPT;

  const encoder = new TextEncoder();

  if (useClaudeCode) {
    const local = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (s: string) => controller.enqueue(encoder.encode(s));
        try {
          const { streamViaClaudeCode } = await import('./_claude-code.js');
          await streamViaClaudeCode(systemText, messages, send);
        } catch (err) {
          console.error('ACORD Assistant (Claude Code) error', err);
          send(`\n\n${(err as Error).message}`);
        } finally {
          controller.close();
        }
      },
    });
    return new Response(local, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }

  if (engine === 'gemini') {
    const geminiKey = process.env.GEMINI_API_KEY as string;
    const viaGemini = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (s: string) => controller.enqueue(encoder.encode(s));
        try {
          const { streamViaGemini } = await import('./_gemini.js');
          await streamViaGemini(geminiKey, systemText, messages, send, fillForm);
        } catch (err) {
          console.error('ACORD Assistant (Gemini) error', err);
          send('\n\nSomething went wrong. Please try again.');
        } finally {
          controller.close();
        }
      },
    });
    return new Response(viaGemini, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
    });
  }

  const client = new Anthropic({ apiKey });
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (s: string) => controller.enqueue(encoder.encode(s));
      try {
        const response = client.beta.messages.stream({
          model: MODEL,
          max_tokens: 16000,
          output_config: { effort: 'medium' },
          // If a safety classifier declines on this model, the API retries on a suitable fallback model.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          // The long tutor prompt (instructions + video transcripts) is cached between requests.
          system: fillForm
            ? [{ type: 'text', text: systemText }]
            : [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral', ttl: '1h' } }],
          messages,
          metadata: { user_id: auth.user.id },
        });
        for await (const event of response) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') send(event.delta.text);
        }
        const final = await response.finalMessage();
        if (final.stop_reason === 'refusal') send("\n\nSorry, I can't help with that one. Try rephrasing, or ask your trainer.");
        else if (final.stop_reason === 'max_tokens') send('\n\n(My answer was cut off. Ask me to continue.)');
      } catch (err) {
        console.error('ACORD Assistant error', err);
        const busy = err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError;
        send(busy ? '\n\nThe assistant is busy right now. Please try again in a minute.' : '\n\nSomething went wrong. Please try again.');
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}
