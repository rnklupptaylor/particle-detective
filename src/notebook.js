
// ------------------------------------------------------------------ notebook: images and data from TEM-view, uploads, notes
// TEM-view's Python window sends what its detectors show (the script's second Run) to this tab with postMessage. The
// arrays are drawn here (greyscale, contrast from the 0.5 and 99.5 % percentiles) and filed under the particle in the
// middle of the field of view. Everything lives in S.nb and is saved with the progress (Save / Download file).
const TV_ORIGIN = new URL(TEMVIEW).origin;
const nbOf = (key) => (S.nb ??= {})[key] ??= { note: '', items: [] };
const nbCount = (key) => (S.nb?.[key]?.items.length ?? 0);
const hasNb = (key) => nbCount(key) > 0 || !!S.nb?.[key]?.note?.trim();
const LETTER_OFF = {};
function letterOffset(L) { // silhouette nm = TEM-view stage nm + offset (one offset per letter file)
  if (LETTER_OFF[L]) return LETTER_OFF[L];
  const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const ps = DATA.parts.filter((p) => p.L === L);
  return (LETTER_OFF[L] = [med(ps.map((p) => p.cx - p.s[0])), med(ps.map((p) => p.cy - p.s[1]))]);
}
function inPoly(x, y, c) {
  let ins = false;
  for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
    const xi = c[i], yi = c[i + 1], xj = c[j], yj = c[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function particleAt(L, xs, ys, fov) { // the particle at the centre of a TEM-view field of view, or null
  if (!(fov <= 60)) return null; // an overview shows many particles
  const [ox, oy] = letterOffset(L), x = xs + ox, y = ys + oy;
  let best = null, bd = 2.5; // nm
  for (const p of DATA.parts) {
    if (p.L !== L) continue;
    if (inPoly(x, y, p.p)) return p.n;
    for (let i = 0; i < p.p.length; i += 2) { const d = Math.hypot(p.p[i] - x, p.p[i + 1] - y); if (d < bd) { bd = d; best = p.n; } }
  }
  return best;
}

// --- drawing the arrays
const MODE_NAME = { tem: 'TEM', stem: 'STEM', saed: 'SAED', cbed: 'CBED', eds: 'EDS', eels: 'EELS' };
function panelLabel(name, mode) {
  const M = MODE_NAME[mode] ?? String(mode ?? '').toUpperCase();
  if (name === 'image') return `${M} image`;
  if (name === 'diffractogram') return 'Diffractogram (FFT of the image)';
  if (name === 'pattern') return 'Diffraction pattern';
  if (name === 'spectrum') return `${M} spectrum`;
  if (name.startsWith('map_')) return `${name.slice(4)} map (${M})`;
  if (name === 'map') return `${M} map`;
  return name.replace(/_/g, ' ');
}
function toFloat(a) { const u = a.data instanceof Uint8Array ? a.data : new Uint8Array(a.data); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); }
function pct(v, lo, hi) {
  const s = []; const step = Math.max(1, Math.floor(v.length / 20000));
  for (let i = 0; i < v.length; i += step) if (Number.isFinite(v[i])) s.push(v[i]);
  s.sort((a, b) => a - b); if (!s.length) return [0, 1];
  return [s[Math.floor(lo * (s.length - 1))], s[Math.floor(hi * (s.length - 1))]];
}
function drawImage(v, w, h, log) {
  if (log) v = v.map((x) => Math.log1p(Math.max(0, x)));
  let [a, b] = pct(v, 0.005, 0.995); if (b <= a) b = a + 1e-9;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d'), im = cx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const g = Math.max(0, Math.min(255, Math.round(((v[i] - a) / (b - a)) * 255))); im.data.set([g, g, g, 255], 4 * i); }
  cx.putImageData(im, 0, 0);
  return cv.toDataURL('image/jpeg', 0.92);
}
function niceStep(span, n) { const r = span / n, p = 10 ** Math.floor(Math.log10(r)), m = r / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; }
function drawSpectrum(v, x0, dx, unit) {
  const W = 640, H = 240, L = 48, R = 12, T = 10, B = 36, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const n = v.length, x1 = x0 + dx * (n - 1); let ymax = 0; for (const y of v) if (Number.isFinite(y)) ymax = Math.max(ymax, y); ymax = ymax || 1;
  const X = (x) => L + ((x - x0) / (x1 - x0)) * (W - L - R), Y = (y) => H - B - (y / ymax) * (H - T - B);
  c.strokeStyle = '#999'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, T); c.lineTo(L, H - B); c.lineTo(W - R, H - B); c.stroke();
  c.fillStyle = '#333'; c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
  const st = niceStep(x1 - x0, 8);
  for (let x = Math.ceil(x0 / st) * st; x <= x1 + 1e-9; x += st) { c.beginPath(); c.moveTo(X(x), H - B); c.lineTo(X(x), H - B + 4); c.stroke(); c.fillText(+x.toFixed(6) + '', X(x), H - B + 16); }
  c.fillText(unit === 'keV' ? 'Energy (keV)' : unit === 'eV' ? 'Energy loss (eV)' : 'Channel', (L + W - R) / 2, H - 4);
  c.save(); c.translate(14, (T + H - B) / 2); c.rotate(-Math.PI / 2); c.fillText('Counts', 0, 0); c.restore();
  c.strokeStyle = '#1c2430'; c.lineWidth = 1.2; c.beginPath();
  for (let i = 0; i < n; i++) { const px = X(x0 + i * dx), py = Y(Math.max(0, v[i] || 0)); i ? c.lineTo(px, py) : c.moveTo(px, py); }
  c.stroke();
  return cv.toDataURL('image/png');
}
function renderArray(a, d) {
  const v = toFloat(a), cal = d.calibration || {}, label = panelLabel(a.name, d.mode);
  if (a.shape.length === 1) {
    let x0 = 0, dx = 1, unit = '';
    if (cal.energy_keV_per_bin) { dx = cal.energy_keV_per_bin; x0 = cal.energy_start_keV ?? 0; unit = 'keV'; }
    else if (cal.energy_eV_per_channel) { dx = cal.energy_eV_per_channel; x0 = cal.energy_start_eV ?? 0; unit = 'eV'; }
    const keep = unit === 'keV' ? { raw: Array.from(v, Math.round), dE: dx } : {};
    return { name: a.name, label, img: drawSpectrum(v, x0, dx, unit), w: 640, h: 240, spec: true, ...keep };
  }
  const [h, w] = a.shape, log = a.name === 'diffractogram' || a.name === 'pattern';
  if (a.name === 'pattern' && cal.k_per_px_invA) return { name: a.name, label, img: drawImage(v, w, h, log), w, h, kpp: cal.k_per_px_invA, spots: findSpots(v, w, h, cal.k_per_px_invA) };
  const px = a.name === 'image' || a.name === 'virtual_image' ? cal.pixel_A : a.name.startsWith('map') ? cal.map_pixel_A : null;
  return { name: a.name, label, img: drawImage(v, w, h, log), w, h, px_nm: px ? px / 10 : null };
}

