// Pages Function: GET/POST /api/arcade/scores   (D1 binding: DB)
// One table, one board per `mode`. Packet Runner keeps its historical mode id "endless".
const BAD = ['FUCK','SHIT','CUNT','NIGG','FAG','BITCH','DICK','COCK','PUSSY','SLUT','WHORE','RAPE','NAZI','KKK','HITLER'];

// max = highest score the server accepts for that board (all boards rank high-to-low)
const BOARDS = {
  'endless':               { kind: 'packet-runner' },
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

async function ipHash(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const day = new Date().toISOString().slice(0, 10);        // rotates daily; raw IP never stored
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + day));
  return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ request, env }) {
  const mode = new URL(request.url).searchParams.get('mode') || 'endless';
  if (!BOARDS[mode]) return json({ error: 'Unknown board.' }, 400);
  const { results } = await env.DB.prepare(
    'SELECT alias AS a, score AS s, level AS l, best_combo AS c, created_at AS d FROM arcade_scores WHERE mode = ? ORDER BY score DESC, created_at ASC LIMIT 10'
  ).bind(mode).all();
  return json({ scores: results });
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
  let ok;
  if (board.kind === 'packet-runner') {
    ok = isInt(n, 0, 5000) && isInt(s, 0, 1e9) && isInt(l, 1, 1000) && isInt(c, 0, n) && isInt(t, 0, 864e5)
      && l === 1 + Math.floor(n / 8)          // level is derived from correct answers
      && s <= maxScore(n)                      // no score beyond a perfect run
      && t >= n * 250;                         // no faster than 250 ms per correct answer
  } else {
    ok = isInt(s, 1, board.max);
    l = 0; c = 0; n = 0; t = 0;
  }
  if (!ok) return json({ error: 'Score rejected.' }, 400);

  const ip = await ipHash(request), now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS k FROM arcade_scores WHERE ip_hash = ? AND created_at > ?')
    .bind(ip, now - 60_000).first('k');
  if (recent >= 5) return json({ error: 'Slow down, try again in a minute.' }, 429);

  await env.DB.prepare(
    'INSERT INTO arcade_scores (mode, alias, score, level, best_combo, correct, duration_ms, ip_hash, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  ).bind(mode, a, s, l, c, n, t, ip, now).run();
  return json({ ok: true }, 201);
}
