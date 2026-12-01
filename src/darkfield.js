// --- Non-TEM measurements: hyperspectral darkfield light microscopy of the selected particle, ON ITS OWN (not in the
// logo), in glycerol (n 1.473) on a glass coverslip: oil darkfield condenser NA 1.20-1.40, objective NA 0.90, 3200 K
// halogen lamp, push-broom hyperspectral camera 400-1000 nm in 5 nm bands, 65 nm pixels at the specimen.
// The scattering spectra come from a coupled-dipole model of each particle (tools: darkfield data, see Help); the image of
// each wavelength is the vector point-spread function of the particle's dipole through the objective. Realistic detection:
// photon noise, read noise, a background from the coverslip and glycerol, and dust. Particles below ~20 nm (gold
// equivalent) are hidden in that background, as in a real darkfield microscope.
const DFX = { npx: 48, px: 65, n: 1.473, read: 6, exps: [0.05, 0.25, 1, 4, 16], exp: 0.25 };
let DFD = null, dfCur = null;
async function dfData() {
  if (DFD) return DFD;
  const r = await fetch(`darkfield.json?v=${XYZ_VER}`); if (!r.ok) throw new Error('the darkfield data could not be loaded');
  const d = await r.json(), b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  d.S = new Float32Array(b(d.S).buffer); d.C = new Int8Array(b(d.C).buffer);
  d.lam = Array.from({ length: d.nl }, (_, i) => d.lam0 + i * d.dl);
  const planck = (l) => { l *= 1e-9; return 1 / (l ** 5 * (Math.exp(1.4388e-2 / (l * 3200)) - 1)); };
  const pm = Math.max(...d.lam.map(planck));
  d.lamp = d.lam.map((l) => planck(l) / pm);
  d.qe = d.lam.map((l) => 0.65 * Math.exp(-(((l - 620) / 330) ** 2)));       // silicon camera
  // the point-spread function of an isotropic in-plane dipole: fraction of the light in the brightest pixel
  const iRef = d.sref.indexOf(Math.max(...d.sref)), ps = dfPsf(d, d.lam[iRef], [0.5, 0.5, 0, 0, 0, 0], 0, 0);
  d.fpk = ps.peak;
  // calibration: a 40 nm Au sphere gives 3000 electrons in its brightest pixel and band in 0.25 s
  d.F0 = 3000 / (0.25 * d.sref[iRef] * d.fpk * d.lamp[iRef] * d.qe[iRef]);
  // coverslip + glycerol background (Rayleigh-like) per pixel: as bright as the brightest pixel of a 20 nm Au sphere
  d.bg = d.lam.map((l) => (d.sref[iRef] / 64) * d.fpk * (550 / l) ** 4);
  // colour (CIE 1931 fit, white-balanced to the lamp)
  const g = (x, m, a, c) => Math.exp(-0.5 * ((x - m) / (x < m ? a : c)) ** 2);
  d.cmf = d.lam.map((l) => [1.056 * g(l, 599.8, 37.9, 31) + 0.362 * g(l, 442, 16, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2), 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1), 1.217 * g(l, 437, 11.8, 36) + 0.681 * g(l, 459, 26, 13.8)]);
  const w = [0, 1, 2].map((c) => d.lam.reduce((s, _, i) => s + d.lamp[i] * d.cmf[i][c], 0));
  const BR = [[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]], M = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
  const mv = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const inv = (m) => { const [[a, b, c], [e, f, g2], [h, i, j]] = m, D = a * (f * j - g2 * i) - b * (e * j - g2 * h) + c * (e * i - f * h); return [[(f * j - g2 * i) / D, (c * i - b * j) / D, (b * g2 - c * f) / D], [(g2 * h - e * j) / D, (a * j - c * h) / D, (c * e - a * g2) / D], [(e * i - f * h) / D, (b * h - a * i) / D, (a * f - b * e) / D]]; };
  const s1 = mv(BR, [0.95047, 1, 1.08883]), s2 = mv(BR, w.map((x) => x / w[1]));
  d.rgbM = mm(M, mm(inv(BR), mm([[s1[0] / s2[0], 0, 0], [0, s1[1] / s2[1], 0], [0, 0, s1[2] / s2[2]]], BR))).map((r) => r.map((x) => x / w[1]));
  DFD = d; return d;
}
// image of one dipole (coherency c = xx, yy, zz, Re xy, Im xz, Im yz) at wavelength lam, centred at (x0, y0) nm
function dfPsf(d, lam, c, x0, y0) {
  const n = DFX.npx, out = new Float32Array(n * n), k = (2 * Math.PI * DFX.n) / lam; let sum = 0, peak = 0;
  const tab = (A, u) => { const t = u / d.du, i = Math.floor(t); if (i >= A.length - 1) return 0; return A[i] + (A[i + 1] - A[i]) * (t - i); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i - n / 2 + 0.5) * DFX.px - x0, y = (j - n / 2 + 0.5) * DFX.px - y0, r = Math.hypot(x, y), u = k * r, ps = Math.atan2(y, x);
    const a0 = tab(d.A0, u), a1 = tab(d.A1, u), a2 = tab(d.A2, u), c2 = Math.cos(2 * ps), s2 = Math.sin(2 * ps), cp = Math.cos(ps), sp = Math.sin(ps);
    const gx = [a0 + a2 * c2, a2 * s2], gy = [a2 * s2, a0 - a2 * c2];
    let v = c[0] * (gx[0] ** 2 + gx[1] ** 2) + c[1] * (gy[0] ** 2 + gy[1] ** 2) + c[2] * a1 * a1 + 2 * c[3] * (gx[0] * gy[0] + gx[1] * gy[1])
      - 2 * c[4] * a1 * (gx[0] * cp + gx[1] * sp) - 2 * c[5] * a1 * (gy[0] * cp + gy[1] * sp);
    v = Math.max(0, v); out[j * n + i] = v; sum += v;
  }
  for (let i = 0; i < out.length; i++) { out[i] /= sum || 1; peak = Math.max(peak, out[i]); }
  return { img: out, peak };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());
