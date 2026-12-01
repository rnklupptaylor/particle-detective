/* Particle Detective: identify the particles of the FAU logo specimen with TEM-view.
   The answers are stored only as salted SHA-256 hashes (one per particle and step). */
'use strict';
const DATA = window.SPECIMEN;
const APP = { name: 'Particle Detective', version: '0.9', key: 'fau-particle-detective' };
const TEMVIEW = 'https://advanced-em.github.io/TEM-view/?script';
const XYZ_MB = { F: 21, A: 15, U: 14 };
const XYZ_VER = '__XYZVER__'; // set by the build from the atom files: a new specimen gets new download addresses, so no browser keeps an old one
const STEPS = ['el', 'mo', 'fo', 'st'];
const STEP_NAMES = { el: 'Elements', mo: 'Morphology', fo: 'Stoichiometry', st: 'Crystal structure' };

// ------------------------------------------------------------------ chemistry tables
const SYM = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const NONMETAL = new Set('H He B C N O F Ne Si P S Cl Ar Ge As Se Br Kr Sb Te I Xe At Rn'.split(' '));
const EN = { H: 2.2, Li: .98, Na: .93, K: .82, Rb: .82, Cs: .79, Mg: 1.31, Ca: 1, Sr: .95, Ba: .89, Ce: 1.12, La: 1.1, Ti: 1.54, Zr: 1.33, Mn: 1.55, Fe: 1.83, Co: 1.88, Ni: 1.91, Cu: 1.9, Zn: 1.65, Cd: 1.69, Ag: 1.93, Au: 2.54, Pt: 2.28, Pd: 2.2, Pb: 1.87, Sn: 1.96, Al: 1.61, Ga: 1.81, In: 1.78, Si: 1.9, Ge: 2.01, B: 2.04, C: 2.55, N: 3.04, P: 2.19, As: 2.18, O: 3.44, S: 2.58, Se: 2.55, Te: 2.1, F: 3.98, Cl: 3.16, Br: 2.96, I: 2.66 };
const enOrder = (els) => [...els].sort((a, b) => (EN[a] ?? 1.5) - (EN[b] ?? 1.5) || SYM.indexOf(a) - SYM.indexOf(b));
function ptPos(z) { // periodic-table grid position (row, column), f block in rows 9 and 10
  if (z === 1) return [1, 1]; if (z === 2) return [1, 18];
  if (z <= 18) { const r = z <= 10 ? 2 : 3, k = z - (r === 2 ? 2 : 10); return [r, k <= 2 ? k : k + 10]; }
  if (z <= 54) { const r = z <= 36 ? 4 : 5; return [r, z - (r === 4 ? 18 : 36)]; }
  const r = z <= 86 ? 6 : 7, b = r === 6 ? 54 : 86, k = z - b;
  if (k <= 2) return [r, k];
  if (k <= 17) return [r + 3, k];           // La..Lu, Ac..Lr: f-block rows, columns 3..17
  return [r, k - 14];                        // Hf.. / Rf..: columns 4..18
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
function fcanon(d) { const ks = Object.keys(d).sort(); const g = ks.reduce((a, k) => gcd(a, d[k]), 0) || 1; return ks.map((k) => `${k}:${d[k] / g}`).join(' '); }
function fhtml(d) { return enOrder(Object.keys(d)).map((k) => `${k}${d[k] > 1 ? `<sub>${d[k]}</sub>` : ''}`).join(''); }
// colours of the bulk materials (for solved particles)
const BULK = { 'Au:1': '#d4a72c', 'Ag:1': '#c9ccd1', 'Pt:1': '#8f949a', 'Fe:1 Pt:1': '#64676c', 'Fe:3 O:4': '#262626', 'Ce:1 O:2': '#eee0a0',
  'Cd:1 Se:1': '#5a1e16', 'S:1 Zn:1': '#f3f3ea', 'Br:3 Cs:1 Pb:1': '#f2a31b', 'O:2 Si:1': '#cfe2ea' };
const OK_GREEN = '#1d9a46';
const isAlloy = (d) => Object.keys(d).length >= 2 && Object.keys(d).every((k) => !NONMETAL.has(k));

const MORPH = [
  { id: 'single', name: 'Single phase', desc: 'One material throughout (alloys count as one material).', roles: ['Particle'], icon: '<circle cx="23" cy="17" r="12" fill="#888"/>' },
  { id: 'coreshell', name: 'Core-shell', desc: 'A core completely covered by a shell of a different material.', roles: ['Core', 'Shell'], icon: '<circle cx="23" cy="17" r="14" fill="#cfd6e0"/><circle cx="23" cy="17" r="8" fill="#888"/>' },
  { id: 'yolkshell', name: 'Yolk-shell', desc: 'A core that sits loose inside a hollow shell.', roles: ['Yolk (core)', 'Shell'], icon: '<circle cx="23" cy="17" r="14" fill="#cfd6e0"/><circle cx="23" cy="17" r="11" fill="#fff"/><circle cx="20" cy="21" r="6" fill="#888"/>' },
  { id: 'multicore', name: 'Multicore', desc: 'Several cores inside one shell.', roles: ['Cores', 'Shell'], icon: '<circle cx="23" cy="17" r="14" fill="#cfd6e0"/><circle cx="18" cy="13" r="4" fill="#888"/><circle cx="28" cy="15" r="4" fill="#888"/><circle cx="22" cy="23" r="4" fill="#888"/>' },
  { id: 'hollow', name: 'Hollow shell (nanocage)', desc: 'A shell with nothing inside.', roles: ['Shell'], icon: '<circle cx="23" cy="17" r="14" fill="#888"/><circle cx="23" cy="17" r="9" fill="#fff"/>' },
  { id: 'janus', name: 'Janus particle', desc: 'One sphere made of two halves of different materials.', roles: ['One half', 'Other half'], unordered: true, icon: '<path d="M23 3a14 14 0 0 0 0 28z" fill="#888"/><path d="M23 3a14 14 0 0 1 0 28z" fill="#cfd6e0"/>' },
  { id: 'dumbbell', name: 'Heterodimer: dumbbell', desc: 'Two lobes of similar size, of different materials, fused together.', roles: ['One lobe', 'Other lobe'], unordered: true, icon: '<circle cx="15" cy="17" r="9" fill="#888"/><circle cx="31" cy="17" r="9" fill="#cfd6e0"/>' },
  { id: 'snowman', name: 'Heterodimer: snowman', desc: 'A small head of one material fused onto a larger body of another.', roles: ['Head (smaller lobe)', 'Body (larger lobe)'], icon: '<circle cx="33" cy="17" r="6" fill="#888"/><circle cx="18" cy="17" r="11" fill="#cfd6e0"/>' },
  { id: 'patchy', name: 'Patchy particle', desc: 'Separate islands of one material on a core of another.', roles: ['Core', 'Patches'], icon: '<circle cx="23" cy="17" r="12" fill="#cfd6e0"/><circle cx="14" cy="9" r="4" fill="#888"/><circle cx="34" cy="14" r="4" fill="#888"/><circle cx="20" cy="29" r="4" fill="#888"/>' },
  { id: 'sac', name: 'Single atoms on a support particle', desc: 'Isolated atoms of one element sitting on a particle of another material.', roles: ['Support particle', 'Single atoms'], atomsRole: 1, icon: '<circle cx="23" cy="17" r="12" fill="#cfd6e0"/><circle cx="13" cy="9" r="2" fill="#333"/><circle cx="33" cy="11" r="2" fill="#333"/><circle cx="35" cy="22" r="2" fill="#333"/>' },
];
const MO = Object.fromEntries(MORPH.map((m) => [m.id, m]));
const SHAPED = { single: 'What shape is the particle?', coreshell: 'What shape is the core?' };
const SHAPES = [
  ['sphere', 'Spherical', 'round, or nearly round, without clear facets'],
  ['faceted', 'Faceted, low aspect ratio', 'a polyhedron with flat facets, for example a cuboctahedron, octahedron or decahedron'],
  ['cube', 'Cube', 'six square facets'],
  ['plate', 'Plate or disc', 'flat: much wider than thick'],
  ['rod', 'Rod or wire', 'elongated: much longer than wide'],
  ['branched', 'Branched', 'arms grown from a centre, for example a tetrapod or star'],
];
const moCanon = (mo, shape) => (SHAPED[mo] ? `${mo}/${shape}` : mo);
const STRUCT = [
  ['perfect', 'Perfect crystal', 'one continuous lattice without defects'],
  ['defective', 'Defective crystal', 'for example twin boundaries, stacking faults or strain'],
  ['amorphous', 'Amorphous', 'no lattice'],
];
const ORDER = [['random', 'Random alloy', 'the two metals share the lattice sites at random'], ['ordered', 'Ordered alloy', 'the two metals sit on their own sites (a superlattice)']];

// ------------------------------------------------------------------ hashing
const hexCache = new Map();
async function H(no, step, c) {
  const k = `${no}|${step}|${c}`; if (hexCache.has(k)) return hexCache.get(k);
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${DATA.salt}|${no}|${step}|${c}`));
  const h = [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
  hexCache.set(k, h); return h;
}
function canon(step, a, mo) {
  if (step === 'el') return [...a].sort().join(',');
  if (step === 'mo') return a;
  const un = MO[mo]?.unordered;
  if (step === 'fo') { const p = a.map(fcanon); return (un ? p.sort() : p).join('|'); }
  if (step === 'st') { const p = a.parts.map((d, i) => `${fcanon(d)}=${a.st[i]}`); return (un ? p.sort() : p).join('|'); }
}

// ------------------------------------------------------------------ state
const P = new Map(DATA.parts.map((p) => [p.n, p]));
let S = fresh();
const pass = new Map(); // no -> {el,mo,fo,st}
let sel = new Set(), draft = null, flash = null, dirty = false;
const accOpen = { nb: false, id: true }; // which tabs of the particle panel are open
let copyMode = null; // { from: particle, to: Set of particles } while copying an identity
function fresh() { return { app: APP.key, version: APP.version, name: '', started: new Date().toISOString(), recs: {}, nb: {} }; }
const rec = (no) => (S.recs[no] ??= { att: { el: 0, mo: 0, fo: 0, st: 0 } });
const passOf = (no) => pass.get(no) ?? { el: false, mo: false, fo: false, st: false };
const nextStep = (no) => { const p = passOf(no); return STEPS.find((s) => !p[s]) ?? 'done'; };
const starsOf = (no) => STEPS.filter((s) => passOf(no)[s]).length;

async function verify(no) { // recompute the stars from the stored answers (a progress file cannot carry stars on its own)
  const r = S.recs[no], h = P.get(no)?.h, p = { el: false, mo: false, fo: false, st: false };
  if (r && h) {
    if (r.el) p.el = (await H(no, 'el', canon('el', r.el))) === h.el;
    if (p.el && r.mo) p.mo = (await H(no, 'mo', moCanon(r.mo, r.shape))) === h.mo;
    if (p.mo && !r.fo && r.el.length === 1 && MO[r.mo]?.roles.length === 1) { // one element in one part: the stoichiometry is obvious, its star is free
      const fo = [{ [r.el[0]]: 1 }];
      if ((await H(no, 'fo', canon('fo', fo, r.mo))) === h.fo) { r.fo = fo; r.foFree = true; dirty = true; }
    }
    if (p.mo && r.fo) p.fo = (await H(no, 'fo', canon('fo', r.fo, r.mo))) === h.fo;
    if (p.fo && r.st) p.st = (await H(no, 'st', canon('st', { parts: r.fo, st: r.st }, r.mo))) === h.st;
  }
  pass.set(no, p);
  if (p.st) await unlock(no);
}
async function unlock(no) {
  const r = S.recs[no], part = P.get(no);
  if (part.rd || !part.v) return;
  const key = `${DATA.salt}|${no}|render|${canon('st', { parts: r.fo, st: r.st }, r.mo)}`;
  const b = Uint8Array.from(atob(part.v), (c) => c.charCodeAt(0)), ks = [];
  for (let i = 0; ks.length < b.length; i++) ks.push(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${key}|${i}`))));
  try { part.rd = JSON.parse(new TextDecoder().decode(b.map((x, j) => x ^ ks[j])).trim()); } catch { part.rd = { t: 's' }; }
}
async function verifyAll() { pass.clear(); for (const no of P.keys()) await verify(no); }

