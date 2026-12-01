// ------------------------------------------------------------------ course overview page
// Reads status or progress files that students submitted (sent to a course on the server, or emailed as status files) and re-checks every
// star from the stored answers with the same salted hashes as the app. Nothing leaves the browser.
const P = new Map(DATA.parts.map((p) => [p.n, p]));
const $ = (s, el = document) => el.querySelector(s);
const esc = (t) => String(t).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const NP = P.size, LETTERS = ['F', 'A', 'U'];
let students = [], sortKey = 'stars', sortDir = -1, open = null;

async function check(recs) { // stars of every particle from the stored answers
  const stars = {};
  for (const [no, part] of P) {
    const r = recs?.[no], h = part.h; let k = 0;
    if (r && h) {
      if (r.el && (await H(no, 'el', canon('el', r.el))) === h.el) { k = 1;
        if (r.mo && (await H(no, 'mo', moCanon(r.mo, r.shape))) === h.mo) { k = 2;
          if (r.fo && (await H(no, 'fo', canon('fo', r.fo, r.mo))) === h.fo) { k = 3;
            if (r.st && (await H(no, 'st', canon('st', { parts: r.fo, st: r.st }, r.mo))) === h.st) k = 4; } } }
    }
    stars[no] = k;
  }
  return stars;
}
async function addFile(f) {
  let d; try { d = JSON.parse(await f.text()); } catch { return `${f.name}: not a JSON file`; }
  return addData(d, f.name);
}
async function addData(d, file, live = false) {
  if (d.app !== APP.key || typeof d.recs !== 'object') return `${file}: not a Particle Detective file`;
  const stars = await check(d.recs);
  const att = Object.values(d.recs).reduce((a, r) => a + STEPS.reduce((b, s) => b + (r?.att?.[s] ?? 0), 0), 0);
  const tot = Object.values(stars).reduce((a, b) => a + b, 0);
  const per = Object.fromEntries(LETTERS.map((L) => [L, DATA.parts.filter((p) => p.L === L && stars[p.n] === 4).length]));
  const s = { live, file, name: (d.name || '').trim() || '(no name)', saved: d.saved || '', started: d.started || '', version: d.version || '', stars, tot,
    solved: Object.values(stars).filter((k) => k === 4).length, att, acc: att ? tot / att : 0, per, nb: Object.values(d.nb || {}).reduce((a, x) => a + (x.items?.length ?? 0), 0) };
  const i = students.findIndex((x) => x.name.toLowerCase() === s.name.toLowerCase() && s.name !== '(no name)');
  if (i >= 0) { if ((students[i].saved || '') <= s.saved) students[i] = s; return null; } // keep the newest file of each student
  students.push(s); return null;
}
async function addFiles(list) {
  $('#out').innerHTML = '<p class="hint">Checking the answers…</p>';
  const errs = [];
  for (const f of list) { const e = await addFile(f); if (e) errs.push(e); }
  render(errs);
}
const fmt = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '');
const COLS = [['name', 'IdM or nickname'], ['stars', 'Stars'], ['solved', 'Solved'], ['F', 'F'], ['A', 'A'], ['U', 'U'], ['att', 'Checks'], ['acc', 'Stars per check'], ['nb', 'Measurements'], ['saved', 'Saved']];
const val = (s, k) => (k === 'stars' ? s.tot : LETTERS.includes(k) ? s.per[k] : s[k]);
function render(errs = []) {
  $('#csv').disabled = $('#clear').disabled = !students.length;
  if (!students.length) { $('#out').innerHTML = errs.map((e) => `<p class="msg bad">${esc(e)}</p>`).join(''); $('#detail').innerHTML = ''; return; }
  const L3 = Object.fromEntries(LETTERS.map((L) => [L, DATA.parts.filter((p) => p.L === L).length]));
  students.sort((a, b) => { const x = val(a, sortKey), y = val(b, sortKey); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir; });
  const starts = {}; for (const s of students) if (s.started) (starts[s.started] ??= []).push(s.name);
  const n = students.length, mean = (f) => students.reduce((a, s) => a + f(s), 0) / n;
  // particles: how many students solved each
  const solvedBy = Object.fromEntries([...P.keys()].map((no) => [no, students.filter((s) => s.stars[no] === 4).length]));
  let h = errs.map((e) => `<p class="msg bad">${esc(e)}</p>`).join('');
  h += `<div class="kpis"><span><b>${n}</b>students</span><span><b>${mean((s) => s.tot).toFixed(0)}</b>mean stars (of ${NP * 4})</span><span><b>${mean((s) => s.solved).toFixed(1)}</b>mean particles solved (of ${NP})</span><span><b>${students.filter((s) => s.solved === NP).length}</b>solved everything</span></div>`;
  h += `<table class="mine cls"><tr>${COLS.map(([k, t]) => `<th data-k="${k}">${t}${sortKey === k ? (sortDir < 0 ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr>`;
  for (const s of students) {
    const dup = s.started && starts[s.started].length > 1 ? `<br><span class="flag">same start as ${esc(starts[s.started].filter((x) => x !== s.name).join(', '))}: copied file?</span>` : '';
    h += `<tr class="st" data-f="${esc(s.name)}"><td><b>${esc(s.name)}</b>${dup}</td><td><span class="bar0" style="width:${(60 * s.tot) / (NP * 4)}px"></span> ${s.tot}</td><td>${s.solved}</td>${LETTERS.map((L) => `<td>${s.per[L]} / ${L3[L]}</td>`).join('')}<td>${s.att}</td><td>${s.acc.toFixed(2)}</td><td>${s.nb}</td><td>${fmt(s.saved)}</td></tr>`;
  }
  h += '</table><p class="hint">Click a student to see their particles. <b>Checks</b>: answers submitted (each wrong answer costs a check; one star per check is perfect). <b>Measurements</b>: images and spectra in the notebook (only in full progress files, not in status files).</p>';
  h += `<h3>Particles solved by how many students</h3><div class="grid">${[...P.keys()].sort((a, b) => a - b).map((no) => { const k = solvedBy[no], q = k / n; return `<span class="s${q === 0 ? 0 : q < 0.25 ? 1 : q < 0.5 ? 2 : q < 0.75 ? 3 : 4}" title="Particle ${no} (${P.get(no).L}): solved by ${k} of ${n}">${no}<br>${k}</span>`; }).join('')}</div>
    <p class="hint">Particle number (as in the app and in the answer key) and the number of students who solved it. Darker: solved by more students.</p>`;
  $('#out').innerHTML = h;
  document.querySelectorAll('#out th[data-k]').forEach((th) => th.addEventListener('click', () => { const k = th.dataset.k; sortDir = sortKey === k ? -sortDir : k === 'name' ? 1 : -1; sortKey = k; render(); }));
  document.querySelectorAll('#out tr.st').forEach((tr) => tr.addEventListener('click', () => { open = tr.dataset.f; detail(); }));
  detail();
}
function detail() {
  const s = students.find((x) => x.name === open);
  if (!s) { $('#detail').innerHTML = ''; return; }
  $('#detail').innerHTML = `<h3>${esc(s.name)}: ${s.tot} stars, ${s.solved} particles solved</h3><p class="hint">${s.live ? `Sent to the course${live ? ` <button class="link" id="delSt">remove ${esc(s.name)} from the course</button>` : ''}` : `File ${esc(s.file)}`} · started ${fmt(s.started)} · saved ${fmt(s.saved)} · app version ${esc(s.version)}</p>
    <div class="grid">${[...P.keys()].sort((a, b) => a - b).map((no) => `<span class="s${s.stars[no]}" title="Particle ${no} (${P.get(no).L}): ${s.stars[no]} stars">${no}<br>${'★'.repeat(s.stars[no]) || '·'}</span>`).join('')}</div>`;
  $('#delSt')?.addEventListener('click', async () => {
    if (!confirm(`Remove ${s.name} from the course ${live.code}? Their status is deleted from the server.`)) return;
    const r = await fetch(`/api/course/${live.code}/${encodeURIComponent(s.name)}`, { method: 'DELETE', headers: { authorization: 'Key ' + live.key } });
    if (r.ok) { open = null; refresh(); } else alert('Could not remove: ' + ((await r.json().catch(() => ({}))).error ?? r.status));
  });
  $('#detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#pick').onclick = () => $('#files').click();
$('#files').onchange = (e) => { addFiles([...e.target.files]); e.target.value = ''; };
const dz = $('#drop');
dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
dz.addEventListener('dragleave', () => dz.classList.remove('over'));
dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); addFiles([...e.dataTransfer.files].filter((f) => f.name.endsWith('.json'))); });
$('#clear').onclick = () => { students = []; open = null; render(); };

// --- live course: students send their status to the server under a course code; this page reads it with the key
let live = null; // { code, key, title }
const myCourses = () => { try { return JSON.parse(localStorage.getItem('pd-courses') || '[]'); } catch { return []; } };
const keepCourse = (c) => { try { localStorage.setItem('pd-courses', JSON.stringify([c, ...myCourses().filter((x) => x.code !== c.code)])); } catch { /* private mode */ } };
const appLink = (code) => new URL(`./?course=${code}`, location.href).href;
const orgLink = (c) => new URL(`course.html#${c.code}.${c.key}`, location.href).href;
function courseBox() {
  const mine = myCourses();
  $('#live').innerHTML = live
    ? `<div class="msg info"><b>Course ${esc(live.title)}</b>, code <b style="font-size:18px;letter-spacing:2px">${live.code}</b>. Students press <b>Share</b> in Particle Detective and type this code, or open <a href="${appLink(live.code)}" target="_blank">${esc(appLink(live.code))}</a> (the code is then filled in).
        <div class="row"><button class="primary" id="lvRefresh">Refresh</button><span class="hint" id="lvWhen"></span><span class="sp"></span><button id="lvCopy">Copy the student link</button><button id="lvClose">Close course</button><button id="lvDel">Delete course</button></div>
        <p class="hint">Your link to this page (keep it private: it opens the course without the key prompt): <input type="text" readonly value="${esc(orgLink(live))}" style="width:100%" onclick="this.select()"></p></div>`
    : `<div class="row"><b>Live course:</b><input type="text" id="lvTitle" placeholder="Course title, e.g. Nanoparticles WS 2026" size="34"><button class="primary" id="lvNew">Create a course</button></div>
       ${mine.length ? `<div class="row"><span class="hint">Your courses in this browser:</span>${mine.map((c) => `<button data-c="${c.code}">${esc(c.title)} (${c.code})</button>`).join('')}</div>` : ''}
       <div class="row"><span class="hint">Or open a course:</span><input type="text" id="lvCode" placeholder="code" size="8"><input type="text" id="lvKey" placeholder="key" size="26"><button id="lvOpen">Open</button></div><div id="lvMsg"></div>`;
  if (live) {
    $('#lvRefresh').onclick = refresh; $('#lvClose').onclick = () => { live = null; history.replaceState(null, '', location.pathname); students = students.filter((s) => !s.live); courseBox(); render(); };
    $('#lvCopy').onclick = () => navigator.clipboard?.writeText(appLink(live.code));
    $('#lvDel').onclick = async () => {
      if (!confirm(`Delete the course ${live.title} (${live.code}) and every status sent to it? This cannot be undone.`)) return;
      const r = await fetch(`/api/course/${live.code}`, { method: 'DELETE', headers: { authorization: 'Key ' + live.key } });
      if (!r.ok) { alert('Could not delete the course.'); return; }
      try { localStorage.setItem('pd-courses', JSON.stringify(myCourses().filter((x) => x.code !== live.code))); } catch { /* private mode */ }
      live = null; history.replaceState(null, '', location.pathname); students = students.filter((s) => !s.live); courseBox(); render();
    };
  } else {
    const say = (t) => { $('#lvMsg').innerHTML = `<p class="msg bad">${esc(t)}</p>`; };
    $('#lvNew').onclick = async () => {
      const title = $('#lvTitle').value.trim(); if (!title) { $('#lvTitle').focus(); return; }
      const r = await fetch('/api/course', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }) }).catch(() => null);
      const o = await r?.json().catch(() => ({}));
      if (!r?.ok) { say(o?.error ?? 'Could not reach the server.'); return; }
      keepCourse(o); openCourse(o);
    };
    $$('#live [data-c]').forEach((b) => { b.onclick = () => openCourse(myCourses().find((c) => c.code === b.dataset.c)); });
    $('#lvOpen').onclick = () => openCourse({ code: $('#lvCode').value.trim().toUpperCase(), key: $('#lvKey').value.trim() });
  }
}
async function openCourse(c) { live = { ...c }; history.replaceState(null, '', `#${c.code}.${c.key}`); if (!(await refresh())) { live = null; courseBox(); } }
async function refresh() {
  const r = await fetch(`/api/course/${live.code}`, { headers: { authorization: 'Key ' + live.key } }).catch(() => null);
  const o = await r?.json().catch(() => ({}));
  if (!r?.ok) { courseBox(); $('#lvMsg') && ($('#lvMsg').innerHTML = `<p class="msg bad">${esc(o?.error ?? 'Could not reach the server.')}</p>`); return false; }
  live.title = o.title; keepCourse({ code: live.code, key: live.key, title: o.title });
  students = students.filter((s) => !s.live);
  for (const st of o.students) await addData({ ...st.data, name: st.nick, saved: st.saved }, st.nick, true);
  courseBox(); render(); $('#lvWhen').textContent = `${o.students.length} student${o.students.length === 1 ? '' : 's'} · updated ${new Date().toLocaleTimeString([], { timeStyle: 'short' })}`;
  return true;
}
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
{ const m = /^#([A-Za-z0-9]+)\.([a-z0-9]+)$/.exec(location.hash); if (m) openCourse({ code: m[1].toUpperCase(), key: m[2] }); else courseBox(); }
$('#csv').onclick = () => {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['Student', 'Stars', 'Solved', 'F solved', 'A solved', 'U solved', 'Checks', 'Stars per check', 'Measurements', 'Saved', 'File', ...[...P.keys()].sort((a, b) => a - b).map((n) => `P${n}`)]];
  for (const s of students) rows.push([s.name, s.tot, s.solved, s.per.F, s.per.A, s.per.U, s.att, s.acc.toFixed(3), s.nb, s.saved, s.file, ...[...P.keys()].sort((a, b) => a - b).map((n) => s.stars[n])]);
  const b = new Blob(['﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n')], { type: 'text/csv' }), a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = `particle-detective-course-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
};
if (!window.crypto?.subtle) $('#out').innerHTML = '<p class="msg bad">This page needs a secure (https) connection to check answers.</p>';
