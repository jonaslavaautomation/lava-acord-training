import { PDFButton, PDFDocument, PDFName, PDFString, PDFTextField, StandardFonts, degrees, rgb } from 'pdf-lib';
import { fillPdf } from './pdfFill';
import type { PdfFieldInfo } from '@/types';

const stamp = (ms: number) =>
  new Date(ms).toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Fills the master PDF with the sample values, flattens it (so it can't be edited or passed off as a real form)
 * and stamps "TRAINING PURPOSES ONLY" across every page plus a banner with the creation and expiry time.
 * Pure: no network, no storage. The master bytes are only read.
 */
export async function buildTrainingSamplePdf(
  master: Uint8Array,
  sampleValues: Record<string, string>,
  customFields: PdfFieldInfo[],
  meta: { moduleId: string; createdAt: number; expiresAt: number; source?: string },
  /** Extra text printed on page 1 where the form has no field (e.g. the authorized representative's name). */
  stamps: { text: string; x: number; y: number; size: number }[] = [],
): Promise<{ bytes: Uint8Array; fieldCount: number }> {
  const values = { ...sampleValues };
  const probe = await PDFDocument.load(master.slice(), { updateMetadata: false });
  const probeForm = probe.getForm();
  // Multi-line boxes: pdf-lib treats a text size it can't read as "auto size", which prints short text huge
  // (the ACORD 126 writes its 8 pt size in escaped form, "\057ArialMT 8\05600 Tf"), and auto-sized boxes such as the
  // ACORD 25 Description of Operations print long text too big and cut it off. Read each box's own size from the
  // blank form (filling rewrites it) and use it, at most 9 pt. A box without its own setting uses the form's default.
  const formDA = probeForm.acroForm.dict.lookup(PDFName.of('DA'));
  const defaultDA = formDA instanceof PDFString ? formDA.decodeText() : '';
  const unescape = (da: string) => da.replace(/\\([0-7]{1,3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)));
  const multilineSize = new Map<string, number>(); // negative = pdf-lib can't use it (auto or escaped)
  for (const field of probeForm.getFields()) {
    const name = field.getName();
    if (!(field instanceof PDFTextField)) continue;
    if (values[name]?.includes('\n') && !field.isMultiline()) {
      // Single-line boxes can't show line breaks: join address lines with commas there.
      values[name] = values[name].replace(/\s*\n\s*/g, ', ');
    }
    if (field.isMultiline() && values[name]) {
      const rawDA = field.acroField.getDefaultAppearance() || defaultDA;
      const size = Number(unescape(rawDA).match(/([\d.]+)\s+Tf/)?.[1] ?? 0);
      const unreadable = rawDA.includes('\\') || size === 0;
      multilineSize.set(name, unreadable ? -(size || 9) : size);
    }
  }

  const { bytes: filled } = await fillPdf(master, values, customFields);

  const doc = await PDFDocument.load(filled, { updateMetadata: false });
  const regularForFields = await doc.embedFont(StandardFonts.Helvetica);
  try {
    const form = doc.getForm();
    for (const f of form.getFields()) if (f instanceof PDFButton) form.removeField(f); // e.g. the form's "Clear All" button
    for (const f of form.getFields()) {
      const own = f instanceof PDFTextField ? multilineSize.get(f.getName()) : undefined;
      if (own === undefined || !(f instanceof PDFTextField)) continue;
      // own < 0: the size was unreadable or auto (|own| is the readable size, or 9).
      if (own < 0 || (f.getText() ?? '').length > 80) {
        f.setFontSize(Math.min(Math.abs(own), 9));
        f.defaultUpdateAppearances(regularForFields);
      }
    }
    form.flatten();
  } catch { /* already flat */ }
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const banner = `TRAINING SAMPLE - NOT EVIDENCE OF INSURANCE - ${meta.source ?? 'fictional data'} - created ${stamp(meta.createdAt)}, expires ${stamp(meta.expiresAt)}`;
  const red = rgb(0.86, 0.1, 0.18);

  const first = doc.getPages()[0];
  for (const st of stamps) if (first && st.text) first.drawText(st.text, { x: st.x, y: st.y, size: st.size, font: regular, color: rgb(0, 0, 0) });

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const text = 'TRAINING PURPOSES ONLY';
    const size = Math.min(width, height) / 9;
    const w = bold.widthOfTextAtSize(text, size);
    const angle = Math.atan2(height, width);
    page.drawText(text, {
      x: width / 2 - (w / 2) * Math.cos(angle) + (size / 3) * Math.sin(angle),
      y: height / 2 - (w / 2) * Math.sin(angle) - (size / 3) * Math.cos(angle),
      size, font: bold, color: red, opacity: 0.16, rotate: degrees((angle * 180) / Math.PI),
    });
    let bannerSize = 7.5;
    while (bannerSize > 5 && regular.widthOfTextAtSize(banner, bannerSize) > width - 24) bannerSize -= 0.5;
    for (const y of [height - 11, 4]) page.drawText(banner, { x: 12, y, size: bannerSize, font: regular, color: red, opacity: 0.9 });
  }
  doc.setTitle(`TRAINING SAMPLE - ACORD ${meta.moduleId}`);
  doc.setSubject('Training purposes only. Not evidence of insurance.');
  return { bytes: await doc.save(), fieldCount: Object.keys(values).length };
}
