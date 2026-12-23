# LAVA ACORD Training Simulator

Training app for virtual assistants (VAs) who fill out commercial insurance ACORD forms (125, 126, 127, 130, 140, 27, 25).
For each form a trainee watches the training video, passes a 15-question Knowledge Check (80%), then fills out the real
fillable ACORD PDF for a scenario, and the server grades it (pass 80%, max 3 attempts).

Live: https://lava-acord-training.vercel.app (admin sign-in at `/admin`). The owner is not a developer: explain changes
and any manual steps in plain English.

## Stack and commands
- React 18 + Vite + TypeScript + Tailwind (`src/`, alias `@` = `src/`). Supabase (Postgres, Auth, Storage). Vercel hosting.
- `api/chat.ts` is a Vercel serverless function (ACORD Assistant chatbot, Claude API). `npm run dev` also serves it locally via the plugin in `vite.config.ts`.
- `npm run typecheck`, `npm run lint`, `npm run build` must all pass before committing (no test suite exists).
  `build` type-checks `api/` first: a syntax error there once took the chatbot down in production.

## Deploying: pushing to `main` deploys to production
Vercel auto-deploys every push to `main`. Treat a push as going live.

## Secrets
- `.env` holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable). It is gitignored; never commit it.
- `ANTHROPIC_API_KEY` and `CHAT_ACCESS` (`admin` | `staff` | `everyone`, default `admin`) are server-only: never prefix them with `VITE_` (that would ship them to the browser).

## Database changes (Supabase)
- Migrations in `supabase/migrations/` are **not applied automatically**. The owner pastes each file into the Supabase SQL Editor.
  When you add or change one, tell the owner exactly which file(s) to run and in what order.
- Make every migration safe to re-run (`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP ... IF EXISTS`), and add a new timestamped file rather than editing an old one that may already be applied.
- Security model: RLS on every table; roles `student` / `trainer` / `admin` in `profiles` (`is_staff()`, `is_admin()`).
  Answer keys, scenario facts and grading details are staff-only, and grading runs server-side (`submit_assessment`, `lava_private.grade_values`).
  Never move expected answers or grading into the browser. `SECURITY DEFINER` functions must set `search_path`.
- Trainees sign in with email + first and last name, no password (owner requirement). `src/pages/TraineeStart.tsx` calls
  `traineeSignIn` in `AuthContext.tsx`: a normal Supabase email account whose password is derived from email + name
  (`src/lib/traineeLogin.ts`, metadata `login: 'email-name'`). Same email + same name signs in; same email + a different name is
  refused. New accounts then add agency and trainer once (`TraineeFinishSetup.tsx`). Requires Supabase "Confirm email" OFF and
  sign-ups allowed. Staff accounts have real passwords, so this page can't open them, and a non-student `email-name` account is
  blocked. Changing the name in Settings also changes the derived password. Older trainees may still be anonymous sessions
  (`isGuestTrainee`). Trainees must never become admin through these paths.

## Generated files: edit the source, then regenerate
| Generated file | Source | Command |
|---|---|---|
| `supabase/migrations/20261111120000_auto_answer_keys.sql` | `supabase/answer-keys/rules.mjs` | `node supabase/answer-keys/build.mjs` |
| `supabase/migrations/20261112090000_knowledge_checks.sql` | `supabase/knowledge-checks/questions.mjs` | `node supabase/knowledge-checks/build.mjs` |
| `api/_acord-knowledge.ts` | `supabase/knowledge-checks/transcripts/*.txt` and `guides/*.txt` | `node supabase/knowledge-checks/build-chat-knowledge.mjs` |

- Answer-key rules find PDF fields by AcroForm name or tooltip. The expected values must match the scenarios in `src/data/modules.ts`; change both together.
  To check which fields a rule picks for a field dump, run `node supabase/answer-keys/build.mjs --check MOD=fields.tsv`.
- Knowledge Check questions **must come from what the training video actually says** (owner requirement), each with an `at: 'mm:ss'` timestamp from the transcript.
  Use the transcripts, not general insurance knowledge.

## Content notes
- ACORD 27 (Evidence of Property Insurance): video `Acord 27 (1).mp4` (4:52, BCS University, third-party), fillable PDF
  `Evidence Of Property Ins.pdf` (ACORD 27 2006/07 edition, generic field names like `LOC`, `COVERAGE1`, `CASymbols212`;
  the rules note each printed label). `supabase/knowledge-checks/guides/acord-27-sop.txt` is the written 14-step process
  (from `Acord27-.pdf`); files in `guides/` are fed to the chatbot as `<process_guide>`.