// ------------------------------------------------------------------ DOM helpers
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (t) => String(t).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const starStr = (n) => `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(4 - n)}</span></span>`;
const multiOn = () => $('#multi').checked;
const listNos = (a) => { const s = [...a].sort((x, y) => x - y); return s.length > 12 ? s.slice(0, 12).join(', ') + ` and ${s.length - 12} more` : s.join(', '); };

// ------------------------------------------------------------------ silhouette
const svg = $('#sil');
let vb0, vb;
function buildSilhouette() {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, html = '';
  for (const p of DATA.parts) {
    const c = p.p; let d = '';
    for (let i = 0; i < c.length; i += 2) { d += (i ? 'L' : 'M') + c[i] + ',' + c[i + 1]; x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); }
    p.d = d + 'Z'; p.x1 = Math.max(...c.filter((_, i) => i % 2 === 0)); p.y0 = Math.min(...c.filter((_, i) => i % 2 === 1));
    html += `<path class="pt" data-n="${p.n}" d="${d}Z"/>`;
  }
  svg.innerHTML = `<defs id="defs"></defs><g id="under"></g><g id="parts">${html}</g><g id="deco"></g><g id="labels"></g>`;
  for (const p of DATA.parts) { // label anchor: centroid of the outline
    const c = p.p; let sx = 0, sy = 0; for (let i = 0; i < c.length; i += 2) { sx += c[i]; sy += c[i + 1]; }
    p.cx = sx / (c.length / 2); p.cy = sy / (c.length / 2);
  }
  const m = 6; vb0 = { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m }; vb = { ...vb0 }; setVB();
}
function setVB() { svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); }
function paint() {
  const col = ['var(--p0)', 'var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)'];
  let defs = '', under = '', deco = '';
  for (const el of $$('path.pt', svg)) {
    const n = +el.dataset.n, part = P.get(n), r = S.recs[n];
    el.classList.toggle('sel', sel.has(n)); el.classList.toggle('tgt', !!copyMode?.to.has(n));
    if (starsOf(n) < 4 || !part.rd) { el.style.fill = col[starsOf(n)]; continue; }
    const c = (d) => BULK[fcanon(d)] ?? '#999', rd = part.rd, d = part.d;
    let base = c(r.fo[0]), ring = 1.0;
    defs += `<clipPath id="c${n}"><path d="${d}"/></clipPath>`;
    if (rd.t === 'cs' && rd.o) { ring = 2 * rd.o + 1.0; under += `<path d="${d}" fill="none" stroke="${c(r.fo[1])}" stroke-width="${2 * rd.o}" stroke-linejoin="round"/>`; }
    if (rd.t === 'cs' && rd.i) deco += `<path d="${d}" fill="none" stroke="${c(r.fo[1])}" stroke-width="${2 * rd.i}" clip-path="url(#c${n})" pointer-events="none"/>`;
    if (rd.t === 'd') { // the metal lobe, projected from its own atoms, on the Fe3O4 lobe
      base = BULK['Fe:3 O:4'];
      let md = ''; for (let i = 0; i < rd.p.length; i += 2) md += (i ? 'L' : 'M') + rd.p[i] + ',' + rd.p[i + 1];
      deco += `<path d="${md}Z" fill="${BULK[rd.m]}" clip-path="url(#c${n})" pointer-events="none"/>`;
    }
    if (rd.t === 'a') deco += rd.p.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.22" fill="#2b2b2b" pointer-events="none"/>`).join('');
    under = `<path d="${d}" fill="none" stroke="${OK_GREEN}" stroke-width="${ring}" stroke-linejoin="round"/>` + under;
    el.style.fill = base;
  }
  $('#defs').innerHTML = defs; $('#under').innerHTML = under; $('#deco').innerHTML = deco;
  const showF = $('#showLabels').checked, showN = $('#showNums').checked; let t = '';
  for (const p of DATA.parts) {
    const r = S.recs[p.n];
    if (showF && passOf(p.n).fo && r?.fo) t += `<text class="lab" x="${p.cx}" y="${p.cy}">${esc(labelOf(r))}</text>`;
    else if (showN) t += `<text class="lnum" x="${p.cx}" y="${p.cy}">${p.n}</text>`;
    if (hasNb(p.n)) t += `<circle class="nbdot" cx="${p.x1}" cy="${p.y0}" r="1.1"><title>Notebook: ${nbCount(p.n)} item(s)</title></circle>`;
  }
  $('#labels').innerHTML = t;
  const tot = [...P.keys()].reduce((a, n) => a + starsOf(n), 0), done = [...P.keys()].filter((n) => starsOf(n) === 4).length;
  $('#score').innerHTML = `<span>Stars <b>${tot}</b> / ${P.size * 4}</span><span>Particles solved <b>${done}</b> / ${P.size}</span>`;
}
function labelOf(r) {
  const f = (d) => enOrder(Object.keys(d)).map((k) => k + (d[k] > 1 ? toSub(d[k]) : '')).join('');
  const parts = r.fo.map(f);
  if (r.mo === 'coreshell' || r.mo === 'yolkshell' || r.mo === 'multicore') return parts.join('@');
  if (r.mo === 'sac') return `${parts[1]}₁/${parts[0]}`;
  return parts.join('–');
}
const toSub = (n) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);

