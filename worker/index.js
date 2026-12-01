// Particle Detective: small API for sharing status with a course (Cloudflare Worker + D1). Everything else is static.
// Students send a status (answers and attempts, a nickname, no real name) under a course code; the course organiser
// reads the course with its key. Stars are not trusted here: the course page re-checks them from the answers.
// No IP addresses or other request data are stored.
const MAX_BYTES = 200_000, MAX_STUDENTS = 1000;
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS courses (code TEXT PRIMARY KEY, title TEXT NOT NULL, key_hash TEXT NOT NULL, created TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS statuses (code TEXT NOT NULL, nick TEXT NOT NULL, token_hash TEXT NOT NULL, saved TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (code, nick))',
];
let ready = false;
async function init(db) { if (!ready) { await db.batch(SCHEMA.map((s) => db.prepare(s))); ready = true; } }
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const err = (msg, status = 400) => json({ error: msg }, status);
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
function rnd(n, abc) { const v = crypto.getRandomValues(new Uint8Array(n)); return [...v].map((x) => abc[x % abc.length]).join(''); }
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const normCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normNick = (n) => String(n ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
async function body(req) { const t = await req.text(); if (t.length > MAX_BYTES) throw new Error('too large'); return JSON.parse(t); }
async function course(db, code, key) {
  const c = await db.prepare('SELECT * FROM courses WHERE code = ?').bind(code).first();
  if (!c) return null;
  if (key !== undefined && c.key_hash !== (await sha(key))) return false;
  return c;
}

// An email to the app's owner when a course is set up. Only when the Worker has the secrets RESEND_KEY (a Resend API
// key) and NOTIFY_TO (the address of that Resend account); without them nothing is sent. The email holds the course key, so NOTIFY_TO must be the app owner's own address.
async function notify(env, code, key, title) {
  if (!env.RESEND_KEY || !env.NOTIFY_TO) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: 'Particle Detective <onboarding@resend.dev>', to: [env.NOTIFY_TO],
        subject: `New Particle Detective course: ${title}`,
        // No web addresses in the text: FAU's mail server rejected the version with links to workers.dev.
        text: `A course was set up in Particle Detective.\n\nTitle: ${title}\nCourse code: ${code}\nCourse key: ${key}\n` +
          `Time: ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC\n\n` +
          `To see the students' progress again, open the course page of Particle Detective and type the code and key under "Or open a course". ` +
          `Keep the key private. Students only need the code: they type it under Share.\n`,
      }),
    });
  } catch { /* an email that fails must not stop the course */ }
}

async function api(req, env, path, ctx) {
  const db = env.DB; await init(db);
  // create a course: { title } -> { code, key }
  if (path === '/api/course' && req.method === 'POST') {
    const b = await body(req), title = String(b.title ?? '').trim().slice(0, 80);
    if (!title) return err('A course needs a title.');
    for (let i = 0; i < 5; i++) {
      const code = rnd(6, CODE_ABC), key = rnd(24, 'abcdefghijkmnopqrstuvwxyz23456789');
      try { await db.prepare('INSERT INTO courses (code, title, key_hash, created) VALUES (?, ?, ?, ?)').bind(code, title, await sha(key), new Date().toISOString()).run(); ctx?.waitUntil(notify(env, code, key, title)); return json({ code, key, title }); }
      catch { /* code taken: try another */ }
    }
    return err('Could not create a course. Try again.', 500);
  }
  // a student sends a status: { code, nick, token, data }
  if (path === '/api/status' && req.method === 'POST') {
    const b = await body(req), code = normCode(b.code), nick = normNick(b.nick), token = String(b.token ?? '');
    if (!nick) return err('Type the first four characters of your FAU IdM ID, or a nickname.');
    if (token.length < 16) return err('Bad request.');
    if (!b.data || b.data.app !== 'fau-particle-detective' || typeof b.data.recs !== 'object') return err('This is not a Particle Detective status.');
    const c = await course(db, code); if (!c) return err(`There is no course with the code ${code || '(empty)'}. Check the code.`, 404);
    const th = await sha(token), old = await db.prepare('SELECT token_hash FROM statuses WHERE code = ? AND nick = ?').bind(code, nick).first();
    if (old && old.token_hash !== th) return err(`The code ${nick} has already been used to send from another browser. If that was you, open your progress file there (or here with Open file) and send again from it. If not, tell the course organiser.`, 409);
    if (!old) { const n = await db.prepare('SELECT COUNT(*) AS n FROM statuses WHERE code = ?').bind(code).first(); if (n.n >= MAX_STUDENTS) return err('This course is full.', 403); }
    const data = { ...b.data, name: nick }, saved = new Date().toISOString();
    await db.prepare('INSERT INTO statuses (code, nick, token_hash, saved, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT (code, nick) DO UPDATE SET saved = excluded.saved, data = excluded.data')
      .bind(code, nick, th, saved, JSON.stringify(data)).run();
    return json({ ok: true, course: c.title, saved });
  }
  // the organiser reads or tidies a course (key in the Authorization header)
  const m = /^\/api\/course\/([A-Za-z0-9]+)(?:\/(.+))?$/.exec(path);
  if (m) {
    const code = normCode(m[1]), key = (req.headers.get('authorization') ?? '').replace(/^Key\s+/i, '');
    const c = await course(db, code, key);
    if (c === null) return err('There is no course with this code.', 404);
    if (c === false) return err('Wrong key for this course.', 403);
    if (req.method === 'GET' && !m[2]) {
      const r = await db.prepare('SELECT nick, saved, data FROM statuses WHERE code = ? ORDER BY nick').bind(code).all();
      return json({ code, title: c.title, created: c.created, students: r.results.map((x) => ({ nick: x.nick, saved: x.saved, data: JSON.parse(x.data) })) });
    }
    if (req.method === 'DELETE' && m[2]) { await db.prepare('DELETE FROM statuses WHERE code = ? AND nick = ?').bind(code, decodeURIComponent(m[2])).run(); return json({ ok: true }); }
    if (req.method === 'DELETE' && !m[2]) { await db.batch([db.prepare('DELETE FROM statuses WHERE code = ?').bind(code), db.prepare('DELETE FROM courses WHERE code = ?').bind(code)]); return json({ ok: true }); }
  }
  return err('Not found.', 404);
}

export default {
  async fetch(req, env, ctx) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/api/')) {
      try { return await api(req, env, path, ctx); } catch (e) { return err(e.message === 'too large' ? 'The status is too large.' : 'Bad request.', 400); }
    }
    return env.ASSETS.fetch(req);
  },
};
