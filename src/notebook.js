
// ------------------------------------------------------------------ notebook: images and data from TEM-view, uploads, notes
// TEM-view's Python window sends what its detectors show (the script's second Run) to this tab with postMessage. The
// arrays are drawn here (greyscale, contrast from the 0.5 and 99.5 % percentiles) and filed under the particle in the
// middle of the field of view. Everything lives in S.nb and is saved with the progress (Save / Download file).
const TV_ORIGIN = new URL(TEMVIEW).origin;
const nbOf = (key) => (S.nb ??= {})[key] ??= { note: '', items: [] };
const nbCount = (key) => (S.nb?.[key]?.items.length ?? 0);
const hasNb = (key) => nbCount(key) > 0 || !!S.nb?.[key]?.note?.trim();
const nbLabel = (key) => { const n = nbCount(key), t = S.nb?.[key]?.note?.trim(); return `(${n ? `${n} measurement${n > 1 ? 's' : ''}` : 'empty'}${t ? ', notes' : ''})`; };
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
const MODE_NAME = { tem: 'TEM', stem: 'HAADF-STEM', saed: 'SAED', cbed: 'CBED', eds: 'EDS', eels: 'EELS' };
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
  return encode(cv);
}
function encode(cv, q = 0.9) { // WebP where the browser can write it (much smaller for the same quality), JPEG otherwise
  const u = cv.toDataURL('image/webp', q); return u.startsWith('data:image/webp') ? u : cv.toDataURL('image/jpeg', 0.92);
}
// Smaller versions of an image (thumbnails, an image fitted to the window) are made by averaging each new pixel over
// the area it covers. The browser's own scaling interpolates between neighbouring pixels, and with lattice fringes of
// 3 to 5 pixels that folds them into false patterns (moiré).
function shrinkImg(src, tw, th, crop = null) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const [sx, sy, w, h] = crop ?? [0, 0, im.naturalWidth, im.naturalHeight]; tw = Math.max(1, Math.min(w, Math.round(tw))); th = Math.max(1, Math.min(h, Math.round(th)));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.drawImage(im, -sx, -sy);
      const d = c.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = d[4 * i];
      const box = (n, m) => { // weights of source pixels 0..n-1 for each of m target pixels
        const out = [], k = n / m;
        for (let j = 0; j < m; j++) { const a = j * k, b = a + k, ws = []; for (let i = Math.floor(a); i < Math.min(n, Math.ceil(b)); i++) ws.push([i, Math.min(b, i + 1) - Math.max(a, i)]); out.push(ws); }
        return out;
      };
      const bx = box(w, tw), by = box(h, th), t = new Float32Array(tw * h), o = cx2(tw, th);
      for (let y = 0; y < h; y++) for (let x = 0; x < tw; x++) { let s = 0, n = 0; for (const [i, q] of bx[x]) { s += q * g[y * w + i]; n += q; } t[y * tw + x] = s / n; }
      const od = o.c.createImageData(tw, th);
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let s = 0, n = 0; for (const [i, q] of by[y]) { s += q * t[i * tw + x]; n += q; } const v = Math.round(s / n); od.data.set([v, v, v, 255], 4 * (y * tw + x)); }
      o.c.putImageData(od, 0, 0); res(encode(o.cv, 0.85));
    };
    im.onerror = () => res(null); im.src = src;
  });
}
function cx2(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return { cv, c: cv.getContext('2d') }; }
function thumbOf(p, size = 168) { // the middle square, as the thumbnail shows it
  const m = Math.min(p.w, p.h); if (m <= size && p.w === p.h) return Promise.resolve(null);
  return shrinkImg(p.img, Math.min(size, m), Math.min(size, m), [Math.round((p.w - m) / 2), Math.round((p.h - m) / 2), m, m]);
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
    const keep = unit === 'keV' ? { raw: Array.from(v, Math.round), dE: dx } : unit === 'eV' && x0 > 20 ? { eels: Array.from(v, (y) => Math.round(y * 10) / 10), E0: x0, dEv: dx } : {};
    return { name: a.name, label, img: drawSpectrum(v, x0, dx, unit), w: 640, h: 240, spec: true, ...keep };
  }
  const [h, w] = a.shape, log = a.name === 'diffractogram' || a.name === 'pattern';
  if (a.name === 'pattern' && cal.k_per_px_invA) return { name: a.name, label, img: drawImage(v, w, h, log), w, h, kpp: cal.k_per_px_invA, spots: findSpots(v, w, h, cal.k_per_px_invA) };
  if (a.name.startsWith('map') && d.mode === 'eds' && cal.map_pixel_A) { // see realMap
    const m = realMap(v, w, h, cal.map_pixel_A);
    return { name: a.name, label, img: drawImage(m.v, m.n, m.n, false), w: m.n, h: m.n, px_nm: m.px / 10, res_nm: EDS_RES_A / 10 };
  }
  const px = a.name === 'image' || a.name === 'virtual_image' ? cal.pixel_A : a.name.startsWith('map') ? cal.map_pixel_A : null;
  return { name: a.name, label, img: drawImage(v, w, h, log), w, h, px_nm: px ? px / 10 : null };
}

