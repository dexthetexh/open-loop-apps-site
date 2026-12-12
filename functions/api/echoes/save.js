// Pages Function: /api/echoes/save   (D1 binding: DB, table echoes_saves)
// Guest cloud save for Echoes of Eternity. A save is found by its 12-character sync code.
//   POST {save, progress, device}                     -> {code, rev}
//   GET  ?code=XXXXXXXXXXXX                           -> {rev, progress, device, updated_at, data}
//   PUT  {code, baseRev, save, progress, device, force} -> {ok, rev, note} or 409 {server}
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';   // no 0/1/I/L/O/U, easy to read aloud
const CODE_LEN = 12;
const MAX_BODY = 96 * 1024;
const MAX_SAVE = 64 * 1024;
const CREATES_PER_HOUR = 10;

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function cleanCode(c) {
  return String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0').replace(/[IL]/g, '1');
}
const validCode = (c) => c.length === CODE_LEN && [...c].every((ch) => ALPHABET.includes(ch));

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

async function ipHash(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const day = new Date().toISOString().slice(0, 10);        // rotates daily; raw IP never stored
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + day));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readBody(request) {
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return { error: json({ error: 'Save is too large.' }, 413) };
  let text;
  try { text = await request.text(); } catch { return { error: json({ error: 'Bad request.' }, 400) }; }
  if (text.length > MAX_BODY) return { error: json({ error: 'Save is too large.' }, 413) };
  try { return { body: JSON.parse(text) }; } catch { return { error: json({ error: 'Bad request.' }, 400) }; }
}

// Checks the parts of a save the server relies on; the game itself validates the rest.
function checkSave(b) {
  const save = b && b.save;
  if (!save || typeof save !== 'object' || Array.isArray(save) || save.v !== 1) return { error: 'That is not an Echoes save.' };
  const data = JSON.stringify(save);
  if (data.length > MAX_SAVE) return { error: 'Save is too large.' };
  const progress = Number.isInteger(b.progress) && b.progress >= 0 && b.progress <= 1e9 ? b.progress : 0;
  const device = String(b.device || '').slice(0, 40).replace(/[^\w-]/g, '') || 'unknown';
  return { data, progress, device };
}

export async function onRequestGet({ request, env }) {
  const code = cleanCode(new URL(request.url).searchParams.get('code'));
  if (!validCode(code)) return json({ error: 'That code is not valid.' }, 400);
  const row = await env.DB.prepare('SELECT rev, progress, device, updated_at, data FROM echoes_saves WHERE code = ?').bind(code).first();
  if (!row) return json({ error: 'No save matches that code.' }, 404);
  return json({ rev: row.rev, progress: row.progress, device: row.device, updated_at: row.updated_at, data: JSON.parse(row.data) });
}

export async function onRequestPost({ request, env }) {
  const { body, error } = await readBody(request);
  if (error) return error;
  const s = checkSave(body);
  if (s.error) return json({ error: s.error }, 400);

  const ip = await ipHash(request), now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS k FROM echoes_saves WHERE created_ip = ? AND created_at > ?')
    .bind(ip, now - 3_600_000).first('k');
  if (recent >= CREATES_PER_HOUR) return json({ error: 'Too many new codes from here. Try again in an hour.' }, 429);

  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newCode();
    const res = await env.DB.prepare(
      'INSERT OR IGNORE INTO echoes_saves (code, rev, device, progress, data, created_ip, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
    ).bind(code, 1, s.device, s.progress, s.data, ip, now, now).run();
    if (res.meta && res.meta.changes === 1) return json({ code, rev: 1 });
  }
  return json({ error: 'Could not make a code. Try again.' }, 500);
}

export async function onRequestPut({ request, env }) {
  const { body, error } = await readBody(request);
  if (error) return error;
  const code = cleanCode(body && body.code);
  if (!validCode(code)) return json({ error: 'That code is not valid.' }, 400);
  const s = checkSave(body);
  if (s.error) return json({ error: s.error }, 400);

  const row = await env.DB.prepare('SELECT rev, progress, device, updated_at, data FROM echoes_saves WHERE code = ?').bind(code).first();
  if (!row) return json({ error: 'No save matches that code.' }, 404);

  const baseRev = Number.isInteger(body.baseRev) ? body.baseRev : -1;
  const force = body.force === true;
  // Safe when the push builds on the latest copy, or comes from the same device without losing progress.
  const inLine = baseRev === row.rev || (row.device === s.device && s.progress >= row.progress);
  if (!force && !inLine) {
    return json({ error: 'Another device saved first.', server: {
      rev: row.rev, progress: row.progress, device: row.device, updated_at: row.updated_at, data: JSON.parse(row.data) } }, 409);
  }
  if (row.data === s.data) return json({ ok: true, rev: row.rev, note: 'unchanged' });

  const now = Date.now(), rev = row.rev + 1;
  const res = await env.DB.prepare(
    'UPDATE echoes_saves SET rev = ?, device = ?, progress = ?, data = ?, backup = ?, backup_at = ?, updated_at = ? WHERE code = ? AND rev = ?'
  ).bind(rev, s.device, s.progress, s.data, row.data, now, now, code, row.rev).run();
  if (!res.meta || res.meta.changes !== 1) return json({ error: 'Another device saved at the same moment. Try again.' }, 409);
  return json({ ok: true, rev, note: force ? 'replaced' : 'saved' });
}
