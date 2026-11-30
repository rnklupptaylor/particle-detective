
// ------------------------------------------------------------------ analysis of data from TEM-view: diffraction spots, EDS quantification
// X-ray lines (keV) of TEM-view's own model: [line, energy, weight within the family, per-atom yield]. Elements without
// tabulated lines get TEM-view's Moseley estimates. In TEM-view a line's peak area is atoms x yield x weight x detector
// efficiency (no absorption), so a fit with these line shapes and the Cliff-Lorimer k-factors below is exact apart from noise.
const XRAY = {"B":[["K\u03b1",0.163,1,1]],"C":[["K\u03b1",0.277,1,0.22]],"N":[["K\u03b1",0.392,1,0.3]],"O":[["K\u03b1",0.525,1,0.45]],"F":[["K\u03b1",0.653,1,1]],"Ne":[["K\u03b1",0.826,1,1]],"Na":[["K\u03b1",1.02,1,1]],"Mg":[["K\u03b1",1.234,1,1]],"Al":[["K\u03b1",1.469,1,1]],"Si":[["K\u03b1",1.74,1,1],["K\u03b2",1.836,0.03,1]],"P":[["K\u03b1",2.013,1,1]],"S":[["K\u03b1",2.307,1,1]],"Cl":[["K\u03b1",2.611,1,1]],"Ar":[["K\u03b1",2.957,1,1]],"K":[["K\u03b1",3.305,1,1]],"Ca":[["K\u03b1",3.682,1,1]],"Sc":[["K\u03b1",4.08,1,1],["L\u03b1",0.35,0.1,1]],"Ti":[["L\u03b1",0.452,0.06,1.1],["K\u03b1",4.511,1,1.1],["K\u03b2",4.932,0.13,1.1]],"V":[["K\u03b1",4.937,1,1],["L\u03b1",0.46,0.1,1]],"Cr":[["K\u03b1",5.396,1,1],["L\u03b1",0.521,0.1,1]],"Mn":[["K\u03b1",5.875,1,1],["L\u03b1",0.585,0.1,1]],"Fe":[["L\u03b1",0.705,0.1,1],["K\u03b1",6.404,1,1],["K\u03b2",7.058,0.13,1]],"Co":[["L\u03b1",0.776,0.1,1],["K\u03b1",6.93,1,1],["K\u03b2",7.649,0.13,1]],"Ni":[["L\u03b1",0.851,0.1,1],["K\u03b1",7.478,1,1],["K\u03b2",8.265,0.13,1]],"Cu":[["K\u03b1",8.048,1,1],["K\u03b2",8.905,0.13,1],["L\u03b1",0.93,0.25,1]],"Zn":[["K\u03b1",8.578,1,1],["L\u03b1",0.965,0.1,1]],"Ga":[["K\u03b1",9.18,1,1],["L\u03b1",1.053,0.1,1]],"Ge":[["K\u03b1",9.802,1,1],["L\u03b1",1.144,0.1,1]],"As":[["K\u03b1",10.445,1,1],["L\u03b1",1.239,0.1,1]],"Se":[["K\u03b1",11.108,1,1],["L\u03b1",1.337,0.1,1]],"Br":[["L\u03b1",1.48,0.6,1],["K\u03b1",11.924,1,1],["K\u03b2",13.292,0.15,1]],"Kr":[["K\u03b1",12.495,1,1],["L\u03b1",1.546,0.1,1]],"Rb":[["K\u03b1",13.219,1,1],["L\u03b1",1.656,0.1,1]],"Sr":[["L\u03b1",1.806,0.7,1],["L\u03b2",1.872,0.3,1],["K\u03b1",14.165,0.9,1],["K\u03b2",15.835,0.16,1]],"Y":[["K\u03b1",14.729,1,1],["L\u03b1",1.887,0.1,1]],"Zr":[["L\u03b1",2.042,1,0.9],["L\u03b2",2.124,0.5,0.9],["K\u03b1",15.775,0.9,1],["K\u03b2",17.667,0.16,1]],"Nb":[["K\u03b1",16.32,1,1],["L\u03b1",2.134,0.1,1]],"Mo":[["K\u03b1",17.146,1,1],["L\u03b1",2.263,0.1,1]],"Tc":[["K\u03b1",17.993,1,1],["L\u03b1",2.395,0.1,1]],"Ru":[["K\u03b1",18.86,1,1],["L\u03b1",2.532,0.1,1]],"Rh":[["K\u03b1",19.747,1,1],["L\u03b1",2.672,0.1,1]],"Pd":[["L\u03b1",2.816,1,1]],"Ag":[["L\u03b1",2.984,1,0.95],["L\u03b2",3.151,0.55,0.95]],"Cd":[["L\u03b1",3.115,1,1]],"In":[["L\u03b1",3.271,1,1]],"Sn":[["L\u03b1",3.43,1,1]],"Sb":[["L\u03b1",3.593,1,1]],"Te":[["L\u03b1",3.76,1,1]],"I":[["L\u03b1",3.93,1,1]],"Xe":[["L\u03b1",4.104,1,1]],"Cs":[["L\u03b1",4.286,1,1],["L\u03b2",4.62,0.55,1]],"Ba":[["L\u03b1",4.464,1,1]],"La":[["L\u03b1",4.65,1,1]],"Ce":[["L\u03b1",4.839,1,1]],"Pr":[["L\u03b1",5.032,1,1]],"Nd":[["L\u03b1",5.229,1,1]],"Pm":[["L\u03b1",5.43,1,1]],"Sm":[["L\u03b1",5.634,1,1]],"Eu":[["L\u03b1",5.843,1,1]],"Gd":[["L\u03b1",6.055,1,1]],"Tb":[["L\u03b1",6.271,1,1]],"Dy":[["L\u03b1",6.49,1,1]],"Ho":[["L\u03b1",6.714,1,1]],"Er":[["L\u03b1",6.941,1,1]],"Tm":[["L\u03b1",7.172,1,1]],"Yb":[["L\u03b1",7.406,1,1]],"Lu":[["L\u03b1",7.645,1,1]],"Hf":[["L\u03b1",7.887,1,1]],"Ta":[["L\u03b1",8.133,1,1]],"W":[["L\u03b1",8.383,1,1]],"Re":[["L\u03b1",8.637,1,1]],"Os":[["L\u03b1",8.894,1,1]],"Ir":[["L\u03b1",9.155,1,1]],"Pt":[["L\u03b1",9.42,1,1]],"Au":[["M\u03b1",2.123,0.55,1],["L\u03b1",9.713,1,1],["L\u03b2",11.442,0.62,1],["L\u03b3",13.381,0.1,1]],"Hg":[["L\u03b1",9.962,1,1]],"Tl":[["L\u03b1",10.238,1,1]],"Pb":[["M\u03b1",2.346,0.6,1],["L\u03b1",10.551,1,1],["L\u03b2",12.614,0.6,1]],"Bi":[["L\u03b1",10.802,1,1]]};
const detEff = (E) => Math.exp(-((0.35 / E) ** 2)) * Math.exp(-E / 40);
const FANO_TERM = 2.355 * 2.355 * 0.115 * 3.8;
const edsFwhm = (E, mn) => Math.sqrt(Math.max(0, mn * mn - FANO_TERM * 5899) + FANO_TERM * E * 1000) / 1000;
const mainLine = (el) => XRAY[el].reduce((a, l) => (l[2] > a[2] || (l[2] === a[2] && l[1] > a[1]) ? l : a));
const kFactor = (el) => { const m = mainLine(el), f = mainLine('Fe'); return (f[3] * detEff(f[1])) / (m[3] * detEff(m[1])); }; // relative to Fe K-alpha