// TEM-view's EDS maps assume an aberration-corrected probe of about 1 A and a specimen that the beam does not damage, so
// they resolve atom columns. A map of these particles on a conventional (uncorrected) STEM, with the probe current that
// EDS needs, beam spreading in the particle and drift over a map of a minute or two, resolves about 1 nm. Particle
// Detective therefore bins the counts to pixels of at least 1.5 A, blurs them to 1 nm (FWHM) and redraws Poisson noise.
const EDS_RES_A = 10;
function poisson(l) {
  if (l > 30) return Math.max(0, Math.round(l + Math.sqrt(l) * Math.sqrt(-2 * Math.log(Math.random() || 1e-12)) * Math.cos(2 * Math.PI * Math.random())));
  let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= Math.random(); } while (p > L); return k - 1;
}
function realMap(v, w, h, pxA) {
  const b = Math.max(1, Math.round(1.5 / pxA)), n = Math.floor(Math.min(w, h) / b), px = pxA * b, m = new Float64Array(n * n);
  for (let y = 0; y < n * b; y++) for (let x = 0; x < n * b; x++) m[Math.floor(y / b) * n + Math.floor(x / b)] += Math.max(0, v[y * w + x]);
  const sg = EDS_RES_A / 2.355 / px, R = Math.ceil(3 * sg), k = []; let ks = 0;
  for (let i = -R; i <= R; i++) { k.push(Math.exp(-0.5 * (i / sg) ** 2)); ks += k[k.length - 1]; }
  const g = k.map((x) => x / ks), t = new Float64Array(n * n), o = new Float32Array(n * n);
  const at = (i) => Math.min(n - 1, Math.max(0, i)); // edges: repeat the border pixel
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 0; for (let i = -R; i <= R; i++) a += g[i + R] * m[y * n + at(x + i)]; t[y * n + x] = a; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 0; for (let i = -R; i <= R; i++) a += g[i + R] * t[at(y + i) * n + x]; o[y * n + x] = poisson(a); }
  return { v: o, n, px };
}