// --- receiving from TEM-view
function receive(d) {
  if (!$('#startModal').hidden) return 'Particle Detective is waiting on its start page. Press Start there (or open your saved work), then press Run here again.';
  const L = 'FAU'.includes(d.letter) ? d.letter : null;
  if (!L) return 'This script does not belong to a letter of the FAU specimen.';
  const panels = (d.arrays || []).filter((a) => a.shape.length <= 2).map((a) => renderArray(a, d));
  if (!panels.length) return 'TEM-view sent no image or spectrum.';
  const no = P.has(d.particle) ? d.particle : particleAt(L, d.x_nm, d.y_nm, d.fov_nm);
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: new Date().toISOString(), from: 'TEM-view', L,
    mode: d.mode, clarity: d.clarity, fov_nm: d.fov_nm, x_nm: d.x_nm, y_nm: d.y_nm, kV: d.kV, df: d.df, sa_nm: d.sa_nm, eds_fwhm: d.eds_fwhm_eV, task: d.task, panels };
  nbOf(no ?? 'inbox').items.push(item); dirty = true;
  paint(); refreshNotebook();
  const what = panels.map((p) => p.label).join(', ');
  const sp = panels.find((q) => q.spots);
  const extraTxt = sp ? ` ${sp.spots.length} diffraction spot${sp.spots.length === 1 ? '' : 's'} found${sp.spots.length ? ': d = ' + spotGroups(sp.spots).map((q) => q.d.toFixed(2)).join(', ') + ' Å' : ''}.` : '';
  const where = no ? `particle ${no} (letter ${L})` : `"Images not linked to a particle" (${d.fov_nm > 60 ? 'the field of view is larger than 60 nm' : 'there is no particle in the middle of the field of view'})`;
  note(`From TEM-view: ${what}. Filed under ${where}. Remember to Save.`);
  return `Sent to Particle Detective: ${what}. Filed under ${where}.${extraTxt} Remember to save your progress there.`;
}
window.addEventListener('message', (e) => {
  if (e.origin !== TV_ORIGIN || e.data?.app !== 'particle-detective' || e.data.kind !== 'acq') return;
  let text; try { text = receive(e.data); } catch (err) { text = 'Particle Detective could not read this: ' + err.message; }
  e.source?.postMessage({ app: 'particle-detective', text }, e.origin);
});