// pan, zoom, click
let drag = null;
const tip = $('#tip');
function svgPoint(e) { const r = svg.getBoundingClientRect(); const s = Math.max(vb.w / r.width, vb.h / r.height); const ox = (r.width * s - vb.w) / 2, oy = (r.height * s - vb.h) / 2; return { x: vb.x - ox + (e.clientX - r.left) * s, y: vb.y - oy + (e.clientY - r.top) * s, s }; }
function zoom(f, cx, cy) {
  const nw = Math.min(vb0.w * 1.2, Math.max(15, vb.w * f)), k = nw / vb.w;
  cx ??= vb.x + vb.w / 2; cy ??= vb.y + vb.h / 2;
  vb = { x: cx - (cx - vb.x) * k, y: cy - (cy - vb.y) * k, w: vb.w * k, h: vb.h * k }; setVB();
}
svg.addEventListener('wheel', (e) => { e.preventDefault(); const p = svgPoint(e); zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2, p.x, p.y); }, { passive: false });
svg.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, vb: { ...vb }, moved: false, id: e.pointerId }; });
svg.addEventListener('pointermove', (e) => {
  const t = e.target.closest?.('path.pt');
  if (t && !drag?.moved) { const n = +t.dataset.n, r = $('.silwrap').getBoundingClientRect(); tip.style.display = 'block'; tip.innerHTML = `Particle ${n} · letter ${P.get(n).L} · ${starStr(starsOf(n))}`; tip.style.left = `${e.clientX - r.left + 12}px`; tip.style.top = `${e.clientY - r.top + 12}px`; }
  else tip.style.display = 'none';
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; svg.setPointerCapture(drag.id); }
  if (drag.moved) { const s = svgPoint(e).s; vb = { ...drag.vb, x: drag.vb.x - dx * s, y: drag.vb.y - dy * s }; setVB(); }
});
svg.addEventListener('pointerup', (e) => {
  const d = drag; drag = null; if (!d || d.moved) return;
  const t = e.target.closest?.('path.pt');
  const add = e.ctrlKey || e.metaKey || e.shiftKey || multiOn();
  if (!t) { if (!add && !copyMode) select(new Set()); return; }
  const n = +t.dataset.n;
  if (copyMode) { if (n !== copyMode.from) { copyMode.to.has(n) ? copyMode.to.delete(n) : copyMode.to.add(n); paint(); renderPanel(); } return; }
  const s = add ? new Set(sel) : new Set();
  if (add && s.has(n)) s.delete(n); else s.add(n);
  select(s);
});
svg.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
$('#zin').onclick = () => zoom(1 / 1.5); $('#zout').onclick = () => zoom(1.5); $('#zreset').onclick = () => { vb = { ...vb0 }; setVB(); };

function select(s) { sel = s; draft = null; flash = null; paint(); renderPanel(); }

