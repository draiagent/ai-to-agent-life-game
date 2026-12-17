import { timingSafeEqual } from 'node:crypto';

const origin = 'https://qrhwhucyfnwicghswrzx.supabase.co';
const probe = '/rest/v1/life_skills?select=chapter,slug&chapter=eq.0&limit=1';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  if (req.method !== 'GET') return res.status(405).end();
  const unavailable = () => res.status(503).json({ status: 'UNAVAILABLE' });
  const env = process.env;
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return unavailable();
  const expected = Buffer.from('Bearer ' + secret);
  const actual = Buffer.from(typeof req.headers?.authorization === 'string' ? req.headers.authorization : '');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return res.status(401).end();
  }
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  // Intended: a dedicated read-only identity. MVP temporarily shares the service-role key; replace after the observation period (see README).
  const token = env.SUPABASE_HEALTH_TOKEN?.trim();
  if (env.SUPABASE_URL?.trim().replace(/\/$/, '') !== origin ||
      !/^sb_publishable_[\w-]+$/.test(key || '') || !token) return unavailable();
  try {
    const reply = await fetch(origin + probe, {
      method: 'GET', cache: 'no-store', redirect: 'error',
      headers: { apikey: key, Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(5000)
    });
    if (!reply.ok) return unavailable();
    const rows = await reply.json();
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.chapter !== 0 ||
        rows[0]?.slug !== 'life-game-agent') return unavailable();
    return res.status(200).json({ status: 'READY' });
  } catch {
    return unavailable();
  }
}