// --- uploads (fallback: a picture saved from TEM-view or from anywhere else)
function readImage(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(u); res({ name: 'upload', label: file.name, img: cv.toDataURL('image/jpeg', 0.9), w, h });
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('not an image')); };
    im.src = u;
  });
}
async function addFiles(key, files) {
  let n = 0;
  for (const f of files) {
    try { const p = await readImage(f); nbOf(key).items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: new Date().toISOString(), from: 'upload', panels: [p] }); n++; }
    catch { note(`${f.name} is not an image that this browser can read.`); }
  }
  if (n) { dirty = true; paint(); refreshNotebook(); note(`${n} image${n > 1 ? 's' : ''} added. Remember to Save.`); }
}

// --- notebook in the side panel
const fmtT = (t) => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
function itemHead(it) {
  if (it.from === 'upload') return `Added from a file · ${fmtT(it.t)}`;
  const bits = [MODE_NAME[it.mode] ?? it.mode, it.clarity === 'real' ? 'realistic' : it.clarity === 'edu' ? 'educational clarity' : null,
    it.fov_nm ? `field of view ${+(+it.fov_nm).toFixed(1)} nm` : null, it.kV ? `${it.kV} kV` : null, fmtT(it.t)];
  return 'TEM-view · ' + bits.filter(Boolean).join(' · ');
}
function cardsHtml(key) {
  return nbOf(key).items.map((it) => `<div class="acq" data-id="${it.id}"><div class="ah"><span>${esc(itemHead(it))}</span><button class="link" data-del="${it.id}" title="Delete">Delete</button></div>${itemSummary(it)}
    <div class="thumbs">${it.panels.map((p, i) => `<button class="th ${p.spec ? 'spec' : ''}" data-open="${it.id}:${i}" title="${esc(p.label)}"><img src="${p.img}" alt="${esc(p.label)}"><span>${esc(p.label)}</span></button>`).join('')}</div></div>`).join('')
    || '<p class="hint">Nothing yet.</p>';
}
function itemSummary(it) {
  const sp = it.panels.find((p) => p.spots), q = it.quant;
  let t = '';
  if (sp) t += `Diffraction spots: ${sp.spots.length ? spotGroups(sp.spots).map((x) => `${x.d.toFixed(2)} Å`).join(', ') : 'none found'}`;
  if (q) t += `${t ? '<br>' : ''}EDS (${q.els.join(', ')}): ${q.res.filter((r) => r.chosen).map((r) => `${r.el} ${r.at.toFixed(1)} ± ${r.atErr.toFixed(1)} at.%`).join(', ')}`;
  else if (it.panels.some((p) => p.raw)) t += `${t ? '<br>' : ''}EDS spectrum: open it to quantify.`;
  return t ? `<p class="hint sum">${t}</p>` : '';
}
function notebookHtml(key) {
  const nb = nbOf(key), inbox = key === 'inbox';
  return `<section class="nb" id="nb" data-key="${key}"><div class="sh">${inbox ? 'Images not linked to a particle' : 'My notebook for this particle'}</div>
    ${inbox ? '<p class="hint">Images taken with a field of view above 60 nm, or with no particle in the middle. Open one to move it to a particle.</p>'
      : `<textarea id="nbNote" rows="3" placeholder="Notes: what you saw, which mode, what you still want to check...">${esc(nb.note)}</textarea>`}
    <div id="nbList">${cardsHtml(key)}</div>
    ${inbox ? '' : `<div class="row rec"><span>Record in TEM-view:</span><button data-task="tem">TEM image</button><button data-task="diff">Diffraction (SAED)</button><button data-task="eds">EDS spectrum</button></div>
    <div class="row"><button id="nbAdd">Add an image file</button><input type="file" id="nbFile" accept="image/*" multiple hidden></div>
    <p class="hint">The record buttons give you a script that centres this particle in TEM-view, records and sends the result here. After any script has set up TEM-view, pressing <b>▶ Run</b> again also sends what TEM-view shows, filed under the particle in the middle of the field of view. You can also drop image files here.</p>`}</section>`;
}
function wireNotebook() {
  const box = $('#nb'); if (!box) return; const key = box.dataset.key;
  $('#nbNote')?.addEventListener('input', (e) => { nbOf(key).note = e.target.value; dirty = true; paint(); });
  $('#nbAdd')?.addEventListener('click', () => $('#nbFile').click());
  $$('#nb [data-task]').forEach((b) => b.addEventListener('click', () => openTemview(+key, b.dataset.task)));
  $('#nbFile')?.addEventListener('change', (e) => { addFiles(key, [...e.target.files]); e.target.value = ''; });
  if (key !== 'inbox') {
    box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drop'); });
    box.addEventListener('dragleave', () => box.classList.remove('drop'));
    box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('drop'); addFiles(key, [...e.dataTransfer.files]); });
  }
  wireCards(key);
}
function wireCards(key) {
  $$('#nbList [data-del]').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Delete these images from your notebook?')) return;
    const nb = nbOf(key); nb.items = nb.items.filter((it) => it.id !== b.dataset.del); dirty = true; paint(); refreshNotebook();
  }));
  $$('#nbList [data-open]').forEach((b) => b.addEventListener('click', () => { const [id, i] = b.dataset.open.split(':'); openViewer(key, id, +i); }));
}
function refreshNotebook() {
  const box = $('#nb');
  if (!box) { if (!sel.size && nbCount('inbox')) renderPanel(); return; }
  const key = box.dataset.key; $('#nbList').innerHTML = cardsHtml(key); wireCards(key);
}