// --- diffraction: spots in a selected-area pattern
function findSpots(v, w, h, kpp) {
  const cx = w / 2, cy = h / 2, L = Float64Array.from(v, (x) => Math.log1p(Math.max(0, x)));
  const R = Math.ceil(Math.hypot(cx, cy)) + 1, rings = Array.from({ length: R }, () => []);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rings[Math.floor(Math.hypot(x - cx, y - cy))].push(L[y * w + x]);
  const med = (a) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : 0; };
  const bg = new Float64Array(R), sd = new Float64Array(R);
  for (let r = 0; r < R; r++) bg[r] = med(rings[r]);
  for (let r = 0; r < R; r += 4) { const dev = []; for (let q = r; q < Math.min(R, r + 4); q++) for (const x of rings[q]) dev.push(Math.abs(x - bg[q])); const s = 1.4826 * med(dev) + 1e-6; for (let q = r; q < Math.min(R, r + 4); q++) sd[q] = s; }
  const spots = [];
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    const r = Math.hypot(x - cx, y - cy); if (r < 8 || r > 0.48 * Math.min(w, h)) continue; // the corners are not covered all round
    const i = y * w + x, z = (L[i] - bg[Math.floor(r)]) / sd[Math.floor(r)]; if (z < 5) continue;
    let peak = true; for (let dy = -3; dy <= 3 && peak; dy++) for (let dx = -3; dx <= 3; dx++) if (L[(y + dy) * w + x + dx] > L[i]) { peak = false; break; }
    if (peak) spots.push({ x, y, r, z });
  }
  spots.sort((a, b) => b.z - a.z);
  const out = [];
  for (const s of spots) { // a spot and its Friedel mate (opposite through the centre) count once
    const mate = out.find((o) => Math.hypot(o.x + s.x - 2 * cx, o.y + s.y - 2 * cy) < 3 || Math.hypot(o.x - s.x, o.y - s.y) < 4);
    if (mate) { if (!mate.pair && Math.hypot(mate.x + s.x - 2 * cx, mate.y + s.y - 2 * cy) < 3) { mate.pair = [s.x, s.y]; mate.r = (mate.r + s.r) / 2; } continue; }
    if (out.length < 10) out.push({ x: s.x, y: s.y, r: s.r, z: s.z });
  }
  return out.map((s) => ({ ...s, d: 1 / (s.r * kpp) })).sort((a, b) => b.d - a.d).map((s, i) => ({ ...s, n: i + 1, d: +s.d.toFixed(3), z: +s.z.toFixed(1), r: +s.r.toFixed(1) }));
}