// ------------------------------------------------------------------ side panel
function renderPanel() {
  const side = $('#panel');
  if (!sel.size) {
    side.innerHTML = `<h2>Choose a particle</h2>
      <div class="empty"><p>Every particle in the FAU logo specimen looks the same here. Your job is to find out what each one really is, using the microscope.</p>
      <ol><li>Open a letter in TEM-view with <b>Investigate the F, A or U</b> above the specimen.</li>
      <li>Click a particle here. Hold <kbd>Ctrl</kbd> (or <kbd>⌘</kbd>) to pick several that you think are the same.</li>
      <li>Answer four questions. Each correct answer gives the particle a star.</li>
      <li>Save your progress before you close the page.</li></ol>
      <p>Drag to move the specimen, and use the mouse wheel or the + and − buttons to zoom. A blue dot marks a particle with notes or images in its notebook.</p></div>`
      + (nbCount('inbox') ? notebookHtml('inbox') : '');
    wireNotebook();
    return;
  }
  if (copyMode) { side.innerHTML = copyPanel(); wireCopy(); return; }
  const nos = [...sel].sort((a, b) => a - b), one = nos.length === 1;
  const minIdx = Math.min(...nos.map((n) => STEPS.indexOf(nextStep(n)) < 0 ? 4 : STEPS.indexOf(nextStep(n))));
  const step = STEPS[minIdx] ?? 'done';
  const T = nos.filter((n) => nextStep(n) === step);
  draft ??= { step, el: new Set(), mo: '', fo: [], st: [], ord: [] };
  if (draft.step !== step) draft = { step, el: new Set(), mo: '', fo: [], st: [], ord: [] };
  let h = one
    ? `<h2>Particle ${nos[0]} <small class="sub">· letter ${P.get(nos[0]).L}</small> ${starStr(starsOf(nos[0]))}</h2>
       <p class="sub">Stage position in TEM-view (letter ${P.get(nos[0]).L}): x = ${P.get(nos[0]).s[0].toFixed(1)} nm, y = ${P.get(nos[0]).s[1].toFixed(1)} nm</p>
       <section class="meas"><h3>Automated measurements</h3>
       <div class="row rec"><button data-task="tem">TEM image</button><button data-task="stem">HAADF-STEM image</button><button data-task="diff">Diffraction (SAED)</button><button data-task="eds">EDS spectrum</button><button data-task="eels">EELS spectrum</button></div>
       <p class="hint">TEM-view centres the particle, records the measurement and sends it to the notebook below. Images show the whole particle at full resolution (TEM-view records several fields of view and stitches them). Diffraction spots are measured, and EDS spectra can be quantified there.</p>
       <h3>Manual measurements</h3>
       <div class="row"><button id="goto">Find particle in TEM-view</button><button id="snap">Keep what TEM-view shows</button></div>
       <p class="hint">TEM-view loads letter ${P.get(nos[0]).L} and centres this particle. Then use the microscope yourself. <b>Keep what TEM-view shows</b> puts the current image, pattern or spectrum into the notebook of the particle in the middle of the field of view.</p>
       <h3>Non-TEM measurements</h3>
       <div class="row"><button id="dfhs">Dark field hyperspectral image (light microscopy)</button></div>
       <p class="hint">A light microscope sees this particle on its own, in glycerol on a glass coverslip (idealised). Click a point in the image to get the spectrum of the light it scatters.</p>
       <div id="tvStatus" hidden></div></section>
       <details class="acc" id="accNb" ${accOpen.nb ? 'open' : ''}><summary>Notebook <span class="sub" id="nbCnt">${nbLabel(nos[0])}</span></summary>${notebookHtml(nos[0])}</details>
       <details class="acc" id="accId" ${accOpen.id ? 'open' : ''}><summary>Submit particle identity ${starStr(starsOf(nos[0]))}</summary><div class="accb">${flash?.top ? flash.html : ''}`
    : `<h2>${nos.length} particles selected</h2><p class="sub">${listNos(nos)}. Your answer is checked for each particle separately.</p>`;
  if (flash?.top) { if (!one) h += flash.html; flash = null; }
  STEPS.forEach((s, i) => {
    const doneAll = nos.every((n) => passOf(n)[s]), cur = s === step, locked = i > minIdx;
    h += `<section class="step ${doneAll ? 'done' : ''} ${locked ? 'locked' : ''}"><div class="sh"><span class="num">${doneAll ? '★' : i + 1}</span>${STEP_NAMES[s]}</div>`;
    if (doneAll) h += `<div class="sb">${one ? doneText(nos[0], s) : 'Done for all selected particles.'}</div>`;
    else if (cur) h += `<div class="sb">${editor(s, T, nos)}</div>`;
    h += '</section>';
  });
  if (step === 'done' && flash) { h += flash.html; flash = null; }
  if (step === 'done') h += `<div class="msg ok">${one ? 'This particle is solved: four stars.' : 'All selected particles are solved.'}</div>`;
  if (step === 'done' && one) h += `<div class="row"><button class="primary" id="copyId">Copy particle identity to another particle</button></div><p class="hint">Found more particles of the same kind? Press this button and click them: every step is checked for each of them.</p>`;
  if (one) h += '</div></details>';
  side.innerHTML = h;
  wire(step, T); wireNotebook();
  $('#accNb')?.addEventListener('toggle', (e) => { accOpen.nb = e.target.open; });
  $('#accId')?.addEventListener('toggle', (e) => { accOpen.id = e.target.open; });
  $$('#panel .meas [data-task]').forEach((b) => b.addEventListener('click', () => tvGo(nos[0], b.dataset.task)));
  $('#copyId')?.addEventListener('click', () => { copyMode = { from: nos[0], to: new Set() }; paint(); renderPanel(); });
}
function copyPanel() {
  const c = copyMode, to = [...c.to].sort((a, b) => a - b);
  return `<h2>Copy the identity of particle ${c.from} ${starStr(4)}</h2>
    <div class="msg info">Click the particles that you think are the same kind as particle ${c.from}. Click a particle again to remove it. For each particle, every step is checked with the answers of particle ${c.from}, and each check counts as an attempt.</div>
    <p><b>Copy to:</b> ${to.length ? listNos(to) : 'no particle chosen yet'}</p>
    <div class="row"><button class="primary" id="cpGo" ${to.length ? '' : 'disabled'}>Copy and check</button><button id="cpCancel">Cancel</button></div>`;
}
function wireCopy() {
  $('#cpCancel').onclick = () => { const f = copyMode.from; copyMode = null; select(new Set([f])); };
  $('#cpGo').onclick = applyCopy;
}
async function applyCopy() {
  const from = copyMode.from, src = S.recs[from], to = [...copyMode.to].sort((a, b) => a - b), full = [], part = [], none = [], had = [];
  const ans = { el: canon('el', src.el), mo: moCanon(src.mo, src.shape), fo: canon('fo', src.fo, src.mo), st: canon('st', { parts: src.fo, st: src.st }, src.mo) };
  for (const n of to) {
    if (starsOf(n) === 4) { had.push(n); continue; }
    const r = rec(n);
    for (const s of STEPS) {
      if (passOf(n)[s]) continue;
      r.att[s]++;
      if ((await H(n, s, ans[s])) !== P.get(n).h[s]) break;
      if (s === 'el') r.el = [...src.el]; else if (s === 'mo') { r.mo = src.mo; r.shape = src.shape; } else r[s] = structuredClone(src[s]);
      await verify(n);
    }
    await verify(n);
    (starsOf(n) === 4 ? full : starsOf(n) ? part : none).push(n);
  }
  dirty = true; copyMode = null;
  const m = [];
  if (full.length) m.push(`<div class="msg ok">★★★★ Same kind as particle ${from}: ${listNos(full)}.</div>`);
  if (part.length) m.push(`<div class="msg bad">Only partly the same as particle ${from}: ${listNos(part)}. The steps that agree have their stars.</div>`);
  if (none.length) m.push(`<div class="msg bad">Not the same kind (the elements differ): ${listNos(none)}.</div>`);
  if (had.length) m.push(`<div class="msg info">Already solved before: ${listNos(had)}.</div>`);
  const failed = [...part, ...none];
  if (failed.length) m.push(`<div class="msg info">${failed.length > 1 ? `Particles ${listNos(failed)} are` : `Particle ${failed[0]} is`} now selected, so you can see what is still missing.</div>`);
  sel = new Set(failed.length ? failed : [from]); draft = null; flash = { html: m.join(''), top: failed.length > 0 }; if (failed.length) accOpen.id = true; paint(); renderPanel();
}
function doneText(no, s) {
  const r = S.recs[no];
  if (s === 'el') return `<span class="answer">${enOrder(r.el).join(', ')}</span>`;
  if (s === 'mo') return `<span class="answer">${MO[r.mo].name}${SHAPED[r.mo] ? `, ${SHAPES.find((x) => x[0] === r.shape)[1].toLowerCase()}${r.mo === 'coreshell' ? ' core' : ''}` : ''}</span>`;
  const m = MO[r.mo];
  if (s === 'fo') return r.fo.map((d, i) => `${m.roles[i]}: <span class="answer">${fhtml(d)}</span>`).join('<br>') + (r.foFree ? ' <span class="hint">(a single element: this star is free)</span>' : '');
  return r.fo.map((d, i) => `${m.roles[i]} (${fhtml(d)}): <span class="answer">${structName(r.st[i])}</span>`).join('<br>');
}
function structName(v) {
  if (v === 'atoms') return 'single atoms';
  const [a, b] = v.split('/');
  return STRUCT.find((x) => x[0] === a)[1] + (b ? `, ${ORDER.find((x) => x[0] === b)[1].toLowerCase()}` : '');
}
function sameKey(T, f) { return new Set(T.map(f)).size === 1; }
function editor(s, T, nos) {
  let h = '';
  const ahead = nos.length - T.length;
  if (ahead) h += `<div class="msg info">${ahead} of the selected particles already have this step. The check applies to ${listNos(T)}.</div>`;
  if (s === 'el') {
    h += `<p class="q"><b>Which elements does the particle contain?</b> Click every element it contains. Click an element again to remove it.</p>
      <div class="pt-table" id="ptable">${ptable()}</div>
      <div class="row"><span>Selected:</span><span class="selected-els" id="elsel">${enOrder(draft.el).join(', ') || '–'}</span><span class="sp"></span><button id="elclear">Clear all</button></div>
      <p class="hint">Use EDS (or EELS) in TEM-view: spectra or element maps of the particle. The carbon support film and the copper grid give signals too, and they are not part of the particle.</p>`;
  } else if (s === 'mo') {
    h += `<p class="q"><b>How are the materials arranged in the particle?</b></p><div class="morph">${MORPH.map((m) => `<label><input type="radio" name="mo" value="${m.id}" ${draft.mo === m.id ? 'checked' : ''}><svg viewBox="0 0 46 34">${m.icon}</svg><div><b>${m.name}</b><span>${m.desc}</span></div></label>`).join('')}</div>
      <div id="shapebox"></div>
      <p class="hint">Compare where each element sits in the element maps. In HAADF (Z-contrast) images, heavier elements look brighter.</p>`;
  } else if (s === 'fo') {
    if (!sameKey(T, (n) => S.recs[n].mo) || !sameKey(T, (n) => canon('el', S.recs[n].el))) return h + '<div class="msg info">These particles have different elements or morphologies. Select particles of one kind to continue.</div>';
    const r = S.recs[T[0]], m = MO[r.mo], els = enOrder(r.el);
    if (draft.fo.length !== m.roles.length) draft.fo = m.roles.map(() => ({}));
    h += `<p class="q"><b>What is the chemical formula of ${m.roles.length > 1 ? 'each part' : 'the particle'}?</b> ${m.roles.length > 1 ? 'Click the elements that belong to each part, then' : 'Click the elements, then'} fill in the subscripts (an empty box means 1; a part made of one element needs none).</p>`;
    m.roles.forEach((role, i) => {
      const d = draft.fo[i];
      h += `<div class="role"><h4>${role}</h4><div class="chips">${els.map((e) => `<span class="chip ${e in d ? 'on' : ''}" data-r="${i}" data-e="${e}">${e}</span>`).join('')}</div>
        <div class="formula">${Object.keys(d).length === 1 ? Object.keys(d)[0] : enOrder(Object.keys(d)).map((e) => `${e}<input type="number" min="1" max="99" data-r="${i}" data-e="${e}" value="${d[e] > 1 ? d[e] : ''}" aria-label="subscript of ${e}">`).join('')}${Object.keys(d).length ? '' : '<span class="hint">no elements chosen</span>'}</div></div>`;
    });
    h += '<p class="hint">The ratio of the elements comes from EDS quantification. Lattice spacings from diffraction or high-resolution images tell you which compound it is.</p>';
  } else if (s === 'st') {
    if (!sameKey(T, (n) => S.recs[n].mo) || !sameKey(T, (n) => canon('fo', S.recs[n].fo, S.recs[n].mo))) return h + '<div class="msg info">These particles have different formulas or morphologies. Select particles of one kind to continue.</div>';
    const r = S.recs[T[0]], m = MO[r.mo];
    h += `<p class="q"><b>Is ${m.roles.length > 1 ? 'each part' : 'the particle'} a perfect crystal, a crystal with defects, or amorphous?</b></p>`;
    r.fo.forEach((d, i) => {
      if (m.atomsRole === i) { h += `<div class="role"><h4>${m.roles[i]} (${fhtml(d)})</h4><span class="hint">Single atoms have no crystal structure to judge.</span></div>`; return; }
      h += `<div class="role"><h4>${m.roles[i]} (${fhtml(d)})</h4><div class="radios">${STRUCT.map(([v, t, x]) => `<label><input type="radio" name="st${i}" value="${v}" ${draft.st[i] === v ? 'checked' : ''}><span><b>${t}</b>: ${x}</span></label>`).join('')}</div>`;
      if (isAlloy(d)) h += `<p class="q" style="margin-top:8px">How are the two metals arranged?</p><div class="radios">${ORDER.map(([v, t, x]) => `<label><input type="radio" name="ord${i}" value="${v}" ${draft.ord[i] === v ? 'checked' : ''}><span><b>${t}</b>: ${x}</span></label>`).join('')}</div>`;
      h += '</div>';
    });
    h += '<p class="hint">Look at high-resolution TEM or HAADF images with the particle along a zone axis (tilt the stage), and at diffraction patterns. Amorphous material shows no lattice fringes and only diffuse rings.</p>';
  }
  h += `<div class="row"><button class="primary" id="check">Check</button><span class="hint">Attempts: ${T.map((n) => rec(n).att[s]).reduce((a, b) => a + b, 0)}</span></div>`;
  if (flash) { h += flash.html; flash = null; }
  return h;
}
function ptable() {
  let h = '';
  for (let z = 1; z <= 118; z++) { const [r, c] = ptPos(z), s = SYM[z - 1]; h += `<div class="el ${draft.el.has(s) ? 'on' : ''}" data-s="${s}" style="grid-row:${r + (r >= 9 ? 1 : 0)};grid-column:${c}" title="${s}"><small>${z}</small>${s}</div>`; }
  h += '<div class="el fb" style="grid-row:6;grid-column:3;cursor:default" title="lanthanides, below"><small>57–71</small>*</div><div class="el fb" style="grid-row:7;grid-column:3;cursor:default" title="actinides, below"><small>89–103</small>**</div><div class="ptrow-sep" style="grid-row:8"></div>';
  return h;
}
function wire(step, T) {
  $('#goto')?.addEventListener('click', () => tvGo([...sel][0], 'find'));
  $('#snap')?.addEventListener('click', () => tvGo([...sel][0], 'snap'));
  $('#dfhs')?.addEventListener('click', () => dfOpen([...sel][0]));
  $$('#ptable .el[data-s]').forEach((el) => el.addEventListener('click', () => {
    const s = el.dataset.s; // each click adds or removes one element
    if (draft.el.has(s)) draft.el.delete(s); else draft.el.add(s);
    $$('#ptable .el[data-s]').forEach((x) => x.classList.toggle('on', draft.el.has(x.dataset.s)));
    $('#elsel').textContent = enOrder(draft.el).join(', ') || '–';
  }));
  $('#elclear')?.addEventListener('click', () => { draft.el.clear(); renderPanel(); });
  const shapeBox = () => { const b = $('#shapebox'); if (!b) return; const q = SHAPED[draft.mo];
    b.innerHTML = q ? `<p class="q" style="margin-top:10px"><b>${q}</b></p><div class="radios">${SHAPES.map(([v, t, x]) => `<label><input type="radio" name="shape" value="${v}" ${draft.shape === v ? 'checked' : ''}><span><b>${t}</b>: ${x}</span></label>`).join('')}</div>` : '';
    $$('input[name=shape]').forEach((r) => r.addEventListener('change', () => { draft.shape = r.value; })); };
  shapeBox();
  $$('input[name=mo]').forEach((r) => r.addEventListener('change', () => { draft.mo = r.value; shapeBox(); }));
  $$('.chip').forEach((c) => c.addEventListener('click', () => { const d = draft.fo[+c.dataset.r], e = c.dataset.e; if (e in d) delete d[e]; else d[e] = 1; if (Object.keys(d).length === 1) d[Object.keys(d)[0]] = 1; renderPanel(); }));
  $$('.formula input').forEach((inp) => inp.addEventListener('input', () => { const v = parseInt(inp.value, 10); draft.fo[+inp.dataset.r][inp.dataset.e] = v > 0 ? v : 1; }));
  $$('.radios input').forEach((r) => r.addEventListener('change', () => { const m = /^(st|ord)(\d+)$/.exec(r.name); (m[1] === 'st' ? draft.st : draft.ord)[+m[2]] = r.value; }));
  $('#check')?.addEventListener('click', () => check(step, T));
}