// record the hyperspectral cube: counts per pixel and band, then corrected with the white reference (counts / lamp)
async function dfRecord(no, exp, ideal) {
  const d = await dfData(), row = d.rows[no]; if (row == null) throw new Error(`no darkfield data for particle ${no}`);
  const n = DFX.npx, N = n * n, nl = d.nl, cube = new Float32Array(nl * N);
  // what lies around the particle on the coverslip: the same for every recording of this particle
  const R = rng(no * 7919 + 13), rough = new Float32Array(N);
  for (let b = 0; b < 40; b++) { const x = R() * n, y = R() * n, a = gauss(R) * 0.06, s = 2 + R() * 4; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) rough[j * n + i] += a * Math.exp(-((i - x) ** 2 + (j - y) ** 2) / (2 * s * s)); }
  const dust = []; for (let q = 0; q < 4 + Math.floor(R() * 6); q++) { let x, y; do { x = (R() - 0.5) * n * DFX.px * 0.95; y = (R() - 0.5) * n * DFX.px * 0.95; } while (Math.hypot(x, y) < 600); dust.push({ x, y, s: Math.exp(gauss(R) * 1.2) * 0.6 }); }
  const iso = [0.5, 0.5, 0, 0, 0, 0];
  // idealised (as in textbook figures): a perfectly clean coverslip, no background and no dust, and the exposure set so
  // that the particle's brightest pixel and band get 3000 electrons, however faint the particle is
  let auto = 1;
  if (ideal) {
    dust.length = 0; rough.fill(0); let m = 0;
    for (let l = 0; l < nl; l += 4) { const o = (row * nl + l) * 6, c = [0, 1, 2, 3, 4, 5].map((t) => d.C[o + t] / 127); m = Math.max(m, d.F0 * d.lamp[l] * d.qe[l] * exp * d.S[row * nl + l] * dfPsf(d, d.lam[l], c, 0, 0).peak); }
    auto = 3000 / (m || 1);
  }
  for (let l = 0; l < nl; l++) {
    const lam = d.lam[l], K = d.F0 * d.lamp[l] * d.qe[l] * exp * auto, o = (row * nl + l) * 6, c = [0, 1, 2, 3, 4, 5].map((t) => d.C[o + t] / 127);
    const P = dfPsf(d, lam, c, 0, 0).img, S = d.S[row * nl + l], bg = ideal ? 0 : d.bg[l];
    const dimg = new Float32Array(N);
    for (const q of dust) { const p = dfPsf(d, lam, iso, q.x, q.y).img, sd = q.s * bg / d.fpk; for (let i = 0; i < N; i++) dimg[i] += sd * p[i]; }
    for (let i = 0; i < N; i++) {
      const e = K * (S * P[i] + bg * (1 + rough[i]) + dimg[i]);
      cube[l * N + i] = (poisson(e) + DFX.read * gauss(Math.random)) / K;
    }
  }
  return { no, exp, ideal, cube, n, nl, lam: d.lam, t: new Date().toISOString() };
}
function dfImage(rec) {
  const d = DFD, n = rec.n, N = n * n, rgb = new Float32Array(N * 3), Y = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let X = 0, Yv = 0, Z = 0;
    for (let l = 0; l < rec.nl; l++) { const v = rec.cube[l * N + i] * d.lamp[l], m = d.cmf[l]; X += v * m[0]; Yv += v * m[1]; Z += v * m[2]; }
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = d.rgbM[c][0] * X + d.rgbM[c][1] * Yv + d.rgbM[c][2] * Z;
    Y[i] = Yv;
  }
  const Ys = [...Y].sort((a, b) => a - b), hi = Ys[Math.floor(N * 0.998)] || 1, lo = Math.min(0.85 * Ys[N >> 1], 0.5 * hi); // display: black level just below the background, white at the brightest spots
  const cv = document.createElement('canvas'); cv.width = n; cv.height = n; const cx = cv.getContext('2d'), im = cx.createImageData(n, n);
  const gm = (x) => { x = Math.min(1, Math.max(0, x)); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); };
  for (let i = 0; i < N; i++) { const f = Math.max(0, Y[i] - lo) / (hi - lo) / (Y[i] || 1); for (let c = 0; c < 3; c++) im.data[i * 4 + c] = gm(rgb[i * 3 + c] * f); im.data[i * 4 + 3] = 255; }
  cx.putImageData(im, 0, 0); return cv;
}
function dfSpec(rec, x, y, avg) {
  const n = rec.n, N = n * n, out = new Float32Array(rec.nl), bg = new Float32Array(rec.nl), r = avg ? 1 : 0;
  const border = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i < 3 || j < 3 || i >= n - 3 || j >= n - 3) border.push(j * n + i);
  for (let l = 0; l < rec.nl; l++) {
    let s = 0, m = 0; for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (i >= 0 && j >= 0 && i < n && j < n) { s += rec.cube[l * N + j * n + i]; m++; }
    out[l] = s / m; const b = border.map((k) => rec.cube[l * N + k]).sort((a, c) => a - c); bg[l] = b[b.length >> 1];
  }
  return { v: out, bg };
}
function dfPlot(sp, sub, title) {
  const W = 640, H = 260, L = 58, R = 12, T = 24, B = 36, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const lam = DFD.lam, v = sub ? sp.v.map((y, i) => y - sp.bg[i]) : sp.v, all = sub ? v : [...v, ...sp.bg];
  let lo = Math.min(0, ...all), hi = Math.max(...all); if (hi <= lo) hi = lo + 1; hi += (hi - lo) * 0.05;
  const ex = Math.floor(Math.log10(Math.max(Math.abs(lo), hi))), sc = ex < -2 || ex > 3 ? 10 ** -ex : 1, sup = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }, unitTxt = sc === 1 ? '' : ` (× 10${String(ex).split('').map((ch) => sup[ch]).join('')})`;
  const X = (l) => L + ((l - 400) / 600) * (W - L - R), Yp = (y) => H - B - ((y - lo) / (hi - lo)) * (H - T - B);
  c.strokeStyle = '#999'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, T); c.lineTo(L, H - B); c.lineTo(W - R, H - B); c.stroke();
  if (lo < 0) { c.strokeStyle = '#ddd'; c.beginPath(); c.moveTo(L, Yp(0)); c.lineTo(W - R, Yp(0)); c.stroke(); }
  c.fillStyle = '#333'; c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
  for (let l = 400; l <= 1000; l += 100) { c.strokeStyle = '#999'; c.beginPath(); c.moveTo(X(l), H - B); c.lineTo(X(l), H - B + 4); c.stroke(); c.fillText(l, X(l), H - B + 16); }
  c.fillText('Wavelength (nm)', (L + W - R) / 2, H - 4); c.textAlign = 'left'; c.fillText(title, L + 4, 14);
  c.save(); c.translate(14, (T + H - B) / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText((sub ? 'Scattering minus background' : 'Scattering (white-ref. corrected)') + unitTxt, 0, 0); c.restore();
  const st = niceStep(hi - lo, 5); c.textAlign = 'right';
  for (let y = Math.ceil(lo / st) * st; y <= hi; y += st) c.fillText(+(y * sc).toPrecision(3) + '', L - 4, Yp(y) + 4);
  const line = (a, col, dash) => { c.strokeStyle = col; c.setLineDash(dash); c.lineWidth = 1.3; c.beginPath(); a.forEach((y, i) => (i ? c.lineTo(X(lam[i]), Yp(y)) : c.moveTo(X(lam[i]), Yp(y)))); c.stroke(); c.setLineDash([]); };
  if (!sub) line(sp.bg, '#7a8796', [5, 4]);
  line(v, '#1c2430', []);
  return cv;
}
function dfOpen(no) {
  $('#dfTitle').textContent = `Darkfield hyperspectral image: particle ${no} on its own`;
  $('#dfModal').hidden = false; $('#dfMsg').textContent = ''; dfCur = null;
  $('#dfExp').innerHTML = DFX.exps.map((e) => `<option value="${e}" ${e === DFX.exp ? 'selected' : ''}>${e} s</option>`).join('');
  $('#dfView').innerHTML = '<p class="hint">Press <b>Record</b>.</p>'; $('#dfSpecBox').innerHTML = ''; $('#dfAdd').disabled = true;
  $('#dfRec').onclick = async () => {
    DFX.exp = +$('#dfExp').value; $('#dfMsg').textContent = 'Scanning the spectrometer slit across the field of view...'; $('#dfRec').disabled = true;
    try {
      await new Promise((r) => setTimeout(r, 30)); DFX.ideal = $('#dfIdeal').checked; dfCur = await dfRecord(no, DFX.exp, DFX.ideal); dfCur.cv = dfImage(dfCur); dfCur.pt = null;
      dfShow(); $('#dfMsg').textContent = 'Click a point in the image to see the spectrum of the light it scatters.'; $('#dfAdd').disabled = false;
    } catch (e) { $('#dfMsg').textContent = 'Could not record: ' + e.message; }
    $('#dfRec').disabled = false;
  };
  $('#dfAdd').onclick = () => dfToNotebook();
}
function dfShow() {
  const r = dfCur, n = r.n, sz = 384, um = 1000 / DFX.px;
  $('#dfView').innerHTML = `<div class="dfimg" style="width:${sz}px;height:${sz}px"><canvas width="${sz}" height="${sz}"></canvas><div class="sbar" style="width:${(100 * um) / n}%"><span>1 µm</span></div></div>`;
  const cv = $('#dfView canvas'), c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(r.cv, 0, 0, sz, sz);
  const mark = () => {
    c.drawImage(r.cv, 0, 0, sz, sz); const k = sz / n;
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; const m = sz / 2; c.beginPath(); c.moveTo(m - 14, m); c.lineTo(m - 6, m); c.moveTo(m + 6, m); c.lineTo(m + 14, m); c.moveTo(m, m - 14); c.lineTo(m, m - 6); c.moveTo(m, m + 6); c.lineTo(m, m + 14); c.stroke();
    if (r.pt) { c.strokeStyle = '#ff3b30'; c.lineWidth = 2; const a = $('#dfAvg')?.checked ? 1 : 0; c.strokeRect((r.pt[0] - a) * k, (r.pt[1] - a) * k, (2 * a + 1) * k, (2 * a + 1) * k); }
  };
  mark();
  cv.onclick = (e) => { const b = cv.getBoundingClientRect(); r.pt = [Math.floor(((e.clientX - b.left) / b.width) * n), Math.floor(((e.clientY - b.top) / b.height) * n)]; mark(); dfSpecShow(); };
  r.mark = mark;
  $('#dfSpecBox').innerHTML = '<p class="hint">The particle is in the middle (white cross). Click a point to see its spectrum.</p>';
}
function dfSpecShow() {
  const r = dfCur; if (!r?.pt) return;
  const avg = $('#dfAvg')?.checked ?? true, sub = $('#dfSub')?.checked ?? false, sp = dfSpec(r, r.pt[0], r.pt[1], avg);
  const x = ((r.pt[0] - r.n / 2 + 0.5) * DFX.px) / 1000, y = ((r.pt[1] - r.n / 2 + 0.5) * DFX.px) / 1000;
  r.title = `${avg ? '3 × 3 pixels' : '1 pixel'} at x = ${x.toFixed(2)} µm, y = ${y.toFixed(2)} µm from the middle, ${r.ideal ? 'idealised (clean coverslip, auto-exposed)' : `exposure ${r.exp} s`}`;
  r.sp = sp; r.plot = dfPlot(sp, sub, r.title);
  $('#dfSpecBox').innerHTML = `<div class="dfspec"></div><div class="row"><label class="multi"><input type="checkbox" id="dfAvg" ${avg ? 'checked' : ''}> Average 3 × 3 pixels</label><label class="multi"><input type="checkbox" id="dfSub" ${sub ? 'checked' : ''}> Subtract the background</label></div>
    <p class="hint">Black: the light scattered at the point you clicked, divided by the lamp spectrum (white reference). Dashed: the background, taken from the edges of the image. A particle shows up as the difference between the two.</p>`;
  $('#dfSpecBox .dfspec').appendChild(r.plot);
  $('#dfAvg').onchange = () => { r.mark(); dfSpecShow(); }; $('#dfSub').onchange = dfSpecShow;
}
async function dfToNotebook() {
  const r = dfCur; if (!r) return;
  const big = document.createElement('canvas'); big.width = big.height = r.n * 4; const c = big.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(r.cv, 0, 0, big.width, big.height);
  const panels = [{ name: 'darkfield', label: 'Darkfield image (true colour)', img: encode(big, 0.92), w: big.width, h: big.height, px_nm: DFX.px / 4 }];
  if (r.plot) panels.push({ name: 'dfspectrum', label: 'Darkfield spectrum', img: r.plot.toDataURL('image/png'), w: 640, h: 260, spec: true, dfspec: Array.from(r.sp.v, (y) => +y.toPrecision(4)), dfbg: Array.from(r.sp.bg, (y) => +y.toPrecision(4)), lam0: DFD.lam0, dl: DFD.dl, where: r.title });
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: new Date().toISOString(), from: 'darkfield', mode: 'dfhs', exp: r.exp, ideal: !!r.ideal, panels };
  nbOf(r.no).items.push(item); dirty = true; paint(); refreshNotebook();
  Promise.all(panels.map(async (p) => { if (!p.spec) { const t = await thumbOf(p); if (t) p.th = t; } })).then(() => { dirty = true; refreshNotebook(); });
  $('#dfMsg').textContent = `Added to the notebook of particle ${r.no}${r.plot ? ' (image and spectrum)' : ' (image; click a point to add a spectrum too)'}. Remember to Save.`;
}
$('#dfClose').onclick = () => { $('#dfModal').hidden = true; };