- ACORD 25 (Certificate of Liability Insurance / COI): the uploaded trainee video is "Ac0rd-25.mp4" (4:59, Elevated Success,
  English, third-party); the Knowledge Check comes from it (`transcripts/acord-25.txt`). The LAVA internal call "COI recording.mp4"
  (25:02, Taglish) is assistant background only (`guides/acord-25-lava-coi-training-call.txt`; its unused questions are
  `ACORD25_LAVA_CALL` in questions.mjs). Fillable PDF "ACORD 25 Certificate of Liability Insurance.pdf" (ACORD 25 2016/03,
  standard field names). The original download was encrypted (pdf-lib can't fill encrypted PDFs), so the uploaded copy was
  decrypted with pypdf; always upload an unencrypted PDF. `guides/acord-25-coi-sop.txt` is the 13-step HawkSoft COI SOP
  (from "COI Request Processing SOP.pdf", image-only). Scenario: Cascade Electric & Lighting / Westfield Development Group.
- Training samples (ACORD 27, ACORD 25 and ACORD 126 only, by owner request): staff click "Generate a sample ACORD 27" (or type "sample ACORD 27")
  (or ACORD 25 / 126) in the ACORD Assistant. `get_training_sample()` (staff-only, allow-list `'27'`, `'25'`, `'126'`; the 126 was added by
  `20261217090000_acord_126_training_sample.sql`) returns answer-key values, using each
  rule's `sample` text; `src/lib/trainingSamplePdf.ts` fills, flattens and watermarks "TRAINING PURPOSES ONLY" in the
  browser. Nothing is stored; the blob URL is revoked after 20 minutes. Never let trainees reach these values.
  Custom samples: a request with the user's own details or a photo ("create a sample ACORD 27 from this") is sent to
  `/api/chat` with `task: "acord27"` / `"acord25"` / `"acord126"`; `acord27Prompt()` / `acord25Prompt()` / `acord126Prompt()` make the AI
  return the form's boxes as JSON (never inventing missing data), and `src/lib/acord27Layout.ts` / `acord25Layout.ts` / `acord126Layout.ts`
  map them onto the PDF fields (keep each prompt's keys in sync with its layout file). Needs the AI chat (admin's PC).
  ACORD 126: "Acord126 GL.pdf" (2009/08) has generic field names (`F[0].P1[0].Text14[0]`), each mapped from its tooltip in
  `acord126Layout.ts`. Its answer key only covers graded boxes, so the standard 126 sample adds the public practice scenario
  (`acord126ScenarioSample()`). The original download is encrypted: upload the unlocked copy, or the field names can't be read.
- Adding a form touches: `AcordId` in `src/types.ts`, the module-id lists in `AppContext.tsx`, `assessmentService.ts` and
  `trainerData.ts`, `src/data/modules.ts`, a migration inserting into `acord_modules`, the rules, and `build-chat-knowledge.mjs`.
- Use the fillable PDFs `Acord-130-2019.pdf` and `Acord-140.pdf`. Other copies of the 130/140 PDFs are flat (no form fields) and can't be graded.
- Supabase Free plan caps uploads at 50 MB, so videos must be smaller than that.
- The ACORD 130 video is third-party (Elevated Success).

## ACORD Assistant (`api/chat.ts`)
Claude `claude-opus-5-5` with the video transcripts in a cached system prompt. Admin-only by default (enforced on the server and hidden in the UI).
It coaches instead of giving quiz or assessment answers, and it must never receive answer keys or the assessment scenarios.
The owner has no API key (company Claude plan), so the live site's chatbot reaches **Claude Code on the owner's PC**:
`scripts/assistant-bridge.mjs` listens on `127.0.0.1:5174`, only accepts the LAVA site's origin, and reuses `api/chat.ts`
with `CHAT_ENGINE=claude-code` (`api/_claude-code.ts` runs the `claude` CLI with no tools except reading attached photos).
`ChatAssistant.tsx` tries the site's own `/api/chat` first, then the bridge. It is always admin-only and only works on that PC.
Start it with `Start ACORD Assistant.bat`; `scripts/turn-on-autostart.bat` adds it to Windows startup (the owner's choice).
Never give this path tool access (files, shell): web requests must not be able to run commands on the PC.
Gemini (for the other admins, who have no Claude login): with `GEMINI_API_KEY` set in Vercel (key from aistudio.google.com;
optional `GEMINI_MODEL`, default `gemini-flash-latest`) and no `ANTHROPIC_API_KEY`, `/api/chat` answers through `api/_gemini.ts`
for every admin from any computer (access still follows `CHAT_ACCESS`, default admin-only). Engine order: Claude Code (local) →
`ANTHROPIC_API_KEY` → `GEMINI_API_KEY`. A browser that has reached the PC bridge before tries it first (localStorage
`lava-acord-bridge-seen`), so the owner keeps Claude; other browsers never probe 127.0.0.1 while the website's engine works.
A free AI Studio key may let Google use the prompts; for real client documents enable billing on the key.

`DEVELOPMENT_SUMMARY.md` is an older build log: where it disagrees with this file, this file is current.