async function check(step, T) {
  let ans, err = '';
  if (step === 'el') { ans = [...draft.el]; if (!ans.length) err = 'Choose at least one element.'; }
  if (step === 'mo') { ans = draft.mo; if (!ans) err = 'Choose one of the arrangements.'; else if (SHAPED[ans] && !draft.shape) err = 'Choose the shape too.'; }
  if (step === 'fo') { ans = draft.fo.map((d) => ({ ...d })); if (ans.some((d) => !Object.keys(d).length)) err = 'Every part needs at least one element.'; }
  if (step === 'st') {
    const r = S.recs[T[0]], m = MO[r.mo];
    ans = r.fo.map((d, i) => (m.atomsRole === i ? 'atoms' : draft.st[i] ? draft.st[i] + (isAlloy(d) ? (draft.ord[i] ? '/' + draft.ord[i] : '/?') : '') : null));
    if (ans.some((v) => !v || v.endsWith('/?'))) err = 'Answer every question for every part.';
  }
  if (err) { flash = { html: `<div class="msg bad">${err}</div>` }; renderPanel(); return; }
  const ok = [], bad = [];
  for (const n of T) {
    const r = rec(n); r.att[step]++;
    const c = step === 'st' ? canon('st', { parts: r.fo, st: ans }, r.mo) : step === 'mo' ? moCanon(ans, draft.shape) : canon(step, ans, r.mo);
    if ((await H(n, step, c)) === P.get(n).h[step]) { r[step] = step === 'el' ? [...ans] : structuredClone(ans); if (step === 'mo') r.shape = SHAPED[ans] ? draft.shape : undefined; ok.push(n); } else bad.push(n);
    await verify(n);
  }
  dirty = true;
  const parts = [];
  if (ok.length) parts.push(`<div class="msg ok">★ Correct${T.length > 1 ? ` for ${listNos(ok)}` : ''}: ${STEP_NAMES[step].toLowerCase()}.</div>`);
  if (bad.length) parts.push(`<div class="msg bad">${T.length > 1 ? `Not correct for ${listNos(bad)}.${ok.length ? ` ${bad.length > 1 ? 'They are' : 'It is'} now selected, so you can see what is missing.` : ''}` : 'Not correct yet. Look again with the microscope and try once more.'}</div>`);
  flash = { html: parts.join('') };
  if (ok.length) draft = null;
  if (ok.length && bad.length) { sel = new Set(bad); flash.top = true; accOpen.id = true; }
  paint(); renderPanel();
}