// --- EDS: weighted linear least squares, spectrum = sum over elements (incl. the C film and the Cu grid) + Kramers background
function solve(A, b) { // Gauss-Jordan with partial pivoting; returns [x, inverse of A]
  const n = A.length, M = A.map((r, i) => [...r, b[i], ...Array.from({ length: n }, (_, j) => +(i === j))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-30;
    for (let j = c; j < 2 * n + 1; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let j = c; j < 2 * n + 1; j++) M[r][j] -= f * M[c][j]; }
  }
  return [M.map((r) => r[n]), M.map((r) => r.slice(n + 1))];
}
function quantify(raw, els, { dE = 0.01, kV = 200, fwhm = 128 } = {}) {
  const n = raw.length, E = Array.from({ length: n }, (_, i) => (i + 0.5) * dE), use = E.map((e) => e > 0.15 && e < 19.9);
  const all = [...els, ...['C', 'Cu'].filter((x) => !els.includes(x))], cols = [];
  for (const el of all) {
    const g = new Float64Array(n);
    for (const [, El, w] of XRAY[el]) { const s = edsFwhm(El, fwhm) / 2.355, a = w * detEff(El) * dE / (s * 2.5066); for (let i = 0; i < n; i++) { const u = (E[i] - El) / s; if (Math.abs(u) < 5) g[i] += a * Math.exp(-0.5 * u * u); } }
    cols.push(g);
  }
  const br = E.map((e) => ((kV - e) / e) * detEff(e)); cols.push(br, br.map((b, i) => b * E[i]), br.map((b, i) => b / E[i]));
  const m = cols.length, AtA = Array.from({ length: m }, () => new Float64Array(m)), Atb = new Float64Array(m);
  for (let i = 0; i < n; i++) { if (!use[i]) continue; const wt = 1 / Math.max(raw[i], 1); for (let a = 0; a < m; a++) { const ca = cols[a][i] * wt; Atb[a] += ca * raw[i]; for (let b = a; b < m; b++) AtA[a][b] += ca * cols[b][i]; } }
  for (let a = 0; a < m; a++) for (let b = 0; b < a; b++) AtA[a][b] = AtA[b][a];
  const [x, inv] = solve(AtA.map((r) => [...r]), [...Atb]);
  const fit = new Float64Array(n); let chi = 0, nu = 0;
  for (let i = 0; i < n; i++) { for (let a = 0; a < m; a++) fit[i] += x[a] * cols[a][i]; if (use[i]) { chi += (raw[i] - fit[i]) ** 2 / Math.max(raw[i], 1); nu++; } }
  chi /= Math.max(1, nu - m);
  const s2 = Math.max(1, chi), res = [];
  // net counts of the main line of each element; concentration = k x net counts (Cliff-Lorimer), normalised over the chosen elements
  let tot = 0;
  for (const [j, el] of all.entries()) {
    const ml = mainLine(el), area = x[j] * ml[2] * detEff(ml[1]), sig = Math.sqrt(Math.max(0, inv[j][j] * s2)) * ml[2] * detEff(ml[1]);
    const c = els.includes(el) ? Math.max(0, area) * kFactor(el) : 0; tot += c;
    res.push({ el, line: `${el} ${ml[0]}`, keV: ml[1], net: Math.round(area), err: Math.round(sig), k: +kFactor(el).toFixed(3), c, cs: sig * kFactor(el), chosen: els.includes(el) });
  }
  for (const r of res) if (r.chosen) { r.at = (100 * r.c) / tot; r.atErr = (100 * r.cs) / tot; }
  return { res, chi: +chi.toFixed(2), fit: Array.from(fit, (v) => Math.round(v * 10) / 10), fwhm, kV };
}
function drawFit(raw, fit, dE, emax = 12) {
  const W = 680, H = 280, L = 52, R = 12, T = 10, B = 40, cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2;
  const c = cv.getContext('2d'); c.scale(2, 2); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  const n = Math.min(raw.length, Math.round(emax / dE)), i0 = Math.round(0.15 / dE);
  let ym = 1; for (let i = i0; i < n; i++) ym = Math.max(ym, raw[i], fit[i]);
  const X = (e) => L + (e / emax) * (W - L - R), Y = (y) => H - B - (Math.sqrt(Math.max(0, y)) / Math.sqrt(ym)) * (H - T - B);
  c.strokeStyle = '#999'; c.beginPath(); c.moveTo(L, T); c.lineTo(L, H - B); c.lineTo(W - R, H - B); c.stroke();
  c.fillStyle = '#333'; c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
  for (let e = 0; e <= emax; e += 1) { c.beginPath(); c.moveTo(X(e), H - B); c.lineTo(X(e), H - B + 4); c.stroke(); c.fillText(String(e), X(e), H - B + 16); }
  c.fillText('Energy (keV)', (L + W - R) / 2, H - 6);
  c.save(); c.translate(14, (T + H - B) / 2); c.rotate(-Math.PI / 2); c.fillText('Counts (square-root scale)', 0, 0); c.restore();
  const line = (arr, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (let i = i0; i < n; i++) { const px = X((i + 0.5) * dE), py = Y(arr[i]); i === i0 ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke(); };
  line(raw, '#9aa3ad', 1); line(fit, '#c0392b', 1.4);
  c.textAlign = 'left'; c.fillStyle = '#9aa3ad'; c.fillText('measured', W - 150, T + 12); c.fillStyle = '#c0392b'; c.fillText('fit', W - 80, T + 12);
  return cv.toDataURL('image/png');
}
