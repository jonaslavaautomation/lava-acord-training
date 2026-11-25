/**
 * Builds a colour "Trainee Progress Report" PDF in the browser (staff only) so trainers can share it.
 * It only contains names, progress and scores: never answer keys, scenarios or submitted field values.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { MAX_ATTEMPTS, PASS_SCORE } from './assessmentService';
import type { VideoRow } from './trainerData';
import type { AcordId, AttemptRow, Profile } from '@/types';

const MODULES: AcordId[] = ['125', '126', '127', '130', '140', '27', '25'];

// Colours (LAVA red brand + status colours)
const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = {
  ink: hex('#0f172a'), body: hex('#334155'), muted: hex('#64748b'), faint: hex('#94a3b8'),
  line: hex('#e2e8f0'), zebra: hex('#f8fafc'), white: rgb(1, 1, 1),
  navy: hex('#0b1020'), navy2: hex('#151b2e'), lava: hex('#e11d48'), lavaDark: hex('#be123c'), lavaSoft: hex('#fff1f3'),
  green: hex('#059669'), greenSoft: hex('#d1fae5'),
  amber: hex('#b45309'), amberSoft: hex('#fef3c7'),
  red: hex('#be123c'), redSoft: hex('#ffe4e6'),
  grey: hex('#94a3b8'), greySoft: hex('#f1f5f9'),
  cyan: hex('#0891b2'), cyanSoft: hex('#cffafe'),
};

type CellState = 'passed' | 'failed' | 'progress' | 'none';
interface CourseCell { state: CellState; best: number | null; used: number; video: boolean }
interface Row {
  name: string; agency: string; trainer: string;
  cells: Record<AcordId, CourseCell>;
  passed: number; avg: number | null; last: string | null; attention: boolean;
}

export interface ProgressReportInput {
  profiles: Profile[];
  attempts: AttemptRow[];
  videos: VideoRow[];
  /** Only include trainees of this trainer (null = everyone). */
  trainer: string | null;
  generatedBy: string;
}

/** Standard PDF fonts only cover Western characters: strip accents and drop anything else. */
function safe(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-').replace(/[^\x20-\x7E·]/g, '').trim();
}

function fit(text: string, font: PDFFont, size: number, max: number): string {
  let t = safe(text);
  if (font.widthOfTextAtSize(t, size) <= max) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > max) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

const fmtDate = (iso: string | null, withTime = false) => !iso ? '-' : new Date(iso).toLocaleString('en-US', withTime
  ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
  : { month: 'short', day: 'numeric', year: 'numeric' });

function buildRows(input: ProgressReportInput): Row[] {
  const students = input.profiles
    .filter((p) => p.role === 'student')
    .filter((p) => !input.trainer || (p.trainer_name ?? '').trim().toLowerCase() === input.trainer.trim().toLowerCase());
  return students.map((s) => {
    const mine = input.attempts.filter((a) => a.user_id === s.id);
    const vids = input.videos.filter((v) => v.user_id === s.id);
    const cells = {} as Record<AcordId, CourseCell>;
    const bests: number[] = [];
    let passed = 0;
    for (const m of MODULES) {
      const sub = mine.filter((a) => a.module_id === m && a.status === 'submitted');
      const best = sub.length ? Math.max(...sub.map((a) => a.score)) : null;
      const video = vids.some((v) => v.module_id === m && v.completed);
      const touched = mine.some((a) => a.module_id === m) || vids.some((v) => v.module_id === m);
      let state: CellState = 'none';
      if (best !== null && best >= PASS_SCORE) { state = 'passed'; passed++; }
      else if (sub.length >= MAX_ATTEMPTS) state = 'failed';
      else if (touched) state = 'progress';
      if (best !== null) bests.push(best);
      cells[m] = { state, best, used: sub.length, video };
    }
    const times = [...mine.map((a) => a.submitted_at ?? a.started_at), ...vids.map((v) => v.last_heartbeat_at)].filter(Boolean) as string[];
    const last = times.sort()[times.length - 1] ?? null;
    const avg = bests.length ? Math.round(bests.reduce((a, b) => a + b, 0) / bests.length) : null;
    const idle = !last || Date.now() - new Date(last).getTime() > 3 * 86400000;
    const anyProgress = MODULES.some((m) => cells[m].state === 'progress');
    return {
      name: s.full_name || s.email || 'Trainee',
      agency: s.agency_name || s.cohort || '',
      trainer: s.trainer_name || '',
      cells, passed, avg, last,
      attention: (avg !== null && avg < 70) || (idle && anyProgress) || MODULES.some((m) => cells[m].state === 'failed'),
    };
  }).sort((a, b) => b.passed - a.passed || (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name));
}