// ------------------------------------------------------------------ TEM-view
const xyzBase = () => new URL('xyz/', location.href).href;
const TASKS = { tem: 'TEM image', diff: 'diffraction pattern (SAED)', eds: 'EDS spectrum' };
function bbox(p) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.p.length; i += 2) { x0 = Math.min(x0, p.p[i]); x1 = Math.max(x1, p.p[i]); y0 = Math.min(y0, p.p[i + 1]); y1 = Math.max(y1, p.p[i + 1]); } return { w: x1 - x0, h: y1 - y0 }; }
function edsFov(p) { // EDS and EELS field of view: the whole particle and a little of its surroundings
  const b = bbox(p); return Math.max(8, Math.min(80, Math.round(Math.max(b.w, b.h) * 1.2 + 2)));
}
function script() {
  const mb = JSON.stringify(XYZ_MB).replace(/"/g, "'");
  return `# Particle Detective: connect TEM-view to Particle Detective (once per TEM-view session)
# Paste this into TEM-view's Python window (Ctrl+A, then Ctrl+V) and press Run once.
# Afterwards every button in Particle Detective works here by itself: nothing more to paste or run.
XYZ = "${xyzBase()}"
APP = "${location.origin}"
XYZ_MB = ${mb}
VER = "${XYZ_VER}"

import js, asyncio
import numpy as np
import temview as tv
from pyodide.ffi import to_js, create_proxy

tem = tv.connect()

# TEM-view's tab has no icon: give it one (a microscope) and a title, so that students find it among their tabs
js.document.title = "TEM-view: the microscope of Particle Detective"
_icon = js.document.querySelector("link[rel~='icon']") or js.document.createElement("link")
_icon.rel = "icon"
_icon.href = "data:image/svg+xml," + js.encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔬</text></svg>")
js.document.head.appendChild(_icon)
state = {"busy": False, "linked": False}

def post(o):
    js.fauMsg = to_js(o, dict_converter=js.Object.fromEntries)
    js.eval("window.fauPD && !window.fauPD.closed && window.fauPD.postMessage(window.fauMsg, '" + APP + "')")

def status(text, id=None, done=False, error=False):
    print(text)
    post({"app": "particle-detective", "kind": "status", "id": id, "text": text, "done": done, "error": error})

async def load_letter(L, id):
    if str(getattr(js, "fauXyz", "")) != L + VER:  # also after a new version of the specimen
        status("Downloading the letter " + L + " (" + str(XYZ_MB[L]) + " MB) and loading its atoms. This can take a minute...", id)
        info = await js.eval("""(async () => {
            const r = await fetch('""" + XYZ + "FAU_big_" + L + """.xyz.gz?v=""" + VER + """');
            if (!r.ok) throw new Error('download failed (' + r.status + ')');
            const text = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
            const o = window.temviewScript.call('load_xyz', JSON.stringify({ text, name: 'FAU_big_""" + L + """.xyz' }));
            if (o.error) throw new Error(o.error);
            return o.json;
        })()""")
        js.fauLetter = L
        js.fauXyz = L + VER
        print(info)

def goto(x, y):
    here = tem.move(0, 0)["stage_um"]
    tem.move(x - here[0] * 1000, y - here[1] * 1000)

async def send(acq, extra, arrays=None, cal=None):
    st = acq.meta.get("state", {})
    arrays = [{"name": k, "shape": list(a.shape), "data": to_js(np.ascontiguousarray(a, dtype=np.float32).tobytes())}
              for k, a in (arrays or acq.arrays).items() if k != "probe" and a.ndim <= 2 and a.size <= 4000000 and float(a.max()) > float(a.min())]
    cal = {**{k: v for k, v in acq.calibration.items() if isinstance(v, (int, float))}, **(cal or {})}
    post({"app": "particle-detective", "kind": "acq", "letter": str(getattr(js, "fauLetter", "")), "mode": acq.meta.get("mode"),
          "clarity": st.get("clarity"), "fov_nm": st.get("fov"), "x_nm": st.get("cx", 0) / 10, "y_nm": st.get("cy", 0) / 10,
          "kV": st.get("kV"), "df": st.get("df"), "sa_nm": st.get("sa"), "calibration": cal, "arrays": arrays, **extra})

NAMES = {"tem": "TEM image", "stem": "HAADF-STEM image", "diff": "diffraction pattern", "eds": "EDS spectrum", "eels": "EELS spectrum"}

def shift(P, Q):  # how far (rows, columns) the content of Q lies from that of P, by cross-correlation
    P = P - P.mean(); Q = Q - Q.mean()
    F = np.fft.ifft2(np.fft.fft2(P) * np.conj(np.fft.fft2(Q))).real
    i = np.unravel_index(F.argmax(), F.shape)
    return [v if v < n // 2 else v - n for v, n in zip(i, F.shape)]

def montage(x, y, w, h, id):
    # The whole particle at full resolution: fields of 11.2 nm (224 pixels), overlapping, stitched into one image.
    # The pixel size is measured first from a 2 nm stage shift (the STEM scan is not exactly its nominal size).
    tem.set(fov_nm=11.2)
    goto(x, y); centre = tem.acquire(); A = centre.arrays["image"]; n = A.shape[0]
    goto(x + 2, y + 2); B = tem.acquire().arrays["image"]
    r, c = shift(A, B)
    py, px = r / 2, c / 2  # pixels per nm
    if not (10 < px < 40 and 10 < py < 40):
        py = px = n / 11.2
    fx, fy = n / px, n / py  # true field of view, nm
    sx, sy = 0.8 * fx, 0.8 * fy  # stage steps: neighbouring fields overlap by a fifth
    nx = 1 + max(0, int(np.ceil((w + 2 - fx) / sx))); ny = 1 + max(0, int(np.ceil((h + 2 - fy) / sy)))
    while nx * ny > 64:  # very large: fewer, wider steps (still overlapping)
        sx *= 1.1; sy *= 1.1; nx = 1 + max(0, int(np.ceil((w + 2 - fx) / sx))); ny = 1 + max(0, int(np.ceil((h + 2 - fy) / sy)))
    if nx * ny == 1:
        goto(x, y)
        return centre, A, 10 / px
    status("Recording %d fields of view (%d x %d) to show the whole particle..." % (nx * ny, nx, ny), id)
    cs = [round(i * sx * px) for i in range(nx)]; rs = [round(j * sy * py) for j in range(ny)]
    H, W = rs[-1] + n, cs[-1] + n
    acc = np.zeros((H, W)); wt = np.zeros((H, W))
    e = np.minimum(1, (np.arange(n) + 1) / max(8, n - round(sx * px)))  # feathered edges blend the overlaps
    win = np.outer(np.minimum(e, e[::-1]), np.minimum(e, e[::-1]))
    for j in range(ny):
        for i in range(nx):
            goto(x + (i - (nx - 1) / 2) * sx, y + (j - (ny - 1) / 2) * sy)
            a = tem.acquire().arrays["image"]
            acc[rs[j]:rs[j] + n, cs[i]:cs[i] + n] += a * win; wt[rs[j]:rs[j] + n, cs[i]:cs[i] + n] += win
    goto(x, y)
    return centre, (acc / np.maximum(wt, 1e-9)).astype(np.float32), 10 / px

async def run(d):
    id = d.get("id")
    if state["busy"]:
        status("TEM-view is still busy with the previous measurement. Try again in a moment.", id, True, True)
        return
    state["busy"] = True
    try:
        task, L, no = d.get("task"), d.get("letter"), d.get("particle")
        if task == "snap":
            if not getattr(js, "fauLetter", ""):
                raise Exception("no letter is loaded yet")
            await send(tem.acquire(), {"task": "snap", "id": id})
            status("Sent what TEM-view shows to Particle Detective.", id, True)
            return
        await load_letter(L, id)
        tem.set(realistic=True)  # physically realistic: shot noise and real detectors
        if d.get("x") is not None:
            goto(d["x"], d["y"])
        if task == "letter":
            tem.set(mode="tem", fov_nm=120)
            status("Letter " + L + " is loaded. Move the stage to explore it: each letter is wider than the 120 nm field of view.", id, True)
        elif task == "find":
            tem.set(mode="tem", fov_nm=30)
            status("Particle %s is in the middle of the field of view (stage x = %.1f nm, y = %.1f nm)." % (no, d["x"], d["y"]), id, True)
        else:
            status("Recording the " + NAMES[task] + " of particle " + str(no) + "...", id)
            extra = {"particle": no, "task": task, "id": id}
            if task in ("tem", "stem"):
                if task == "tem":
                    tem.set(mode="tem")  # conventional TEM (bright field)
                else:
                    tem.set(mode="stem", detector="haadf")  # high-angle annular dark field: brightness grows with atomic number
                acq, img, pa = montage(d["x"], d["y"], d.get("w", 10), d.get("h", 10), id)
                arrays = {"image": img}
                if "diffractogram" in acq.arrays:
                    arrays["diffractogram"] = acq.arrays["diffractogram"]  # of the central field
                extra["fov_nm"] = max(img.shape) * pa / 10
                await send(acq, extra, arrays, {"pixel_A": pa})
                status("Sent the " + NAMES[task] + " of particle " + str(no) + " to Particle Detective.", id, True)
                return
            elif task == "eels":
                tem.set(mode="eels", eels_range="core", fov_nm=d.get("fov", 10))  # the spectrum of the whole field: the particle
                tem.set(eels_dispersion=1, eels_offset_eV=100, eels_exposure_s=0.5)  # 100 to 2147 eV, 1 eV per channel; 0.5 s does not saturate the camera
                acq = tem.acquire(1200)  # 60 s: 120 readouts of 0.5 s, averaged
                acq.arrays.pop("map", None)  # an energy-filtered map of one window: not needed here
            elif task == "diff":
                tem.set(mode="diff")  # selected-area diffraction: the selected area is centred on the particle
                acq = tem.acquire()
            else:
                tem.set(mode="eds", fov_nm=d.get("fov", 10))  # the whole particle and a little of its surroundings
                acq = tem.acquire(1000)  # 50 s: 1000 frames of 50 ms
                try:
                    extra["eds_fwhm_eV"] = tem.analyze("fit_eds")["truth"]["fwhm_MnKa_eV"]  # the detector's resolution
                except Exception:
                    extra["eds_fwhm_eV"] = 128
            await send(acq, extra)
            status("Sent the " + NAMES[task] + " of particle " + str(no) + " to Particle Detective.", id, True)
    except Exception as e:
        status("TEM-view could not do this: " + str(e), id, True, True)
    finally:
        state["busy"] = False

def on_message(e):
    try:
        d = e.data
        if e.origin != APP or d is None or d.app != "particle-detective":
            return
        kind = d.kind
    except Exception:
        return
    js.fauPD = e.source
    if not state["linked"]:
        state["linked"] = True
        print("Connected to Particle Detective. This window closes by itself: go back to the Particle Detective tab.")
        def _close(*a):
            b = js.document.querySelector("#ide [data-a=close]")
            if b:
                b.click()  # the Python window is no longer needed; the connection stays
        js.setTimeout(create_proxy(_close), 2500)
    if kind == "ping":
        post({"app": "particle-detective", "kind": "pong", "letter": str(getattr(js, "fauLetter", "")), "busy": state["busy"]})
    elif kind == "cmd":
        asyncio.ensure_future(run(d.to_py()))

if getattr(js, "fauListener", None):
    js.removeEventListener("message", js.fauListener)  # running the script again replaces the old connection
js.fauListener = create_proxy(on_message)
js.addEventListener("message", js.fauListener)
js.fauPD = js.opener
print("Ready. Leave this tab open and use the buttons in Particle Detective: nothing more to run here.")
post({"app": "particle-detective", "kind": "hello"})
`;
}
async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }

// --- the link to TEM-view
const tv = { win: null, ok: false, pending: null, waits: new Map(), seq: 0 };
const TV_LABEL = { letter: 'load the letter', find: 'find the particle', snap: 'keep what TEM-view shows', tem: 'record the TEM image', stem: 'record the HAADF-STEM image', diff: 'record the diffraction pattern', eds: 'record the EDS spectrum', eels: 'record the EELS spectrum' };
function tvPost(o) { if (!tv.win || tv.win.closed) return false; try { tv.win.postMessage({ app: 'particle-detective', ...o }, TV_ORIGIN); return true; } catch { return false; } }
function tvPing(ms = 1200) {
  return new Promise((res) => {
    if (!tvPost({ kind: 'ping' })) { res(false); return; }
    const t = setTimeout(() => { tv.waits.delete('pong'); res(false); }, ms);
    tv.waits.set('pong', () => { clearTimeout(t); res(true); });
  });
}
function tvWindow() { // the TEM-view tab: reuse it (also after this page was reloaded), otherwise open it
  if (tv.win && !tv.win.closed) return tv.win;
  const w = window.open('', 'temview'); if (!w) return null;
  let blank = false; try { blank = w.location.href === 'about:blank'; } catch { /* another origin: TEM-view is already open there */ }
  if (blank) w.location.href = TEMVIEW;
  return (tv.win = w);
}
function tvBadge() { const b = $('#btnTv'); if (b) { b.textContent = tv.ok ? 'TEM-view connected' : 'Connect TEM-view'; b.classList.toggle('on', tv.ok); } }
function tvStatus(text, kind = 'info') { const s = $('#tvStatus'); if (s) { s.hidden = !text; s.className = `msg ${kind}`; s.textContent = text; } if (text) note(text); }
function cmdFor(target, task) {
  if (target == null) return null;
  if (typeof target === 'string') return { kind: 'cmd', task: 'letter', letter: target };
  const p = P.get(target), c = { kind: 'cmd', task, letter: p.L, particle: target };
  if (task !== 'snap') { c.x = +p.s[0].toFixed(2); c.y = +p.s[1].toFixed(2); }
  if (task === 'eds' || task === 'eels') c.fov = edsFov(p);
  if (task === 'tem' || task === 'stem') { const b = bbox(p); c.w = +b.w.toFixed(1); c.h = +b.h.toFixed(1); }
  return c;
}
const cmdText = (c) => `${TV_LABEL[c.task]}${c.particle ? ` (particle ${c.particle})` : c.task === 'letter' ? ` ${c.letter}` : ''}`;
function tvSend(c) { c.id = `c${++tv.seq}`; tvPost(c); tvStatus(`TEM-view: ${cmdText(c)}…`); }
// Every TEM-view button lands here. Connected: the command goes straight to TEM-view. Not connected: the connect guide opens
// (once per TEM-view session) and the command follows as soon as TEM-view is connected.
async function openTemview(target, task = 'find', first = false) {
  const cmd = cmdFor(target, task), w = tv.win && !tv.win.closed ? tv.win : null; // TEM-view opens only when the student asks for it
  if (w && (await tvPing())) { tv.ok = true; tvBadge(); if (cmd) tvSend(cmd); else tvStatus('TEM-view is connected.', 'ok'); return; }
  tv.ok = false; tvBadge(); tv.pending = cmd;
  const copied = await copy(script());
  $('#tvTitle').textContent = first ? 'Last step before you start: connect TEM-view' : 'Connect TEM-view';
  $('#tvLead').innerHTML = `Particle Detective works the TEM-view microscope for you: it moves the stage, records images, diffraction patterns and spectra, and files them in your notebook. For that, TEM-view needs a short connection text, once each time you open TEM-view. ${copied ? 'It is already copied for you.' : 'Copy it with the button at the bottom.'} You do not need to read or understand it. Read the three steps first, then press <b>Open TEM-view</b>. You can come back to this tab at any time to see them again.`;
  $('#tvOpenMsg').innerHTML = `<button class="primary" id="tvOpen">${w ? 'Go to TEM-view' : 'Open TEM-view'}</button>`;
  $('#tvOpen').onclick = () => { copy(script()); tvWindow()?.focus(); $('#tvOpen').textContent = 'Go to TEM-view'; };
  $('#tvScript').value = script(); $('#tvCopy').textContent = copied ? 'Copy again' : 'Copy the connection text';
  $('#tvModal').hidden = false;
  clearInterval(tv.poll); // TEM-view cannot always reach this page first, so keep asking until it answers
  tv.poll = setInterval(async () => { if ($('#tvModal').hidden) { clearInterval(tv.poll); return; } if (!tv.win || tv.win.closed) tv.win = null; if (tv.win && (await tvPing(900)) && !$('#tvModal').hidden) onHello(); }, 1500);
}
function onHello() {
  tv.ok = true; tvBadge(); $('#tvModal').hidden = true;
  if (tv.pending) { const c = tv.pending; tv.pending = null; tvSend(c); } else tvStatus('TEM-view is connected. Every TEM-view button in Particle Detective now works by itself.', 'ok');
}
const tvGo = (target, task) => {
  if (!tv.ok || !tv.win || tv.win.closed) return openTemview(target, task);
  tvSend(cmdFor(target, task));
  if (task === 'find' || task === 'letter') toTemview();
};
// Find particle and the letters are for using the microscope yourself: bring the TEM-view tab to the front. Browsers
// allow this only sometimes; if this page is still showing a moment later, say where TEM-view is.
function toTemview() {
  try { window.open('', 'temview')?.focus(); } catch { /* not allowed */ }
  setTimeout(() => {
    if (document.visibilityState === 'hidden') return;
    const b = $('#goto'); if (b) { b.classList.add('go'); b.textContent = '→ Now switch to the TEM-view tab (🔬)'; setTimeout(() => { if (b.isConnected) { b.classList.remove('go'); b.textContent = 'Find particle in TEM-view'; } }, 8000); }
    note('TEM-view is moving to the particle: switch to the TEM-view tab (🔬 icon) at the top of the window.');
  }, 600);
}
window.addEventListener('message', (e) => {
  if (e.origin !== TV_ORIGIN || e.data?.app !== 'particle-detective') return;
  const d = e.data;
  if (e.source && e.source !== tv.win) tv.win = e.source;
  if (d.kind === 'pong') { tv.ok = true; tv.waits.get('pong')?.(); tv.waits.delete('pong'); tvBadge(); }
  if (d.kind === 'hello') { tvPost({ kind: 'ack' }); if (!$('#tvModal').hidden) onHello(); else { tv.ok = true; tvBadge(); tvStatus('TEM-view is connected.', 'ok'); } } // the answer tells TEM-view that it is connected
  if (d.kind === 'status') tvStatus(`TEM-view: ${d.text}`, d.error ? 'bad' : d.done ? 'ok' : 'info');
});
setInterval(() => { if (!tv.ok && tv.win && !tv.win.closed && $('#tvModal').hidden) tvPing(900).then((ok) => { if (ok && !tv.ok) { tv.ok = true; tvBadge(); tvStatus('TEM-view is connected.', 'ok'); } }); if (tv.ok && (!tv.win || tv.win.closed)) { tv.ok = false; tvBadge(); tvStatus('The TEM-view tab was closed. Connect it again with "Connect TEM-view" at the top.', 'bad'); } }, 3000);
$('#tvCopy').onclick = async () => { const ok = await copy($('#tvScript').value); if (!ok) { $('#tvScript').select(); document.execCommand('copy'); } $('#tvCopy').textContent = 'Copied'; setTimeout(() => { $('#tvCopy').textContent = 'Copy again'; }, 1500); };
$('#tvClose').onclick = () => { $('#tvModal').hidden = true; tv.pending = null; };
$('#btnTv').onclick = () => openTemview(null);
$$('[data-letter]').forEach((b) => { b.onclick = () => tvGo(b.dataset.letter, 'letter'); });