// --- receiving from TEM-view
function receive(d) {
  const L = 'FAU'.includes(d.letter) ? d.letter : null;
  if (!L) return 'This script does not belong to a letter of the FAU specimen.';
  const panels = (d.arrays || []).filter((a) => a.shape.length <= 2).map((a) => renderArray(a, d));
  if (!panels.length) return 'TEM-view sent no image or spectrum.';
  const no = P.has(d.particle) ? d.particle : particleAt(L, d.x_nm, d.y_nm, d.fov_nm);
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: new Date().toISOString(), from: 'TEM-view', L,
    mode: d.mode, clarity: d.clarity, fov_nm: d.fov_nm, x_nm: d.x_nm, y_nm: d.y_nm, kV: d.kV, df: d.df, sa_nm: d.sa_nm, eds_fwhm: d.eds_fwhm_eV, task: d.task, panels, ...(d.calibration?.collection_semi_angle_mrad ? { beta: d.calibration.collection_semi_angle_mrad, zlp: d.calibration.zero_loss_fwhm_eV } : {}) };
  nbOf(no ?? 'inbox').items.push(item); dirty = true;
  if (no && sel.size === 1 && sel.has(no) && $('#accNb')) { accOpen.nb = true; $('#accNb').open = true; }
  paint(); refreshNotebook();
  Promise.all(panels.map(async (p) => { if (!p.spec) { const t = await thumbOf(p); if (t) p.th = t; } })).then(() => { dirty = true; refreshNotebook(); });
  const what = panels.map((p) => p.label).join(', ');
  const sp = panels.find((q) => q.spots);
  const extraTxt = sp ? ` ${sp.spots.length} diffraction spot${sp.spots.length === 1 ? '' : 's'} found${sp.spots.length ? ': d = ' + spotGroups(sp.spots).map((q) => q.d.toFixed(2)).join(', ') + ' Å' : ''}.` : '';
  const where = no ? `particle ${no} (letter ${L})` : `"Images not linked to a particle" (${d.fov_nm > 60 ? 'the field of view is larger than 60 nm' : 'there is no particle in the middle of the field of view'})`;
  note(`From TEM-view: ${what}. Filed under ${where}. Remember to Save.`);
  return `Sent to Particle Detective: ${what}. Filed under ${where}.${extraTxt} Remember to save your progress there.`;
}
window.addEventListener('message', (e) => {
  if (e.origin !== TV_ORIGIN || e.data?.app !== 'particle-detective' || e.data.kind !== 'acq') return;
  try { receive(e.data); } catch (err) { note('Particle Detective could not read this: ' + err.message); }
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
  if (it.from === 'darkfield') return `Light microscope · darkfield hyperspectral, particle on its own in glycerol on glass · ${it.ideal === false ? `exposure ${it.exp} s` : 'idealised: clean coverslip, auto-exposed'}${it.refs ? ' · with 10 nm Au and Ag reference spheres' : ''} · ${fmtT(it.t)}`;
  const bits = [MODE_NAME[it.mode] ?? it.mode, it.clarity === 'real' ? 'realistic' : it.clarity === 'edu' ? 'educational clarity' : null,
    it.fov_nm ? `field of view ${+(+it.fov_nm).toFixed(1)} nm` : null, it.kV ? `${it.kV} kV` : null, fmtT(it.t)];
  return 'TEM-view · ' + bits.filter(Boolean).join(' · ');
}
function cardsHtml(key) {
  return nbOf(key).items.map((it) => `<div class="acq" data-id="${it.id}"><div class="ah"><span>${esc(itemHead(it))}</span><button class="link" data-del="${it.id}" title="Delete">Delete</button></div>${itemSummary(it)}
    <div class="thumbs">${it.panels.map((p, i) => `<button class="th ${p.spec ? 'spec' : ''}" data-open="${it.id}:${i}" title="${esc(p.label)}"><img src="${p.th ?? p.img}" alt="${esc(p.label)}"><span>${esc(p.label)}</span></button>`).join('')}</div></div>`).join('')
    || '<p class="hint">Nothing yet.</p>';
}
function itemSummary(it) {
  const sp = it.panels.find((p) => p.spots), q = it.quant;
  let t = '';
  if (sp) t += `Diffraction spots: ${sp.spots.length ? spotGroups(sp.spots).map((x) => `${x.d.toFixed(2)} Å`).join(', ') : 'none found'}`;
  const eq = it.equant; if (eq) t += `${t ? '<br>' : ''}EELS (${eq.els.join(', ')}): ${eq.res.filter((r) => r.chosen).map((r) => `${r.el} ${r.at.toFixed(1)} ± ${r.atErr.toFixed(1)} at.%`).join(', ')}`;
  else if (it.panels.some((p) => p.eels)) t += `${t ? '<br>' : ''}EELS spectrum: open it to find the edges and quantify.`;
  if (q) t += `${t ? '<br>' : ''}EDS (${q.els.join(', ')}): ${q.res.filter((r) => r.chosen).map((r) => `${r.el} ${r.at.toFixed(1)} ± ${r.atErr.toFixed(1)} at.%`).join(', ')}`;
  else if (it.panels.some((p) => p.raw)) t += `${t ? '<br>' : ''}EDS spectrum: open it to quantify.`;
  return t ? `<p class="hint sum">${t}</p>` : '';
}
function notebookHtml(key) {
  const nb = nbOf(key), inbox = key === 'inbox';
  return `<section class="nb ${inbox ? '' : 'inacc'}" id="nb" data-key="${key}">${inbox ? '<div class="sh">Images not linked to a particle</div>' : ''}
    ${inbox ? '<p class="hint">Images taken with a field of view above 60 nm, or with no particle in the middle. Open one to move it to a particle.</p>'
      : `<textarea id="nbNote" rows="3" placeholder="Notes: what you saw, which mode, what you still want to check...">${esc(nb.note)}</textarea>`}
    <div id="nbList">${cardsHtml(key)}</div>
    ${inbox ? '' : `<div class="row"><button id="nbAdd">Add an image file</button><input type="file" id="nbFile" accept="image/*" multiple hidden></div>
    <p class="hint">Measurements from TEM-view arrive here. Open one to see it large, with the diffraction spacings or the EDS quantification. You can also drop image files here.</p>`}</section>`;
}
function wireNotebook() {
  const box = $('#nb'); if (!box) return; const key = box.dataset.key;
  $('#nbNote')?.addEventListener('input', (e) => { nbOf(key).note = e.target.value; dirty = true; paint(); const c = $('#nbCnt'); if (c) c.textContent = nbLabel(key); });
  $('#nbAdd')?.addEventListener('click', () => $('#nbFile').click());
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
  const c = $('#nbCnt'); if (c) c.textContent = nbLabel(key);
}

// --- large view
function scaleBar(p) {
  if (!p.px_nm) return '';
  const span = p.w * p.px_nm, L = niceStep(span, 5) * (niceStep(span, 5) * 2 <= span / 3 ? 2 : 1);
  return `<div class="sbar" style="width:${(100 * L) / span}%"><span>${L >= 1 ? +L.toFixed(1) + ' nm' : +(L * 10).toFixed(1) + ' Å'}</span></div>`;
}
let viewing = null; const fitted = new Map();
function openViewer(key, id, i) {
  const it = nbOf(key).items.find((x) => x.id === id); if (!it) return; const p = it.panels[i]; viewing = { key, id };
  $('#vwTitle').textContent = p.label;
  const ov = p.spots ? `<svg class="spots" viewBox="0 0 ${p.w} ${p.h}">${p.spots.map((q) => [[q.x, q.y], q.pair].filter(Boolean).map(([x, y]) => `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="${p.w / 40}"/><text x="${x + 0.5 + p.w / 30}" y="${y + 0.5 - p.w / 40}">${q.n}</text>`).join('')).join('')}</svg>` : '';
  const big = !p.spec && Math.max(p.w, p.h) > 640, tall = !p.spec && p.h > p.w;
  $('#vwBody').innerHTML = `<div class="vwscroll"><div class="vwimg ${p.spec ? 'spec' : ''}" ${tall ? `style="max-width:${Math.max(60, Math.round((520 * p.w) / p.h))}px"` : ''}><img src="${p.img}" alt="${esc(p.label)}">${scaleBar(p)}${ov}</div></div>
    ${big ? '<p class="hint"><button class="link" id="vwFull">Show every pixel</button> (scroll sideways to see the whole particle)</p>' : ''}
    ${p.res_nm ? `<p class="hint">Element map at ${p.res_nm} nm resolution, as on a conventional (not aberration-corrected) microscope: Particle Detective has blurred TEM-view's map, whose atom columns assume an aberration-corrected probe and a particle that the beam does not damage. See Help.</p>` : ''}
    ${p.spots ? spotTable(p, it) + refBox(p) : ''}${p.raw ? edsBox(it, p) : ''}${p.eels ? eelsBox(it, p) : ''}
    <p class="hint">${esc(itemHead(it))}${it.from === 'TEM-view' ? ` · stage x = ${(+it.x_nm).toFixed(1)} nm, y = ${(+it.y_nm).toFixed(1)} nm (letter ${it.L})` : ''}${p.px_nm ? ` · ${p.w} × ${p.h} pixels of ${+(p.px_nm * 10).toFixed(3)} Å` : ''}</p>
    ${it.panels.length > 1 ? `<div class="thumbs">${it.panels.map((q, j) => `<button class="th ${q.spec ? 'spec' : ''} ${j === i ? 'on' : ''}" data-j="${j}"><img src="${q.th ?? q.img}" alt=""><span>${esc(q.label)}</span></button>`).join('')}</div>` : ''}`;
  $$('#vwBody [data-j]').forEach((b) => b.addEventListener('click', () => openViewer(key, id, +b.dataset.j)));
  if (!p.spec) { // fitted to the window: shrunk step by step (as the thumbnails), so that fine lattice fringes do not turn into moiré
    const im = $('#vwBody .vwimg img'), tw = Math.round(Math.min(640, $('#vwBody').clientWidth || 640, im.closest('.vwimg').style.maxWidth ? parseFloat(im.closest('.vwimg').style.maxWidth) : 640) * (devicePixelRatio || 1)), fk = `${p.img.length}:${p.img.slice(-40)}:${tw}`, fit = fitted.get(fk);
    if (fit) im.src = fit; else if (tw < p.w) shrinkImg(p.img, tw, (tw * p.h) / p.w).then((u) => { if (!u) return; fitted.set(fk, u); if (im.isConnected && !im.closest('.vwimg').style.width) im.src = u; });
    $('#vwFull')?.addEventListener('click', () => { const v = $('#vwBody .vwimg'), on = !v.style.width; v.dataset.mw ??= v.style.maxWidth; v.style.width = on ? `${p.w}px` : ''; v.style.maxWidth = on ? 'none' : v.dataset.mw; im.src = on ? p.img : fitted.get(fk) ?? p.img; $('#vwFull').textContent = on ? 'Fit to the window' : 'Show every pixel'; });
  }
  if (p.raw) wireEds(key, it, p);
  if (p.eels) wireEels(it, p);
  if (p.spots) wireRef(p);
  $('#vwDown').href = p.img; $('#vwDown').download = `particle-detective-${key}-${p.name}-${it.t.slice(0, 19).replace(/[:T]/g, '-')}.${p.img.startsWith('data:image/png') ? 'png' : p.img.startsWith('data:image/webp') ? 'webp' : 'jpg'}`;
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
    <p class="hint">Spots are found automatically, measured from the centre of the pattern (${it.sa_nm ? `selected area ${(+it.sa_nm).toFixed(1)} nm` : 'selected area'}, ${+(p.kpp).toFixed(5)} Å⁻¹ per pixel). A single particle shows only the planes that happen to face the beam.</p>`;
}
const EDS_CHOICES = Object.keys(XRAY).filter((e) => !['Ne', 'Ar', 'Kr', 'Xe', 'Tc', 'Pm'].includes(e));
function edsBox(it, p) {
  const r = S.recs[+viewing.key], pre = it.quant?.els ?? (r?.el && passOf(+viewing.key).el ? r.el : []);
  return `<div class="eds"><p class="q"><b>Which elements are in this spectrum?</b> Tick an element to mark its X-ray lines on the spectrum, and find out by trial and error which elements explain the peaks. The carbon film (C) and the copper grid (Cu) give peaks too.</p>
    <div class="row edsrange"><span class="hint">Energy range:</span><button data-emax="4">0–4 keV</button><button data-emax="12" class="on">0–12 keV</button><button data-emax="20">0–20 keV</button><span class="sp"></span><span class="hint" id="edsAt"></span></div>
    <canvas id="edsCv" class="edscv"></canvas>
    <div class="elchips">${EDS_CHOICES.map((e) => `<label class="chip2 ${pre.includes(e) ? 'on' : ''}"><input type="checkbox" value="${e}" ${pre.includes(e) ? 'checked' : ''}>${e}</label>`).join('')}</div>
    <p class="q"><b>Quantify.</b> With the elements of the particle ticked, Particle Detective subtracts the background, fits every peak and converts the peak areas into atomic % with the k-factors of this microscope (C and Cu are always fitted, but not counted).</p>
    <div class="row"><button class="primary" id="edsGo">Quantify</button><span class="hint">Fit range 0.15–20 keV, detector resolution ${it.eds_fwhm ?? 128} eV at Mn Kα, ${it.kV ?? 200} kV.</span></div>
    <div id="edsOut">${it.quant ? edsResult(it.quant) : ''}</div></div>`;
}
function edsResult(q) {
  const ch = q.res.filter((r) => r.chosen), sup = q.res.filter((r) => !r.chosen);
  return `<table class="mine"><tr><th>Element</th><th>Line</th><th>Net counts</th><th>k-factor (to Fe Kα)</th><th>Atomic %</th></tr>
    ${ch.map((r) => `<tr><td>${r.el}</td><td>${r.line} (${r.keV} keV)</td><td>${r.net.toLocaleString()} ± ${r.err.toLocaleString()}</td><td>${r.k}</td><td><b>${r.at.toFixed(1)} ± ${r.atErr.toFixed(1)}</b></td></tr>`).join('')}
    ${sup.map((r) => `<tr class="muted"><td>${r.el}</td><td>${r.line}</td><td>${r.net.toLocaleString()} ± ${r.err.toLocaleString()}</td><td colspan="2">${r.el === 'C' ? 'carbon support film' : r.el === 'Cu' ? 'copper grid (system peak)' : ''}, not counted</td></tr>`).join('')}</table>
    <p class="hint">Goodness of fit χ²/ν = ${q.chi}${q.chi > 1.3 ? ': <b>the fit leaves peaks unexplained. Is an element missing?</b> Compare the measured spectrum (grey) with the fit (red) above.' : ' (about 1 means the chosen elements explain the spectrum). The fit is drawn in red on the spectrum above.'} Errors are one standard deviation from counting statistics. Cliff–Lorimer: C<sub>A</sub>/C<sub>B</sub> = k<sub>AB</sub> I<sub>A</sub>/I<sub>B</sub>.</p>
    ${q.plot && !q.fit ? `<img class="fitimg" src="${q.plot}" alt="Measured spectrum and fit">` : ''}`;
}
function wireEds(key, it, p) {
  let emax = 12;
  const ticked = () => $$('#vwBody .chip2 input').filter((c) => c.checked).map((c) => c.value);
  const draw = () => { const els = ticked(), q = it.quant, same = q?.fit && q.els.length === els.length && q.els.every((e) => els.includes(e)); drawEds($('#edsCv'), p.raw, p.dE, els, same ? q.fit : null, emax); };
  $$('#vwBody .chip2 input').forEach((c) => c.addEventListener('change', () => { c.parentElement.classList.toggle('on', c.checked); draw(); }));
  $$('#vwBody [data-emax]').forEach((b) => b.addEventListener('click', () => { emax = +b.dataset.emax; $$('#vwBody [data-emax]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  $('#edsCv').addEventListener('mousemove', (e) => { const g = $('#edsCv').geo; if (!g) return; const r = e.target.getBoundingClientRect(), E = ((e.clientX - r.left) / r.width * g.W - g.L) / (g.W - g.L - g.R) * g.emax; $('#edsAt').textContent = E > 0 && E < g.emax ? `${E.toFixed(2)} keV` : ''; });
  $('#edsCv').addEventListener('mouseleave', () => { $('#edsAt').textContent = ''; });
  draw();
  $('#edsGo').onclick = () => {
    const els = $$('#vwBody .chip2 input').filter((c) => c.checked).map((c) => c.value);
    if (!els.length) { $('#edsOut').innerHTML = '<p class="hint">Tick at least one element.</p>'; return; }
    const q = quantify(p.raw, els, { dE: p.dE, kV: it.kV ?? 200, fwhm: it.eds_fwhm ?? 128 });
    it.quant = { els, chi: q.chi, res: q.res.map(({ c, cs, ...r }) => r), fit: q.fit.map((v) => Math.round(v)) };
    dirty = true; $('#edsOut').innerHTML = edsResult(it.quant); refreshNotebook(); draw();
  };
}

// --- EELS: edges of the ticked elements, and a fit of the background and the edges
function eelsBox(it, p) {
  const r = S.recs[+viewing.key], pre = it.equant?.els ?? (r?.el && passOf(+viewing.key).el ? r.el.filter((e) => EELS_ELS.includes(e)) : []), E1 = p.E0 + p.dEv * (p.eels.length - 1);
  return `<div class="eds"><p class="q"><b>Which elements are in this spectrum?</b> Above a steeply falling background, each element gives an <b>edge</b>: a step up where the beam electrons start to ionize its atoms, followed by a slow fall. Tick an element to mark its edges, and find out by trial and error which elements explain every edge. The carbon film gives the C K edge.</p>
    <div class="row edsrange"><span class="hint">Energy range:</span><button data-er="100,1000" class="on">100–1000 eV</button><button data-er="${Math.round(p.E0)},${Math.round(E1)}">${Math.round(p.E0)}–${Math.round(E1)} eV</button><span class="sp"></span><label class="hint"><input type="checkbox" id="eelsLog" checked> logarithmic counts</label><span class="hint" id="edsAt"></span></div>
    <canvas id="eelsCv" class="edscv"></canvas>
    <div class="elchips">${EELS_ELS.map((e) => `<label class="chip2 ${pre.includes(e) ? 'on' : ''}"><input type="checkbox" value="${e}" ${pre.includes(e) ? 'checked' : ''}>${e}</label>`).join('')}</div>
    <p class="hint">Only these elements have edges in TEM-view's EELS model. Others (for example Zn, Se, Cd, Ce, Pt) give no edge here: find them with EDS. Au and Pb edges lie above ${Math.round(E1)} eV.</p>
    <p class="q"><b>Quantify.</b> With the elements of the particle ticked, Particle Detective fits the background (a power law) together with the edges and converts the edge strengths into atomic % with the cross-sections of this microscope (C is always fitted, but not counted).</p>
    <div class="row"><button class="primary" id="eelsGo">Quantify</button><span class="hint">Fit range ${Math.max(105, Math.round(p.E0 + 5))}–${Math.round(E1)} eV, ${it.kV ?? 200} kV, collection angle ${it.beta ?? 20} mrad.</span></div>
    <div id="eelsOut">${it.equant ? eelsResult(it.equant) : ''}</div></div>`;
}
function eelsResult(q) {
  const ch = q.res.filter((r) => r.chosen), sup = q.res.filter((r) => !r.chosen);
  return `<table class="mine"><tr><th>Element</th><th>Edges</th><th>Edge counts</th><th>Atomic %</th></tr>
    ${ch.map((r) => `<tr><td>${r.el}</td><td>${r.edges}</td><td>${r.counts.toLocaleString()} ± ${r.cErr.toLocaleString()}</td><td><b>${r.at.toFixed(1)} ± ${r.atErr.toFixed(1)}</b></td></tr>`).join('')}
    ${sup.map((r) => `<tr class="muted"><td>${r.el}</td><td>${r.edges}</td><td>${r.counts.toLocaleString()} ± ${r.cErr.toLocaleString()}</td><td>carbon support film, not counted</td></tr>`).join('')}</table>
    <p class="hint">Goodness of fit χ²/ν = ${q.chi}${q.chi > 1.5 ? ': <b>the fit leaves edges unexplained. Is an element missing?</b> Compare the measured spectrum (grey) with the fit (red) above.' : ' (about 1 or less means the chosen elements explain the spectrum; a weak edge can be missing without raising it much, so check every marked edge by eye).'} Background exponent r = ${q.r} (dashed blue). Errors are one standard deviation from counting statistics; edges that overlap, or that are weak on a steep background, have large errors. Atomic ratio: N<sub>A</sub>/N<sub>B</sub> = (I<sub>A</sub>/σ<sub>A</sub>) / (I<sub>B</sub>/σ<sub>B</sub>), with the cross-sections σ for this collection angle and beam energy.</p>`;
}
function wireEels(it, p) {
  let er = [100, 1000];
  const ticked = () => $$('#vwBody .chip2 input').filter((c) => c.checked).map((c) => c.value);
  const draw = () => { const els = ticked(), q = it.equant, same = q?.fit && q.els.length === els.length && q.els.every((e) => els.includes(e)); drawEels($('#eelsCv'), p, els, same ? q : null, er, $('#eelsLog').checked); };
  $$('#vwBody .chip2 input').forEach((c) => c.addEventListener('change', () => { c.parentElement.classList.toggle('on', c.checked); draw(); }));
  $$('#vwBody [data-er]').forEach((b) => b.addEventListener('click', () => { er = b.dataset.er.split(',').map(Number); $$('#vwBody [data-er]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  $('#eelsLog').addEventListener('change', draw);
  $('#eelsCv').addEventListener('mousemove', (e) => { const g = $('#eelsCv').geo; if (!g) return; const r = e.target.getBoundingClientRect(), E = g.a + (((e.clientX - r.left) / r.width) * g.W - g.L) / (g.W - g.L - g.R) * (g.b - g.a); $('#edsAt').textContent = E > g.a && E < g.b ? `${E.toFixed(0)} eV` : ''; });
  $('#eelsCv').addEventListener('mouseleave', () => { $('#edsAt').textContent = ''; });
  draw();
  $('#eelsGo').onclick = () => {
    const els = ticked();
    if (!els.length) { $('#eelsOut').innerHTML = '<p class="hint">Tick at least one element.</p>'; return; }
    const q = quantifyEels(p.eels, els, { E0: p.E0, dE: p.dEv, kV: it.kV ?? 200, beta: it.beta ?? 20, res: it.zlp ?? 0.7 });
    it.equant = { els, chi: q.chi, r: q.r, res: q.res.map(({ c, cs, ...r }) => r), fit: q.fit, bg: q.bg };
    dirty = true; $('#eelsOut').innerHTML = eelsResult(it.equant); refreshNotebook(); draw();
  };
}
function drawEels(cv, p, els, q, [ea, eb], log) {
  const W = 680, H = 300, L = 58, R = 12, T = 34, B = 40, dpr = 2; cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d'); c.scale(dpr, dpr); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const raw = p.eels, n = raw.length, Ei = (i) => p.E0 + i * p.dEv, a = Math.max(ea, p.E0), b = Math.min(eb, Ei(n - 1));
  const i0 = Math.max(0, Math.ceil((a - p.E0) / p.dEv)), i1 = Math.min(n - 1, Math.floor((b - p.E0) / p.dEv));
  let ym = 1, yl = Infinity; for (let i = i0; i <= i1; i++) { ym = Math.max(ym, raw[i]); if (raw[i] > 0) yl = Math.min(yl, raw[i]); }
  yl = Math.max(0.5, Math.min(yl, ym / 10));
  const X = (e) => L + ((e - a) / (b - a)) * (W - L - R), Y = (y) => H - B - (log ? Math.log(Math.max(y, yl) / yl) / Math.log(ym / yl) : y / ym) * (H - T - B);
  c.strokeStyle = '#999'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, T); c.lineTo(L, H - B); c.lineTo(W - R, H - B); c.stroke();
  c.fillStyle = '#333'; c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
  const st = niceStep(b - a, 8);
  for (let e = Math.ceil(a / st) * st; e <= b + 1e-9; e += st) { c.beginPath(); c.moveTo(X(e), H - B); c.lineTo(X(e), H - B + 4); c.stroke(); c.fillText(String(Math.round(e)), X(e), H - B + 16); }
  c.fillText('Energy loss (eV)', (L + W - R) / 2, H - 6);
  c.save(); c.translate(14, (T + H - B) / 2); c.rotate(-Math.PI / 2); c.fillText(log ? 'Counts (logarithmic scale)' : 'Counts', 0, 0); c.restore();
  const line = (arr, col, lw, dash) => { c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(dash ?? []); c.beginPath(); for (let i = i0; i <= i1; i++) { const px = X(Ei(i)), py = Y(arr[i]); i === i0 ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke(); c.setLineDash([]); };
  line(raw, q ? '#9aa3ad' : '#1c2430', 1);
  if (q) { line(q.bg, '#1f5fbf', 1.2, [5, 4]); line(q.fit, '#c0392b', 1.4); }
  const marks = [];
  els.forEach((el, k) => { for (const e of EELS_EDGES) if (e.el === el && e.E > a && e.E < b) marks.push({ txt: `${el} ${e.name}`, E: e.E, col: LINE_COL[k % LINE_COL.length] }); });
  marks.sort((u, v) => u.E - v.E);
  const lastX = [-1e9, -1e9, -1e9]; c.font = '11px system-ui,sans-serif';
  for (const m of marks) {
    const x = X(m.E); c.strokeStyle = m.col; c.setLineDash([4, 3]); c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, T - 2); c.lineTo(x, H - B); c.stroke(); c.setLineDash([]);
    const tw = c.measureText(m.txt).width; let row = lastX.findIndex((lx) => x - tw / 2 > lx + 3); if (row < 0) row = lastX.indexOf(Math.min(...lastX));
    lastX[row] = x + tw / 2; c.fillStyle = m.col; c.fillText(m.txt, x, 11 + row * 11);
  }
  if (q) { c.textAlign = 'right'; c.fillStyle = '#9aa3ad'; c.fillText('measured', W - 110, T + 10); c.fillStyle = '#1f5fbf'; c.fillText('background', W - 46, T + 10); c.fillStyle = '#c0392b'; c.fillText('fit', W - 16, T + 10); }
  cv.geo = { W, L, R, a, b };
}

// --- EDS spectrum with the X-ray lines of the ticked elements (and the fit, once quantified)
const LINE_COL = ['#c0392b', '#1f5fbf', '#1d7a46', '#8e44ad', '#d35400', '#16a085', '#b7950b', '#7f8c8d'];
function drawEds(cv, raw, dE, els, fit, emax = 12) {
  const W = 680, H = 300, L = 52, R = 12, T = 34, B = 40, dpr = 2; cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d'); c.scale(dpr, dpr); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const n = Math.min(raw.length, Math.round(emax / dE)), i0 = Math.round(0.15 / dE);
  let ym = 1; for (let i = i0; i < n; i++) ym = Math.max(ym, raw[i], fit ? fit[i] : 0);
  const X = (e) => L + (e / emax) * (W - L - R), Y = (y) => H - B - (Math.sqrt(Math.max(0, y)) / Math.sqrt(ym)) * (H - T - B);
  c.strokeStyle = '#999'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, T); c.lineTo(L, H - B); c.lineTo(W - R, H - B); c.stroke();
  c.fillStyle = '#333'; c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
  const st = emax <= 4 ? 0.5 : emax <= 12 ? 1 : 2;
  for (let e = 0; e <= emax + 1e-9; e += st) { c.beginPath(); c.moveTo(X(e), H - B); c.lineTo(X(e), H - B + 4); c.stroke(); c.fillText(String(e), X(e), H - B + 16); }
  c.fillText('Energy (keV)', (L + W - R) / 2, H - 6);
  c.save(); c.translate(14, (T + H - B) / 2); c.rotate(-Math.PI / 2); c.fillText('Counts (square-root scale)', 0, 0); c.restore();
  const line = (arr, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (let i = i0; i < n; i++) { const px = X((i + 0.5) * dE), py = Y(arr[i]); i === i0 ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke(); };
  line(raw, fit ? '#9aa3ad' : '#1c2430', 1);
  if (fit) line(fit, '#c0392b', 1.4);
  // element markers: one colour per element, labels staggered in three rows
  const marks = [];
  els.forEach((el, k) => { for (const [nm, E, w] of XRAY[el] ?? []) if (w >= 0.08 && E > 0.1 && E < emax) marks.push({ el, nm, E, w, col: LINE_COL[k % LINE_COL.length] }); });
  marks.sort((a, b) => a.E - b.E);
  const lastX = [-1e9, -1e9, -1e9];
  c.font = '11px system-ui,sans-serif'; c.textAlign = 'center';
  for (const m of marks) {
    const x = X(m.E); c.strokeStyle = m.col; c.globalAlpha = 0.35 + 0.65 * Math.min(1, m.w); c.setLineDash([4, 3]); c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, T - 2); c.lineTo(x, H - B); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    const txt = `${m.el} ${m.nm}`, tw = c.measureText(txt).width;
    let row = lastX.findIndex((lx) => x - tw / 2 > lx + 3); if (row < 0) row = lastX.indexOf(Math.min(...lastX));
    lastX[row] = x + tw / 2; c.fillStyle = m.col; c.fillText(txt, x, 11 + row * 11);
  }
  if (fit) { c.textAlign = 'right'; c.fillStyle = '#9aa3ad'; c.fillText('measured', W - 60, H - B - 8); c.fillStyle = '#c0392b'; c.fillText('fit', W - 20, H - B - 8); }
  cv.geo = { W, L, R, emax };
}

// --- diffraction: known materials, filtered with a periodic table, spacings that match a measured spot marked
let refEls = new Set();
const REF_ELS = new Set(REF.flatMap((r) => r.els));
const fsub = (f) => f.replace(/(\d+)/g, '<sub>$1</sub>');
function refPt() {
  let h = '';
  for (let z = 1; z <= 118; z++) {
    const [r, c] = ptPos(z), s = SYM[z - 1], on = REF_ELS.has(s);
    if (r >= 9 && !on && !['La', 'Ce', 'Pr'].includes(s) && z > 71) continue;
    h += `<div class="el ${refEls.has(s) ? 'on' : ''} ${on ? '' : 'off'}" ${on ? `data-r="${s}"` : ''} style="grid-row:${r + (r >= 9 ? 1 : 0)};grid-column:${c}" title="${s}"><small>${z}</small>${s}</div>`;
  }
  return h;
}
function refTable(p) {
  const meas = p ? spotGroups(p.spots).map((g) => g.d) : [], tol = 0.02;
  let rows = REF.map((r, i) => {
    const hit = meas.filter((d) => r.r.some(([rd]) => Math.abs(rd / d - 1) <= tol));
    return { r, i, hit: hit.length };
  }).filter(({ r }) => !refEls.size || r.els.every((e) => refEls.has(e)));
  if (meas.length) rows.sort((a, b) => b.hit - a.hit || a.i - b.i);
  if (!rows.length) return '<p class="hint">No material in the list is made only of the chosen elements.</p>';
  return `<table class="mine ref"><tr><th>Material</th><th>Structure</th>${meas.length ? '<th>Fits</th>' : ''}<th>d (Å) and (hkl); bold: strong, grey: weak</th></tr>${rows.map(({ r, hit }) => `<tr><td><b>${fsub(r.f)}</b><br><span class="hint">${r.name}</span></td><td>${r.st}${r.lat ? `<br><span class="hint">${r.lat}</span>` : ''}</td>${meas.length ? `<td>${hit} of ${meas.length}</td>` : ''}<td class="refl">${r.r.length ? r.r.map(([d, hkl, I]) => `<span class="${I >= 30 ? 'st' : I < 5 ? 'wk' : ''} ${meas.some((m) => Math.abs(d / m - 1) <= tol) ? 'hit' : ''}">${d.toFixed(d >= 2 ? 2 : 3)} (${hkl})</span>`).join(' ') : ''}${r.note ? `<br><span class="hint">${r.note}</span>` : ''}</td></tr>`).join('')}</table>`;
}
function refBox(p) {
  return `<div class="refbox"><p class="q"><b>Compare with known materials.</b> Click the elements you found (for example with EDS) to list only materials made of them; click again to remove one. Spacings within 2 % of a measured spot are <span class="hit">marked</span>${p?.spots.length ? ', and the materials with most matches come first' : ''}.</p>
    <div class="pt-table refpt" id="refPt">${refPt()}</div>
    <div class="row"><span id="refSel">${refEls.size ? 'Showing materials made only of ' + enOrder(refEls).join(', ') : 'Showing all materials'}</span><span class="sp"></span><button id="refAll">Show all</button></div>
    <div id="refList">${refTable(p)}</div>
    <p class="hint">Spacings for single crystals (kinematic intensities, d ≥ 1.0 Å). Some materials are almost indistinguishable by diffraction (CeO<sub>2</sub> and ZnS; Fe<sub>3</sub>O<sub>4</sub>, γ-Fe<sub>2</sub>O<sub>3</sub> and CoFe<sub>2</sub>O<sub>4</sub>; Au and Ag): then the composition from EDS decides. Measured spacings agree with these values to about 1–2 %.</p></div>`;
}
function wireRef(p) {
  const upd = () => { $('#refPt').innerHTML = refPt(); $('#refList').innerHTML = refTable(p); $('#refSel').textContent = refEls.size ? 'Showing materials made only of ' + enOrder(refEls).join(', ') : 'Showing all materials'; wire1(); };
  const wire1 = () => $$('#refPt [data-r]').forEach((e) => e.addEventListener('click', () => { const s = e.dataset.r; refEls.has(s) ? refEls.delete(s) : refEls.add(s); upd(); }));
  $('#refAll').onclick = () => { refEls = new Set(); upd(); };
  wire1();
}
