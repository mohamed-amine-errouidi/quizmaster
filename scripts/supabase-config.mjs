import { writeFileSync } from 'node:fs';

const url = process.env.SUPABASE_URL?.trim() ?? '';
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
if (url || key) {
  if (!url || !key) throw new Error('Set both the Supabase URL and a public API key.');
  const parsed = URL.parse(url);
  if (!parsed || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/' ||
    (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))) {
    throw new Error('Set a valid Supabase project URL.');
  }
  const anon = (() => {
    try {
      const segments = key.split('.');
      return segments.length === 3 && JSON.parse(Buffer.from(segments[1], 'base64url').toString()).role === 'anon';
    } catch {
      return false;
    }
  })();
  if (!/^sb_publishable_[\w-]+$/.test(key) && !anon) throw new Error('Use a Supabase publishable or anon key.');
}
writeFileSync(new URL('../src/assets/runtime-config.json', import.meta.url), JSON.stringify({url, key}));