// --- large view
function scaleBar(p) {
  if (!p.px_nm) return '';
  const span = p.w * p.px_nm, L = niceStep(span, 5) * (niceStep(span, 5) * 2 <= span / 3 ? 2 : 1);
  return `<div class="sbar" style="width:${(100 * L) / span}%"><span>${L >= 1 ? +L.toFixed(1) + ' nm' : +(L * 10).toFixed(1) + ' Å'}</span></div>`;
}
let viewing = null;
function openViewer(key, id, i) {
  const it = nbOf(key).items.find((x) => x.id === id); if (!it) return; const p = it.panels[i]; viewing = { key, id };
  $('#vwTitle').textContent = p.label;
  const ov = p.spots ? `<svg class="spots" viewBox="0 0 ${p.w} ${p.h}">${p.spots.map((q) => [[q.x, q.y], q.pair].filter(Boolean).map(([x, y]) => `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="${p.w / 40}"/><text x="${x + 0.5 + p.w / 30}" y="${y + 0.5 - p.w / 40}">${q.n}</text>`).join('')).join('')}</svg>` : '';
  $('#vwBody').innerHTML = `<div class="vwimg ${p.spec ? 'spec' : ''}"><img src="${p.img}" alt="${esc(p.label)}">${scaleBar(p)}${ov}</div>
    ${p.spots ? spotTable(p, it) : ''}${p.raw ? edsBox(it, p) : ''}
    <p class="hint">${esc(itemHead(it))}${it.from === 'TEM-view' ? ` · stage x = ${(+it.x_nm).toFixed(1)} nm, y = ${(+it.y_nm).toFixed(1)} nm (letter ${it.L})` : ''}${p.px_nm ? ` · ${p.w} × ${p.h} pixels of ${+(p.px_nm * 10).toFixed(3)} Å` : ''}</p>
    ${it.panels.length > 1 ? `<div class="thumbs">${it.panels.map((q, j) => `<button class="th ${q.spec ? 'spec' : ''} ${j === i ? 'on' : ''}" data-j="${j}"><img src="${q.img}" alt=""><span>${esc(q.label)}</span></button>`).join('')}</div>` : ''}`;
  $$('#vwBody [data-j]').forEach((b) => b.addEventListener('click', () => openViewer(key, id, +b.dataset.j)));
  if (p.raw) wireEds(key, it, p);
  $('#vwDown').href = p.img; $('#vwDown').download = `particle-detective-${key}-${p.name}-${it.t.slice(0, 19).replace(/[:T]/g, '-')}.${p.img.startsWith('data:image/png') ? 'png' : 'jpg'}`;
  $('#vwMoveNo').value = ''; $('#viewModal').hidden = false;
}
$('#vwClose').onclick = () => { $('#viewModal').hidden = true; };
$('#vwMove').onclick = () => {
  const n = parseInt($('#vwMoveNo').value, 10);
  if (!P.has(n)) { note(`There is no particle ${$('#vwMoveNo').value}.`); return; }
  const from = nbOf(viewing.key), it = from.items.find((x) => x.id === viewing.id);
  from.items = from.items.filter((x) => x !== it); nbOf(n).items.push(it); dirty = true;
  $('#viewModal').hidden = true; paint(); refreshNotebook(); note(`Moved to the notebook of particle ${n}.`);
};

