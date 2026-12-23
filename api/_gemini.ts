// Google Gemini engine for the ACORD Assistant (Vercel env var GEMINI_API_KEY, from aistudio.google.com).
// Used when there is no ANTHROPIC_API_KEY, so every admin can use the assistant from any computer.
// The key stays on the server; the browser never sees it.
import type Anthropic from '@anthropic-ai/sdk';

/** "gemini-flash-latest" always points at Google's current Flash model; GEMINI_MODEL overrides it. */
const DEFAULT_MODEL = 'gemini-flash-latest';

type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };
interface GeminiContent { role: 'user' | 'model'; parts: GeminiPart[] }

/** The chat history (already checked and trimmed by chat.ts) in Gemini's format. */
function toGeminiContents(messages: Anthropic.Beta.BetaMessageParam[]): GeminiContent[] {
  return messages.map((m) => {
    const blocks = typeof m.content === 'string' ? [{ type: 'text' as const, text: m.content }] : m.content ?? [];
    const parts: GeminiPart[] = [];
    for (const b of blocks) {
      if (b.type === 'text') parts.push({ text: b.text });
      else if (b.type === 'image' && b.source.type === 'base64') parts.push({ inline_data: { mime_type: b.source.media_type, data: b.source.data } });
    }
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
}

/** Plain-English messages for Gemini errors (the details go to the Vercel log). */
function friendly(status: number, detail: string): string {
  if (status === 429) return 'The assistant has reached its usage limit for now. Please try again in a minute (or tomorrow if the daily free limit is used up).';
  if (status === 400 && /api key/i.test(detail)) return 'The Gemini API key is not valid. Check GEMINI_API_KEY in Vercel.';
  if (status === 403) return 'The Gemini API key is not allowed to use this model. Check GEMINI_API_KEY in Vercel.';
  if (status === 404) return 'The Gemini model was not found. Check GEMINI_MODEL in Vercel (or remove it to use the default).';
  if (status >= 500) return 'The assistant is busy right now. Please try again in a minute.';
  return 'Something went wrong. Please try again.';
}

/**
 * Streams Gemini's answer as plain text through `send`.
 * jsonReply = the form-filling tasks, which must answer with one JSON object.
 */
export async function streamViaGemini(
  apiKey: string,
  systemText: string,
  messages: Anthropic.Beta.BetaMessageParam[],
  send: (text: string) => void,
  jsonReply: boolean,
): Promise<void> {
  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemText }] },
      contents: toGeminiContents(messages),
      generationConfig: jsonReply
        ? { maxOutputTokens: 16000, temperature: 0.1, responseMimeType: 'application/json' }
        : { maxOutputTokens: 16000, temperature: 0.4 },
    }),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '');
    console.error('ACORD Assistant (Gemini) error', res.status, detail.slice(0, 500));
    send(`\n\n${friendly(res.status, detail)}`);
    return;
  }

  // Server-sent events: "data: {json}" lines, each with the next piece of text.
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finish = '';
  let sentAny = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      try {
        const chunk = JSON.parse(line.slice(5)) as {
          candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
          promptFeedback?: { blockReason?: string };
        };
        if (chunk.promptFeedback?.blockReason) finish = 'SAFETY';
        const cand = chunk.candidates?.[0];
        for (const p of cand?.content?.parts ?? []) {
          if (p.text && !p.thought) { send(p.text); sentAny = true; }
        }
        if (cand?.finishReason) finish = cand.finishReason;
      } catch { /* ignore a partial or keep-alive line */ }
    }
  }
  if (finish === 'MAX_TOKENS') send('\n\n(My answer was cut off. Ask me to continue.)');
  else if (!sentAny || ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(finish)) {
    send("\n\nSorry, I can't help with that one. Try rephrasing, or ask your trainer.");
  }
}
