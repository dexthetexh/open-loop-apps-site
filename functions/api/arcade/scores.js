// Pages Function: GET/POST /api/arcade/scores   (D1 binding: DB)
// One table, one board per `mode`. Packet Runner keeps its historical mode id "endless".
// GET ?mode=<board>&period=all|week|day. Weekly boards reset Monday 00:00 UTC, daily boards at 00:00 UTC.
// Week and day boards show each alias once (its best score in the period); all-time stays top 10 runs.
const BAD = ['FUCK','SHIT','CUNT','NIGG','FAG','BITCH','DICK','COCK','PUSSY','SLUT','WHORE','RAPE','NAZI','KKK','HITLER'];

// max = highest score the server accepts for that board (all boards rank high-to-low)
const BOARDS = {
  'endless':               { kind: 'packet-runner' },
  'packet-runner-daily':   { kind: 'packet-runner-daily', period: 'day' },   // same seeded run for everyone, one post per alias per day
  'flappy-bird':           { max: 10_000 },
  'pixel-diner':           { max: 10_000_000 },
  'echokeys':              { max: 10_000_000 },
  'echokeys-scaletrainer': { max: 10_000_000 },
  'tap-escape-speedrun':   { max: 100_000 },          // sectors cleared
  'reelloop':              { max: 100_000 },          // heaviest catch, hundredths of a pound
};

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// Packet Runner: highest score possible for n correct answers (perfect combo, zero time used)
export function maxScore(n) {
  let s = 0;
  for (let k = 1; k <= n; k++) {
    const L = 1 + Math.floor((k - 1) / 8);
    s += Math.round((100 * L + 100) * (1 + Math.floor(k / 5) * 0.5));
  }
  return s;
}

// Daily Packet Runner: levels step up every 8 packets served (not 8 correct), so everyone sees the same packets.
// Upper bound: every correct answer at the run's final level with a perfect combo and zero time used.
export function maxDailyScore(n, q) {
  const L = 1 + Math.floor((q - 1) / 8);
  let s = 0;
  for (let k = 1; k <= n; k++) s += Math.round((100 * L + 100) * (1 + Math.floor(k / 5) * 0.5));
  return s;
}

const DAY = 86_400_000;
export const dayStart = (t) => t - (t % DAY);
export const weekStart = (t) => { const d = dayStart(t); return d - ((new Date(d).getUTCDay() + 6) % 7) * DAY; };
export const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

async function ipHash(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const day = new Date().toISOString().slice(0, 10);        // rotates daily; raw IP never stored
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + day));
  return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  const mode = q.get('mode') || 'endless';
  if (!BOARDS[mode]) return json({ error: 'Unknown board.' }, 400);
  const period = BOARDS[mode].period || q.get('period') || 'all';
  if (period === 'all') {
    const { results } = await env.DB.prepare(
      'SELECT alias AS a, score AS s, level AS l, best_combo AS c, created_at AS d FROM arcade_scores WHERE mode = ? ORDER BY score DESC, created_at ASC LIMIT 10'
    ).bind(mode).all();
    return json({ scores: results, period });
  }
  if (period !== 'week' && period !== 'day') return json({ error: 'Unknown period.' }, 400);
  const now = Date.now();
  const since = period === 'week' ? weekStart(now) : dayStart(now);
  const resets = since + (period === 'week' ? 7 : 1) * DAY;
  // SQLite returns the other columns from the row that holds MAX(score)
  const { results } = await env.DB.prepare(
    'SELECT alias AS a, MAX(score) AS s, level AS l, best_combo AS c, created_at AS d FROM arcade_scores WHERE mode = ? AND created_at >= ? GROUP BY alias ORDER BY s DESC, d ASC LIMIT 10'
  ).bind(mode, since).all();
  return json({ scores: results, period, since, resets, ...(period === 'day' ? { day: dayKey(now) } : {}) });
}

export async function onRequestPost({ request, env }) {
  if (Number(request.headers.get('content-length') || 0) > 1024) return json({ error: 'Too large.' }, 413);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }

  const mode = b.mode || 'endless';
  const board = BOARDS[mode];
  const a = String(b.a || '').toUpperCase();
  if (!board) return json({ error: 'Unknown board.' }, 400);
  if (!/^[A-Z0-9_-]{1,8}$/.test(a)) return json({ error: 'Alias must be 1-8 letters, digits, _ or -.' }, 400);
  if (BAD.some(w => a.includes(w))) return json({ error: 'Pick a different alias.' }, 400);

  let { s, l = 0, c = 0, n = 0, t = 0 } = b;
  const now = Date.now();
  let ok;
  if (board.kind === 'packet-runner-daily') {
    const q = b.q;   // packets served, including misses and timeouts
    if (b.day !== dayKey(now)) return json({ error: "That daily run has ended. Today's run is a new one." }, 400);
    ok = isInt(n, 0, 5000) && isInt(q, n + 3, 5000) && isInt(s, 0, 1e9) && isInt(c, 0, n) && isInt(t, 0, 864e5)
      && l === 1 + Math.floor((q - 1) / 8)    // level comes from packets served
      && s <= maxDailyScore(n, q)
      && t >= n * 250;                         // a run ends after at least 3 wrong answers, hence q >= n + 3
  } else if (board.kind === 'packet-runner') {
    ok = isInt(n, 0, 5000) && isInt(s, 0, 1e9) && isInt(l, 1, 1000) && isInt(c, 0, n) && isInt(t, 0, 864e5)
      && l === 1 + Math.floor(n / 8)          // level is derived from correct answers
      && s <= maxScore(n)                      // no score beyond a perfect run
      && t >= n * 250;                         // no faster than 250 ms per correct answer
  } else {
    ok = isInt(s, 1, board.max);
    l = 0; c = 0; n = 0; t = 0;
  }
  if (!ok) return json({ error: 'Score rejected.' }, 400);

  const ip = await ipHash(request);
  const recent = await env.DB.prepare('SELECT COUNT(*) AS k FROM arcade_scores WHERE ip_hash = ? AND created_at > ?')
    .bind(ip, now - 60_000).first('k');
  if (recent >= 5) return json({ error: 'Slow down, try again in a minute.' }, 429);
  if (board.period === 'day') {
    const dup = await env.DB.prepare('SELECT COUNT(*) AS k FROM arcade_scores WHERE mode = ? AND alias = ? AND created_at >= ?')
      .bind(mode, a, dayStart(now)).first('k');
    if (dup > 0) return json({ error: `${a} already posted today's run.` }, 409);
  }

  await env.DB.prepare(
    'INSERT INTO arcade_scores (mode, alias, score, level, best_combo, correct, duration_ms, ip_hash, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  ).bind(mode, a, s, l, c, n, t, ip, now).run();
  return json({ ok: true }, 201);
}
