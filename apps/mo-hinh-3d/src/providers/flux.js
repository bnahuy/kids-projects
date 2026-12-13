// Provider FLUX (Workers AI, flux-2-klein-4b).
import { MODEL } from '../prompts.js';
import { b64ToBytes, sniff } from './common.js';

export function isQuotaError(e) {
  const m = String(e?.message ?? e ?? '');
  return /\b4006\b/.test(m) || /daily free allocation|used up your daily/i.test(m);
}

export function seedOf(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483647;
}

export async function runFlux(env, prompt, width, height, seed) {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', String(width));
  form.append('height', String(height));
  form.append('seed', String(seed));
  const r = new Response(form);
  const res = await env.AI.run(MODEL, { multipart: { body: r.body, contentType: r.headers.get('content-type') } });
  const b64 = typeof res === 'string' ? res : res?.image;
  if (!b64 || typeof b64 !== 'string') throw new Error('no image in AI response');
  const bytes = b64ToBytes(b64);
  const ct = sniff(bytes);
  if (!ct) throw new Error('unknown image format');
  return { bytes, ct };
}