// ------------------------------------------------------------------ saving
function snapshot() { return JSON.stringify({ ...S, name: $('#student').value.trim(), saved: new Date().toISOString() }); }
function saveLocal() { try { localStorage.setItem(APP.key, snapshot()); dirty = false; note('Saved in this browser.'); renderStart(); } catch { note(Object.values(S.nb || {}).some((x) => x.items.length) ? 'This browser has no room left for your images. Use Download file instead: it keeps everything.' : 'This browser does not allow saving. Download a progress file instead.'); } }
function download() {
  const name = fileName($('#student').value) || 'student';
  const b = new Blob([snapshot()], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = `particle-detective-${name}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  dirty = false; note('Progress file downloaded. Keep it to continue later on any computer.');
}
async function load(text, from) {
  let d; try { d = JSON.parse(text); } catch { note('This file is not a Particle Detective progress file.'); return false; }
  if (d.app !== APP.key || typeof d.recs !== 'object') { note('This file is not a Particle Detective progress file.'); return false; }
  S = { ...fresh(), ...d }; S.nb ??= {}; $('#student').value = S.name || '';
  await verifyAll(); sel = new Set(); draft = null; dirty = false; paint(); renderPanel();
  note(`Progress loaded from ${from}.`); return true;
}
function note(t) { const n = $('#note'); n.textContent = t; n.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => { n.hidden = true; }, 4000); }
const savedLocal = () => { try { return localStorage.getItem(APP.key); } catch { return null; } };
$('#btnSave').onclick = saveLocal; $('#btnDown').onclick = download;
const idmOk = (t) => /^[a-z]{2}\d{2}$/.test(t) || (/^[a-z0-9_-]{3,20}$/.test(t) && !/^[a-z]{2}\d{2}[a-z]{4}$/.test(t)); // IdM code, or a nickname (not a full IdM ID)
const IDM_MSG = 'FAU students: type the first four of the eight characters of your IdM ID (two letters and two digits, for example ab12). Not at FAU: type a nickname of 3 to 20 letters or digits, not your real name.';
const idmOf = (t) => String(t ?? '').trim().toLowerCase();
const fileName = (t) => t.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
const COURSE_LINK = (new URLSearchParams(location.search).get('course') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function statusData(name) { // answers and attempts, no notebook
  const recs = Object.fromEntries(Object.entries(S.recs).filter(([, r]) => r && (r.el || STEPS.some((s) => r.att?.[s]))));
  const stars = [...P.keys()].reduce((a, n) => a + starsOf(n), 0), solved = [...P.keys()].filter((n) => starsOf(n) === 4).length;
  return { app: APP.key, kind: 'status', version: APP.version, name, started: S.started, saved: new Date().toISOString(), stars, solved, recs };
}
function share() {
  const d = statusData('');
  $('#shareSum').innerHTML = `You have <b>${d.stars}</b> stars and <b>${d.solved}</b> of ${P.size} particles solved.`;
  $('#shCode').value = S.share?.code ?? COURSE_LINK; $('#shNick').value = idmOk(idmOf(S.name)) ? idmOf(S.name) : ''; $('#shMsg').innerHTML = $('#shFileMsg').innerHTML = '';
  $('#shareModal').hidden = false;
}
async function sendShare() {
  const code = $('#shCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), nick = idmOf($('#shNick').value);
  const msg = (t, ok) => { $('#shMsg').innerHTML = `<div class="msg ${ok ? 'ok' : 'bad'}">${t}</div>`; };
  if (!code) return msg('Type the course code.');
  if (!idmOk(nick)) return msg(IDM_MSG);
  S.name = nick; $('#student').value = nick;
  S.share = { token: S.share?.token ?? [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join(''), code, nick }; dirty = true;
  $('#shSend').disabled = true; msg('Sending…', true);
  try {
    const r = await fetch('/api/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, nick, token: S.share.token, data: statusData(nick) }) });
    const o = await r.json().catch(() => ({}));
    if (!r.ok) msg(esc(o.error || `The server answered ${r.status}.`));
    else msg(`Sent to the course <b>${esc(o.course)}</b> as <b>${esc(nick)}</b> at ${new Date(o.saved).toLocaleTimeString([], { timeStyle: 'short' })}. Save your progress too: then you can send again from this browser or with your progress file.`, true);
  } catch { msg('Could not reach the server. Check your internet connection, or download a status file and email it (below).'); }
  $('#shSend').disabled = false;
}
function shareFile() {
  const name = idmOf($('#shNick').value);
  if (!idmOk(name)) { $('#shFileMsg').innerHTML = `<div class="msg bad">${IDM_MSG}</div>`; $('#shNick').focus(); return; }
  const d = statusData(name), fn = `particle-detective-status-${fileName(name)}-${new Date().toISOString().slice(0, 10)}.json`;
  const b = new Blob([JSON.stringify(d)], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  $('#shFileMsg').innerHTML = `<div class="msg ok">Downloaded <b>${esc(fn)}</b>. It is in your Downloads folder: attach it to your email.</div>`;
}
$('#btnShare').onclick = share; $('#shareClose').onclick = () => { $('#shareModal').hidden = true; };
$('#shSend').onclick = sendShare; $('#shFile').onclick = shareFile;
$('#btnOpen').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = async (e) => { const f = e.target.files[0]; const first = !$('#startModal').hidden; if (f && (await load(await f.text(), f.name))) { $('#startModal').hidden = true; if (first) openTemview(null, 'find', true); } e.target.value = ''; };
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

function renderStart() {
  const s = savedLocal(); let when = '';
  try { const d = JSON.parse(s); when = `${d.name ? d.name + ', ' : ''}saved ${new Date(d.saved).toLocaleString()}`; } catch { /* nothing saved */ }
  $('#stContinue').hidden = !s; $('#stContinue').textContent = `Continue my saved work (${when})`;
}
$('#stNew').onclick = () => { const id = idmOf($('#stName').value); if (!idmOk(id)) { $('#stMsg').innerHTML = `<p class="msg bad">${IDM_MSG}</p>`; $('#stName').focus(); return; } S = fresh(); S.name = id; $('#student').value = S.name; verifyAll().then(() => { paint(); renderPanel(); }); $('#startModal').hidden = true; openTemview(null, 'find', true); };
$('#stContinue').onclick = async () => { if (await load(savedLocal(), 'this browser')) { $('#startModal').hidden = true; openTemview(null, 'find', true); } };
$('#stOpen').onclick = () => $('#fileIn').click();
$('#student').addEventListener('input', () => { S.name = $('#student').value.trim(); dirty = true; });

// ------------------------------------------------------------------ my answers table
$('#btnTable').onclick = () => {
  const rows = [...P.keys()].filter((n) => starsOf(n) > 0).sort((a, b) => a - b).map((n) => {
    const r = S.recs[n], p = passOf(n), m = MO[r.mo];
    return `<tr><td>${n}</td><td>${P.get(n).L}</td><td>${starStr(starsOf(n))}</td><td>${p.el ? enOrder(r.el).join(', ') : ''}</td><td>${p.mo ? m.name : ''}</td><td>${p.fo ? r.fo.map((d, i) => (r.fo.length > 1 ? m.roles[i] + ': ' : '') + fhtml(d)).join('<br>') : ''}</td><td>${p.st ? r.st.map(structName).join('<br>') : ''}</td></tr>`;
  }).join('');
  $('#tableBody').innerHTML = rows ? `<table class="mine"><tr><th>No.</th><th>Letter</th><th>Stars</th><th>Elements</th><th>Morphology</th><th>Stoichiometry</th><th>Structure</th></tr>${rows}</table>` : '<p>No stars yet.</p>';
  $('#tableModal').hidden = false;
};
$('#tableClose').onclick = () => { $('#tableModal').hidden = true; };
$('#showLabels').onchange = paint; $('#showNums').onchange = paint;
$('#btnHelp').onclick = () => { $('#helpModal').hidden = false; };
$('#helpClose').onclick = () => { $('#helpModal').hidden = true; };
function closeModal(m) { if (m.id === 'startModal' || m.hidden) return; if (m.id === 'tvModal') $('#tvClose').click(); else m.hidden = true; }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.modal').forEach(closeModal); });
// a click on the dark background outside a box closes it (pressed and released there, so that selecting text does not)
$$('.modal').forEach((m) => { let down = false; m.addEventListener('mousedown', (e) => { down = e.target === m; }); m.addEventListener('click', (e) => { if (down && e.target === m) closeModal(m); down = false; }); });

// ------------------------------------------------------------------ start
if (!window.crypto?.subtle) document.body.innerHTML = '<p style="padding:20px">This page needs a secure (https) connection to check answers.</p>';
buildSilhouette(); verifyAll().then(() => { paint(); renderPanel(); renderStart(); });
$('#refHelp').innerHTML = refTable(null);
if (matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700) $('#mobileWarn').hidden = false;
$('#mobileOk').onclick = () => { $('#mobileWarn').hidden = true; };