// --- diffraction table and EDS quantification in the large view
function spotGroups(spots) { // spots with the same spacing (within 1.5 %) form one row
  const g = [];
  for (const q of spots) { const m = g.find((x) => Math.abs(x.d / q.d - 1) < 0.015); if (m) { m.n.push(q.n); m.ds.push(q.d); m.z = Math.max(m.z, q.z); } else g.push({ n: [q.n], ds: [q.d], d: q.d, z: q.z }); }
  return g.map((x) => ({ ...x, d: x.ds.reduce((a, b) => a + b, 0) / x.ds.length }));
}
function spotTable(p, it) {
  if (!p.spots.length) return '<p class="hint">No diffraction spots stand out from the background. The particle may not be close enough to a zone axis, or it is amorphous. Look for diffuse rings in the pattern.</p>';
  return `<table class="mine"><tr><th>Spots</th><th>d (Å)</th><th>1/d (Å⁻¹)</th><th>Strongest signal (noise units)</th></tr>${spotGroups(p.spots).map((q) => `<tr><td>${q.n.join(', ')}</td><td><b>${q.d.toFixed(2)}</b></td><td>${(1 / q.d).toFixed(3)}</td><td>${q.z}</td></tr>`).join('')}</table>
    <p class="hint">Spots are found automatically, measured from the centre of the pattern (${it.sa_nm ? `selected area ${(+it.sa_nm).toFixed(1)} nm` : 'selected area'}, ${+(p.kpp).toFixed(5)} Å⁻¹ per pixel). Compare the spacings with the reference table in Help; a single particle shows only the planes that happen to face the beam.</p>`;
}
const EDS_CHOICES = Object.keys(XRAY).filter((e) => !['Ne', 'Ar', 'Kr', 'Xe', 'Tc', 'Pm'].includes(e));
function edsBox(it, p) {
  const r = S.recs[+viewing.key], pre = it.quant?.els ?? (r?.el && passOf(+viewing.key).el ? r.el : []);
  return `<div class="eds"><p class="q"><b>Quantify this spectrum.</b> Tick the elements you think the particle contains (the carbon film and the copper grid are always included). Particle Detective subtracts the background, fits every peak and converts the peak areas into atomic % with the k-factors of this microscope.</p>
    <div class="elchips">${EDS_CHOICES.map((e) => `<label class="chip2 ${pre.includes(e) ? 'on' : ''}"><input type="checkbox" value="${e}" ${pre.includes(e) ? 'checked' : ''}>${e}</label>`).join('')}</div>
    <div class="row"><button class="primary" id="edsGo">Quantify</button><span class="hint">Fit range 0.15–20 keV, detector resolution ${it.eds_fwhm ?? 128} eV at Mn Kα, ${it.kV ?? 200} kV.</span></div>
    <div id="edsOut">${it.quant ? edsResult(it.quant) : ''}</div></div>`;
}
function edsResult(q) {
  const ch = q.res.filter((r) => r.chosen), sup = q.res.filter((r) => !r.chosen);
  return `<table class="mine"><tr><th>Element</th><th>Line</th><th>Net counts</th><th>k-factor (to Fe Kα)</th><th>Atomic %</th></tr>
    ${ch.map((r) => `<tr><td>${r.el}</td><td>${r.line} (${r.keV} keV)</td><td>${r.net.toLocaleString()} ± ${r.err.toLocaleString()}</td><td>${r.k}</td><td><b>${r.at.toFixed(1)} ± ${r.atErr.toFixed(1)}</b></td></tr>`).join('')}
    ${sup.map((r) => `<tr class="muted"><td>${r.el}</td><td>${r.line}</td><td>${r.net.toLocaleString()} ± ${r.err.toLocaleString()}</td><td colspan="2">${r.el === 'C' ? 'carbon support film' : r.el === 'Cu' ? 'copper grid (system peak)' : ''}, not counted</td></tr>`).join('')}</table>
    <p class="hint">Goodness of fit χ²/ν = ${q.chi}${q.chi > 1.3 ? ': <b>the fit leaves peaks unexplained. Is an element missing?</b> Compare the measured spectrum (grey) with the fit (red).' : ' (about 1 means the chosen elements explain the spectrum).'} Errors are one standard deviation from counting statistics. Cliff–Lorimer: C<sub>A</sub>/C<sub>B</sub> = k<sub>AB</sub> I<sub>A</sub>/I<sub>B</sub>.</p>
    <img class="fitimg" src="${q.plot}" alt="Measured spectrum and fit">`;
}
function wireEds(key, it, p) {
  $$('#vwBody .chip2 input').forEach((c) => c.addEventListener('change', () => c.parentElement.classList.toggle('on', c.checked)));
  $('#edsGo').onclick = () => {
    const els = $$('#vwBody .chip2 input').filter((c) => c.checked).map((c) => c.value);
    if (!els.length) { $('#edsOut').innerHTML = '<p class="hint">Tick at least one element.</p>'; return; }
    const q = quantify(p.raw, els, { dE: p.dE, kV: it.kV ?? 200, fwhm: it.eds_fwhm ?? 128 });
    it.quant = { els, chi: q.chi, res: q.res.map(({ c, cs, ...r }) => r), plot: drawFit(p.raw, q.fit, p.dE) };
    dirty = true; $('#edsOut').innerHTML = edsResult(it.quant); refreshNotebook();
  };
}