export async function buildProgressReportPdf(input: ProgressReportInput): Promise<Uint8Array> {
  const rows = buildRows(input);
  const ids = new Set(input.profiles.filter((p) => p.role === 'student'
    && (!input.trainer || (p.trainer_name ?? '').trim().toLowerCase() === input.trainer.trim().toLowerCase())).map((p) => p.id));
  const names = new Map(input.profiles.map((p) => [p.id, p.full_name || p.email || 'Trainee']));

  const doc = await PDFDocument.create();
  doc.setTitle('LAVA ACORD Training - Trainee Progress Report');
  doc.setAuthor('LAVA ACORD Training');
  doc.setCreator('LAVA ACORD Training');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo: Awaited<ReturnType<typeof doc.embedPng>> | null = null;
  try {
    const res = await fetch('/favicon.png');
    if (res.ok) logo = await doc.embedPng(await res.arrayBuffer());
  } catch { /* the logo is optional */ }

  const W = 842; const H = 595; const M = 36; // A4 landscape
  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;

  const text = (t: string, x: number, yy: number, size: number, f: PDFFont = font, color: RGB = C.body) =>
    page.drawText(safe(t), { x, y: yy, size, font: f, color });
  const centered = (t: string, cx: number, yy: number, size: number, f: PDFFont, color: RGB) =>
    page.drawText(safe(t), { x: cx - f.widthOfTextAtSize(safe(t), size) / 2, y: yy, size, font: f, color });
  const box = (x: number, yy: number, w: number, h: number, color: RGB, border?: RGB) =>
    page.drawRectangle({ x, y: yy, width: w, height: h, color, ...(border ? { borderColor: border, borderWidth: 0.75 } : {}) });

  const newPage = (first: boolean) => {
    page = doc.addPage([W, H]);
    pages.push(page);
    if (first) {
      box(0, H - 92, W, 92, C.navy);
      box(0, H - 95, W, 3, C.lava);
      let tx = M;
      if (logo) { page.drawImage(logo, { x: M, y: H - 72, width: 44, height: 44 }); tx = M + 56; }
      text('Trainee Progress Report', tx, H - 50, 22, bold, C.white);
      text(`LAVA ACORD Training${input.trainer ? `  ·  Trainer: ${input.trainer}` : '  ·  All trainers'}`, tx, H - 68, 10.5, font, hex('#cbd5e1'));
      const gen = `Generated ${fmtDate(new Date().toISOString(), true)}`;
      page.drawText(safe(gen), { x: W - M - font.widthOfTextAtSize(safe(gen), 9.5), y: H - 50, size: 9.5, font, color: hex('#cbd5e1') });
      const by = `By ${input.generatedBy}`;
      page.drawText(fit(by, font, 9.5, 260), { x: W - M - font.widthOfTextAtSize(fit(by, font, 9.5, 260), 9.5), y: H - 66, size: 9.5, font, color: hex('#94a3b8') });
      y = H - 95 - 22;
    } else {
      box(0, H - 30, W, 30, C.navy);
      box(0, H - 32, W, 2, C.lava);
      text('Trainee Progress Report', M, H - 20, 10, bold, C.white);
      text(input.trainer ? `Trainer: ${input.trainer}` : 'All trainers', M + 140, H - 20, 9, font, hex('#cbd5e1'));
      y = H - 32 - 20;
    }
  };
  const ensure = (h: number, onBreak?: () => void) => {
    if (y - h < M + 18) { newPage(false); onBreak?.(); }
  };
  const heading = (t: string, sub?: string) => {
    ensure(40);
    box(M, y - 14, 3, 16, C.lava);
    text(t, M + 9, y - 11, 13, bold, C.ink);
    if (sub) text(sub, M + 9 + bold.widthOfTextAtSize(safe(t), 13) + 10, y - 11, 9, font, C.muted);
    y -= 26;
  };

  newPage(true);

  // ── Summary tiles ──
  const total = rows.length;
  const certified = rows.filter((r) => r.passed === MODULES.length).length;
  const active = rows.filter((r) => r.last && Date.now() - new Date(r.last).getTime() <= 3 * 86400000).length;
  const coaching = rows.filter((r) => r.attention).length;
  const scored = rows.filter((r) => r.avg !== null);
  const avgAll = scored.length ? Math.round(scored.reduce((a, r) => a + (r.avg ?? 0), 0) / scored.length) : null;
  const passedAll = rows.reduce((a, r) => a + r.passed, 0);
  const tiles: { label: string; value: string; color: RGB; soft: RGB }[] = [
    { label: 'Trainees', value: String(total), color: C.lava, soft: C.lavaSoft },
    { label: 'Active (last 3 days)', value: String(active), color: C.cyan, soft: C.cyanSoft },
    { label: `Certified (all ${MODULES.length} passed)`, value: String(certified), color: C.green, soft: C.greenSoft },
    { label: 'Courses passed (total)', value: String(passedAll), color: C.green, soft: C.greenSoft },
    { label: 'Average best score', value: avgAll === null ? '-' : `${avgAll}%`, color: avgAll === null ? C.grey : avgAll >= PASS_SCORE ? C.green : avgAll >= 60 ? C.amber : C.red, soft: C.greySoft },
    { label: 'Need coaching', value: String(coaching), color: coaching ? C.amber : C.grey, soft: coaching ? C.amberSoft : C.greySoft },
  ];
  const gap = 10; const tw = (W - 2 * M - gap * (tiles.length - 1)) / tiles.length; const th = 58;
  tiles.forEach((t, i) => {
    const x = M + i * (tw + gap);
    box(x, y - th, tw, th, t.soft);
    box(x, y - th, 4, th, t.color);
    text(t.value, x + 14, y - 30, 22, bold, t.color);
    text(fit(t.label, font, 8.5, tw - 20), x + 14, y - 47, 8.5, font, C.body);
  });
  y -= th + 26;

  // ── By course ──
  heading('Progress by course', `How many trainees passed each ACORD form (pass mark ${PASS_SCORE}%)`);
  const cw = (W - 2 * M - gap * (MODULES.length - 1)) / MODULES.length; const ch = 62;
  MODULES.forEach((m, i) => {
    const x = M + i * (cw + gap);
    const passedN = rows.filter((r) => r.cells[m].state === 'passed').length;
    const progN = rows.filter((r) => r.cells[m].state === 'progress').length;
    const failN = rows.filter((r) => r.cells[m].state === 'failed').length;
    const bests = rows.map((r) => r.cells[m].best).filter((b): b is number => b !== null);
    const avg = bests.length ? Math.round(bests.reduce((a, b) => a + b, 0) / bests.length) : null;
    box(x, y - ch, cw, ch, C.white, C.line);
    box(x, y - 18, cw, 18, C.navy2);
    centered(`ACORD ${m}`, x + cw / 2, y - 13, 9.5, bold, C.white);
    centered(`${passedN}/${total || 0}`, x + cw / 2, y - 38, 15, bold, passedN && passedN === total ? C.green : C.ink);
    centered(avg !== null ? `passed · avg ${avg}%` : 'passed', x + cw / 2, y - 48, 7.5, font, C.muted);
    // stacked bar: passed / in progress / not passed
    const bx = x + 8; const bw = cw - 16; const by = y - ch + 5;
    box(bx, by, bw, 4, C.greySoft);
    if (total) {
      let ox = bx;
      for (const [n, col] of [[passedN, C.green], [progN, hex('#f59e0b')], [failN, C.red]] as const) {
        const w = (n / total) * bw; if (w > 0) { box(ox, by, w, 4, col); ox += w; }
      }
    }
  });
  y -= ch + 8;
  // legend
  let lx = M;
  for (const [label, col, soft] of [['Passed (best score)', C.green, C.greenSoft], ['In progress', C.amber, C.amberSoft], [`Not passed after ${MAX_ATTEMPTS} attempts`, C.red, C.redSoft], ['Not started', C.grey, C.greySoft]] as const) {
    box(lx, y - 9, 10, 10, soft, col);
    text(label, lx + 14, y - 7.5, 8, font, C.body);
    lx += 14 + font.widthOfTextAtSize(label, 8) + 18;
  }
  y -= 26;

  // ── Trainee table ──
  heading('Trainee progress', total ? `${total} trainee${total === 1 ? '' : 's'} · sorted by courses passed` : undefined);
  const cols = { name: 168, trainer: 92, course: 56, avg: 50, last: 0 };
  cols.last = W - 2 * M - cols.name - cols.trainer - cols.course * MODULES.length - cols.avg;
  const xName = M; const xTrainer = xName + cols.name; const xCourse = xTrainer + cols.trainer;
  const xAvg = xCourse + cols.course * MODULES.length; const xLast = xAvg + cols.avg;
  const tableHeader = () => {
    box(M, y - 20, W - 2 * M, 20, C.navy2);
    text('Trainee', xName + 8, y - 13.5, 8.5, bold, C.white);
    text('Trainer', xTrainer + 4, y - 13.5, 8.5, bold, C.white);
    MODULES.forEach((m, i) => centered(m, xCourse + i * cols.course + cols.course / 2, y - 13.5, 8.5, bold, C.white));
    centered('Avg', xAvg + cols.avg / 2, y - 13.5, 8.5, bold, C.white);
    text('Last active', xLast + 4, y - 13.5, 8.5, bold, C.white);
    y -= 20;
  };
  if (!rows.length) {
    box(M, y - 40, W - 2 * M, 40, C.zebra, C.line);
    centered('No trainees yet. Trainees appear here after they start the course.', W / 2, y - 24, 10, font, C.muted);
    y -= 52;
  } else {
    ensure(20 + 32);
    tableHeader();
    const rh = 32;
    rows.forEach((r, idx) => {
      ensure(rh, tableHeader);
      if (idx % 2) box(M, y - rh, W - 2 * M, rh, C.zebra);
      if (r.attention) box(M, y - rh, 3, rh, hex('#f59e0b'));
      text(fit(r.name, bold, 9.5, cols.name - 14), xName + 8, y - 13, 9.5, bold, C.ink);
      text(fit(r.agency || '-', font, 7.5, cols.name - 14), xName + 8, y - 24, 7.5, font, C.muted);
      text(fit(r.trainer || '-', font, 8.5, cols.trainer - 8), xTrainer + 4, y - 19, 8.5, font, C.body);
      MODULES.forEach((m, i) => {
        const c = r.cells[m];
        const [soft, col, label, sub] =
          c.state === 'passed' ? [C.greenSoft, C.green, `${c.best}%`, 'Passed']
          : c.state === 'failed' ? [C.redSoft, C.red, `${c.best ?? 0}%`, 'Not passed']
          : c.state === 'progress' ? [C.amberSoft, C.amber, c.best !== null ? `${c.best}%` : c.video ? 'Video done' : 'Started', c.used ? `${c.used}/${MAX_ATTEMPTS} tries` : 'In progress']
          : [C.greySoft, C.grey, '-', ''];
        const cx = xCourse + i * cols.course + 3; const cwid = cols.course - 6;
        box(cx, y - rh + 4, cwid, rh - 8, soft);
        if (sub) {
          centered(label, cx + cwid / 2, y - 15, label.length > 5 ? 7.5 : 9, bold, col);
          centered(sub, cx + cwid / 2, y - 24.5, 6.5, font, col);
        } else centered(label, cx + cwid / 2, y - 19, 9, bold, col);
      });
      const avgCol = r.avg === null ? C.grey : r.avg >= PASS_SCORE ? C.green : r.avg >= 60 ? C.amber : C.red;
      centered(r.avg === null ? '-' : `${r.avg}%`, xAvg + cols.avg / 2, y - 15, 10, bold, avgCol);
      centered(`${r.passed}/${MODULES.length}`, xAvg + cols.avg / 2, y - 25, 6.5, font, C.muted);
      text(fmtDate(r.last), xLast + 4, y - 19, 8.5, font, C.body);
      page.drawLine({ start: { x: M, y: y - rh }, end: { x: W - M, y: y - rh }, thickness: 0.5, color: C.line });
      y -= rh;
    });
    y -= 6;
    if (coaching) {
      box(M, y - 10, 3, 10, hex('#f59e0b'));
      text('Amber edge = may need coaching (average below 70%, a course not passed after 3 attempts, or inactive 3+ days mid-course).', M + 8, y - 8.5, 7.5, font, C.muted);
      y -= 18;
    }
  }

  // ── Recent submissions ──
  const recent = input.attempts
    .filter((a) => ids.has(a.user_id) && a.status === 'submitted' && a.submitted_at)
    .sort((a, b) => (b.submitted_at ?? '').localeCompare(a.submitted_at ?? ''))
    .slice(0, 25);
  y -= 10;
  heading('Recent activity', 'Latest graded ACORD form submissions');
  if (!recent.length) {
    box(M, y - 32, W - 2 * M, 32, C.zebra, C.line);
    centered('No submissions yet.', W / 2, y - 20, 10, font, C.muted);
    y -= 40;
  } else {
    const rc = { date: 130, name: 230, course: 110, attempt: 90, score: 90 };
    const rx = { date: M, name: M + rc.date, course: M + rc.date + rc.name, attempt: M + rc.date + rc.name + rc.course };
    const rScore = rx.attempt + rc.attempt; const rResult = rScore + rc.score;
    const recentHeader = () => {
      box(M, y - 20, W - 2 * M, 20, C.navy2);
      text('Date', rx.date + 8, y - 13.5, 8.5, bold, C.white);
      text('Trainee', rx.name + 4, y - 13.5, 8.5, bold, C.white);
      text('Course', rx.course + 4, y - 13.5, 8.5, bold, C.white);
      text('Attempt', rx.attempt + 4, y - 13.5, 8.5, bold, C.white);
      text('Score', rScore + 4, y - 13.5, 8.5, bold, C.white);
      text('Result', rResult + 4, y - 13.5, 8.5, bold, C.white);
      y -= 20;
    };
    ensure(20 + 22);
    recentHeader();
    const rh = 22;
    recent.forEach((a, idx) => {
      ensure(rh, recentHeader);
      if (idx % 2) box(M, y - rh, W - 2 * M, rh, C.zebra);
      const pass = a.score >= PASS_SCORE;
      text(fmtDate(a.submitted_at, true), rx.date + 8, y - 14.5, 8.5, font, C.body);
      text(fit(names.get(a.user_id) ?? a.student_name ?? 'Trainee', bold, 9, rc.name - 10), rx.name + 4, y - 14.5, 9, bold, C.ink);
      text(`ACORD ${a.module_id}`, rx.course + 4, y - 14.5, 8.5, font, C.body);
      text(`${a.attempt_number} of ${MAX_ATTEMPTS}`, rx.attempt + 4, y - 14.5, 8.5, font, C.body);
      // score bar
      const bw = 50;
      box(rScore + 4, y - 13, bw, 5, C.greySoft);
      box(rScore + 4, y - 13, (Math.max(0, Math.min(100, a.score)) / 100) * bw, 5, pass ? C.green : a.score >= 60 ? hex('#f59e0b') : C.red);
      text(`${a.score}%`, rScore + 8 + bw, y - 14.5, 8.5, bold, pass ? C.green : a.score >= 60 ? C.amber : C.red);
      const label = pass ? 'Passed' : 'Not passed';
      const pw = bold.widthOfTextAtSize(label, 7.5) + 14;
      page.drawRectangle({ x: rResult + 4, y: y - 16, width: pw, height: 12, color: pass ? C.greenSoft : C.redSoft });
      text(label, rResult + 11, y - 13, 7.5, bold, pass ? C.green : C.red);
      page.drawLine({ start: { x: M, y: y - rh }, end: { x: W - M, y: y - rh }, thickness: 0.5, color: C.line });
      y -= rh;
    });
  }

  // ── Footer on every page ──
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 28 }, end: { x: W - M, y: 28 }, thickness: 0.5, color: C.line });
    p.drawText('LAVA ACORD Training  ·  Confidential: for LAVA trainers only', { x: M, y: 16, size: 7.5, font, color: C.faint });
    const pn = `Page ${i + 1} of ${pages.length}`;
    p.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 7.5), y: 16, size: 7.5, font, color: C.faint });
  });

  return doc.save();
}

/** Builds the report and starts the download. */
export async function downloadProgressReport(input: ProgressReportInput): Promise<void> {
  const bytes = await buildProgressReportPdf(input);
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const day = new Date().toISOString().slice(0, 10);
  const who = input.trainer ? `-${safe(input.trainer).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : '';
  const a = document.createElement('a');
  a.href = url;
  a.download = `LAVA-Trainee-Progress-Report${who}-${day}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
