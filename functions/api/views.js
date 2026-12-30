// Public visit and guide view counts, on Cloudflare Pages with a D1 database
// bound as VIEWS. Only totals are kept: no names, addresses or cookies.
// Without the binding, or past the free daily limits, this answers 503 and the pages hide the numbers.
const TABLE = 'CREATE TABLE IF NOT EXISTS counts (name TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID';
const ADD = 'INSERT INTO counts (name, n) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET n = n + 1';
const HOLD = { 'Cache-Control': 'no-store' };
const reply = (body, status = 200) => Response.json(body, { status, headers: HOLD });
export const koreaDay = (now = Date.now()) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);

// The table is made on first use, so nobody has to run SQL by hand.
async function withTable(db, work) {
  try { return await work(); }
  catch (error) {
    if (!/no such table/i.test(String(error?.message ?? error))) throw error;
    await db.prepare(TABLE).run();
    return work();
  }
}

let known = null;
async function isGuide(id, { request, env }) {
  if (!known) {
    const file = await env.ASSETS.fetch(new URL('/data/guides.json', request.url));
    if (!file.ok) return false;
    known = new Set((await file.json()).guides.map(guide => guide.id));
  }
  return known.has(id);
}

export async function onRequestGet({ env }) {
  if (!env.VIEWS) return reply({ error: 'off' }, 503);
  try {
    const day = koreaDay();
    const { results } = await withTable(env.VIEWS, () => env.VIEWS.prepare(
      "SELECT name, n FROM counts WHERE name IN ('total', ?) OR name >= 'guide:' AND name < 'guide;'").bind('day:' + day).all());
    const counts = new Map(results.map(row => [row.name, row.n]));
    const guides = {};
    for (const [name, n] of counts) if (name.startsWith('guide:')) guides[name.slice(6)] = n;
    return reply({ day, today: counts.get('day:' + day) ?? 0, total: counts.get('total') ?? 0, guides });
  } catch { return reply({ error: 'unavailable' }, 503); }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.VIEWS) return reply({ error: 'off' }, 503);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply({ error: 'origin' }, 403);
  let body;
  try {
    const text = await request.text();
    if (text.length > 200) throw Error('long');
    body = JSON.parse(text);
  } catch { return reply({ error: 'body' }, 400); }
  try {
    let names;
    if (body?.visit === true) names = ['total', 'day:' + koreaDay()];
    else if (typeof body?.guide === 'string' && await isGuide(body.guide, context)) names = ['guide:' + body.guide];
    else return reply({ error: 'body' }, 400);
    await withTable(env.VIEWS, () => env.VIEWS.batch(names.map(name => env.VIEWS.prepare(ADD).bind(name))));
    return reply({ ok: true });
  } catch { return reply({ error: 'unavailable' }, 503); }
}
