// Daily visits and guide totals for the operator. The key is the encrypted
// variable OPERATOR_KEY in Cloudflare; it is never in this repository.
const HOLD = { 'Cache-Control': 'no-store' };
const reply = (body, status = 200) => Response.json(body, { status, headers: HOLD });
const digest = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// Hashes have one length, and every byte is compared, so timing tells nothing.
async function same(given, wanted) {
  const [a, b] = await Promise.all([digest(given), digest(wanted)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
export async function onRequestGet({ request, env }) {
  // A short key could be guessed, so it counts as no key at all.
  if (!env.VIEWS || !env.OPERATOR_KEY || env.OPERATOR_KEY.length < 16) return reply({ error: 'off' }, 503);
  const given = /^Bearer (.{1,200})$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  if (!await same(given, encodeURIComponent(env.OPERATOR_KEY))) return reply({ error: 'key' }, 401);
  try {
    const { results } = await env.VIEWS.prepare("SELECT name, n FROM counts WHERE name = 'total' OR name >= 'day:' AND name < 'day;' OR name >= 'guide:' AND name < 'guide;'").all();
    const pick = prefix => Object.fromEntries(results.filter(row => row.name.startsWith(prefix)).map(row => [row.name.slice(prefix.length), row.n]));
    return reply({ total: results.find(row => row.name === 'total')?.n ?? 0, days: pick('day:'), guides: pick('guide:') });
  } catch (error) {
    return /no such table/i.test(String(error?.message ?? error)) ? reply({ total: 0, days: {}, guides: {} }) : reply({ error: 'unavailable' }, 503);
  }
}
