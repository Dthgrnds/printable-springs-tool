// Read a test coupon's built-in scale from a photo (pure: works on a grey
// image, no DOM). The coupon is photographed from the front against a bright
// background, so it is a dark silhouette.
//
// Method:
//   1. Otsu threshold; the background is the bright region connected to the
//      image border, so lattice windows and the sight slots count as object.
//      Only the largest dark component is kept (dust, specks).
//   2. Rows that cross both posts and the coupon (≥ 3 dark runs, not touching
//      the image sides) give the posts' outer edges: a rough scale (they are
//      2·xOut apart), the coupon axis, and the roll (the outer edges are
//      vertical on the part).
//   3. For each post, the inner (toothed) edge is traced with sub-pixel edges.
//      Straight lines are fitted to the middle of each 45° tooth face and
//      intersected: the vertices (tips at 0, 2, 4 mm, notches at 1, 3 mm).
//      A line fit through the five vertices gives the zero and the
//      pixels per mm, in every photo, so no ruler and no fixed distance.
//   4. The ring's edge beside the post is traced the same way; the two flanks
//      of the V-groove are fitted and intersected: the pointer.
//   5. Reading = (pointer − zero) / (px per mm), along the post axis.
//
// Fitting faces and intersecting them, rather than finding tips, cancels a
// slightly high or low camera to first order (the front and back outlines of
// the 4 mm deep post shift equally up and down) and makes the result
// independent of the threshold. The sight slot's lit height still reports
// the camera's elevation as a check.
import { COUPON, SCALE } from "./coupons.js";

export function toGray(rgba, width, height) {
  const g = new Float32Array(width * height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return { width, height, data: g };
}

function prOtsu(g) {
  const hist = new Float64Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.max(0, Math.min(255, g[i] | 0))]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wB = 0, sumB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue;
    const wF = g.length - wB; if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; t = i + 0.5; }
  }
  return t;
}

// Label 4-connected regions of `want` (Uint8Array of 0/1). Returns labels and stats.
function prLabel(want, W, H) {
  const lab = new Int32Array(W * H), stack = new Int32Array(W * H), comps = [];
  let n = 0;
  for (let s = 0; s < want.length; s++) {
    if (!want[s] || lab[s]) continue;
    n++; let sp = 0; stack[sp++] = s; lab[s] = n;
    const c = { id: n, area: 0, minx: W, maxx: 0, miny: H, maxy: 0, sx: 0, sy: 0, border: false };
    while (sp) {
      const p = stack[--sp], x = p % W, y = (p / W) | 0;
      c.area++; c.sx += x; c.sy += y;
      if (x < c.minx) c.minx = x; if (x > c.maxx) c.maxx = x; if (y < c.miny) c.miny = y; if (y > c.maxy) c.maxy = y;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) c.border = true;
      if (x > 0 && want[p - 1] && !lab[p - 1]) { lab[p - 1] = n; stack[sp++] = p - 1; }
      if (x < W - 1 && want[p + 1] && !lab[p + 1]) { lab[p + 1] = n; stack[sp++] = p + 1; }
      if (y > 0 && want[p - W] && !lab[p - W]) { lab[p - W] = n; stack[sp++] = p - W; }
      if (y < H - 1 && want[p + W] && !lab[p + W]) { lab[p + W] = n; stack[sp++] = p + W; }
    }
    comps.push(c);
  }
  return { lab, comps };
}

function prMedian(a) { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; }

// Least squares u = a + b·y.
function prFit(ys, us) {
  const n = ys.length; if (n < 3) return null;
  let sy = 0, su = 0; for (let i = 0; i < n; i++) { sy += ys[i]; su += us[i]; }
  const my = sy / n, mu = su / n;
  let syy = 0, syu = 0; for (let i = 0; i < n; i++) { syy += (ys[i] - my) ** 2; syu += (ys[i] - my) * (us[i] - mu); }
  if (!syy) return null;
  const b = syu / syy;
  return { a: mu - b * my, b, n };
}
function prMeet(f1, f2) {
  if (!f1 || !f2 || Math.abs(f1.b - f2.b) < 0.3) return null;
  const y = (f2.a - f1.a) / (f1.b - f2.b);
  return { y, u: f1.a + f1.b * y };
}

// Alternating extrema with hysteresis p.
function prZigzag(vs, p) {
  const out = []; let mode = 0, hi = 0, lo = 0;
  for (let i = 1; i < vs.length; i++) {
    if (vs[i] > vs[hi]) hi = i;
    if (vs[i] < vs[lo]) lo = i;
    if (mode >= 0 && vs[hi] - vs[i] > p) { out.push({ i: hi, max: true }); mode = -1; lo = i; }
    else if (mode <= 0 && vs[i] - vs[lo] > p) { if (mode === -1) out.push({ i: lo, max: false }); mode = 1; hi = i; }
  }
  return out;
}

export function readScalePhoto(img) {
  const { width: W, height: H, data: g } = img;
  const S = SCALE, R = COUPON.D_o / 2;
  const xOut = R + S.standoff + S.postW, xf = R + S.gap;
  const warnings = [];
  const fail = (error) => ({ ok: false, error, warnings });

  const t = prOtsu(g);
  const bright = new Uint8Array(W * H);
  for (let i = 0; i < g.length; i++) bright[i] = g[i] > t ? 1 : 0;
  const B = prLabel(bright, W, H);
  const bg = new Uint8Array(W * H), holes = [];
  for (const c of B.comps) if (c.border) c.bg = true; else holes.push(c);
  for (let i = 0; i < bg.length; i++) if (B.lab[i] && B.comps[B.lab[i] - 1].bg) bg[i] = 1;
  const objMask = new Uint8Array(W * H);
  for (let i = 0; i < bg.length; i++) objMask[i] = bg[i] ? 0 : 1;
  const O = prLabel(objMask, W, H);
  if (!O.comps.length) return fail("noObject");
  const main = O.comps.reduce((a, b) => (b.area > a.area ? b : a)).id;
  const obj = (x, y) => O.lab[y * W + x] === main;

  // sub-pixel run edges at threshold t
  const edgeL = (row, s) => (s > 0 ? s - 0.5 + Math.min(1, Math.max(0, (g[row + s - 1] - t) / (g[row + s - 1] - g[row + s] || 1))) : s);
  const edgeR = (row, e) => (e < W ? e - 0.5 + Math.min(1, Math.max(0, (t - g[row + e - 1]) / (g[row + e] - g[row + e - 1] || 1))) : e);
  const runs = new Array(H);
  for (let y = 0; y < H; y++) {
    const row = y * W, rr = [];
    let x = 0;
    while (x < W) {
      if (!obj(x, y)) { x++; continue; }
      const s = x; while (x < W && obj(x, y)) x++;
      if (x - s >= 2) rr.push({ s, e: x, L: edgeL(row, s), R: edgeR(row, x) });
    }
    runs[y] = rr.length && (rr[0].s === 0 || rr[rr.length - 1].e === W) ? null : rr;
  }
  const rows3 = [];
  for (let y = 0; y < H; y++) if (runs[y] && runs[y].length >= 3) rows3.push(y);
  if (rows3.length < 20) return fail("noPosts");
  const ppmR = prMedian(rows3.map((y) => runs[y][runs[y].length - 1].R - runs[y][0].L)) / (2 * xOut);
  const xc = prMedian(rows3.map((y) => (runs[y][runs[y].length - 1].R + runs[y][0].L) / 2));
  // top of the posts: first row of a run of ≥ 5 consecutive 3-run rows
  let yTop = -1;
  for (let k = 0; k + 4 < rows3.length; k++) if (rows3[k + 4] - rows3[k] === 4) { yTop = rows3[k]; break; }
  if (yTop < 0) return fail("noPosts");

  // A row's run for the post on side s (+1 right, −1 left): the outermost
  // run, if it is a separate post: its outer edge near xOut from the axis and
  // its inner edge outside the ring (not a carton or a table edge).
  const postRun = (r, s) => {
    if (!r || r.length < 2) return null;
    const q = s > 0 ? r[r.length - 1] : r[0];
    if (q.L <= xc && q.R >= xc) return null;
    const o = s * ((s > 0 ? q.R : q.L) - xc) / ppmR; // outer edge, mm from the axis
    return Math.abs(o - xOut) < 1.5 && s * ((s > 0 ? q.L : q.R) - xc) / ppmR > R ? q : null;
  };

  // roll and coupon number from each post's own outer edge (straight on the part)
  const sideOuter = {};
  for (const s of [1, -1]) {
    const all = [];
    for (let y = 0; y < H; y++) { const q = postRun(runs[y], s); if (q) all.push([y, s > 0 ? q.R : q.L]); }
    if (all.length < 20) return fail("noPosts");
    let pts = all, f = null;
    for (const tol of [0.6, 0.25, 0.12]) { // fit, drop notches and corners, refit
      f = prFit(pts.map((p) => p[0]), pts.map((p) => p[1]));
      const keep = all.filter((p) => Math.abs(p[1] - (f.a + f.b * p[0])) < tol * ppmR);
      if (keep.length >= 10) pts = keep;
    }
    f = prFit(pts.map((p) => p[0]), pts.map((p) => p[1]));
    let id = 0, inNotch = 0, last = -1;
    for (const [y, x] of all) {
      const d = -s * (x - (f.a + f.b * y));
      if (y !== last + 1) { if (inNotch >= 3) id++; inNotch = 0; }
      if (d > 0.35 * ppmR) inNotch++;
      else { if (inNotch >= 3) id++; inNotch = 0; }
      last = y;
    }
    if (inNotch >= 3) id++;
    sideOuter[s] = { fit: f, id };
  }
  const bRoll = (sideOuter[1].fit.b + sideOuter[-1].fit.b) / 2;
  const nrm = Math.hypot(bRoll, 1);
  const along = (x, y) => (bRoll * x + y) / nrm; // coordinate along the post axis
  const roll = (Math.atan(bRoll) * 180) / Math.PI;
  if (Math.abs(roll) > 5) warnings.push("roll");
  const id = sideOuter[1].id === sideOuter[-1].id ? sideOuter[1].id : null;
  if (id == null) warnings.push("idMismatch");

  const sides = [];
  for (const s of [-1, 1]) {
    const side = { side: s > 0 ? "right" : "left" };
    // inner (toothed) edge of this post's head, as inward distance u = −s·x;
    // head rows are found per post (with roll, one post top is higher)
    let yTopS = -1;
    for (let y = 0; y + 4 < H && yTopS < 0; y++) {
      let k = 0; while (k < 5 && postRun(runs[y + k], s)) k++;
      if (k === 5) yTopS = y;
    }
    if (yTopS < 0) { side.error = "teeth"; sides.push(side); continue; }
    const ys = [], ue = [];
    const yEnd = Math.min(H - 1, Math.round(yTopS + 13 * ppmR));
    // skip the post top: with roll its slanted edge reaches into the short
    // face above the first tip
    for (let y = Math.round(yTopS + 0.4 * ppmR); y <= yEnd; y++) {
      const q = postRun(runs[y], s); if (!q) continue;
      ys.push(y); ue.push(-s * (s > 0 ? q.L : q.R));
    }
    const ex = prZigzag(ue, 0.35 * ppmR);
    if (ex.length < 5 || !ex[0].max) { side.error = "teeth"; sides.push(side); continue; }
    const v = ex.slice(0, 5).map((e) => ys[e.i]);
    const seg = (y0, y1, trim = 0.2) => {
      const a = y0 + (y1 - y0) * trim, b = y1 - (y1 - y0) * trim, Y = [], U = [];
      for (let i = 0; i < ys.length; i++) if (ys[i] >= a && ys[i] <= b) { Y.push(ys[i]); U.push(ue[i]); }
      return prFit(Y, U);
    };
    // faces between the extrema; the vertices notch 1, tip 2, notch 3, tip 4
    // (k = 1..4) are where neighbouring faces meet. The zero (k = 0) comes
    // from the line through them.
    const lines = [null, seg(v[0], v[1]), seg(v[1], v[2]), seg(v[2], v[3]), seg(v[3], v[4]), seg(v[4], v[4] + 1.4 * ppmR, 0.15)];
    const verts = [];
    for (let k = 1; k < 5; k++) {
      const m = prMeet(lines[k], lines[k + 1]);
      if (m) verts.push({ k, x: -s * m.u, y: m.y, a: along(-s * m.u, m.y) });
    }
    if (verts.length < 3) { side.error = "teeth"; sides.push(side); continue; }
    const f = prFit(verts.map((p) => p.k), verts.map((p) => p.a)); // a = zero + P·k
    const P = f.b, zero = f.a;
    side.rms = Math.sqrt(verts.reduce((q, p) => q + (p.a - (zero + P * p.k)) ** 2, 0) / verts.length) / P;
    side.ppm = P; side.vertices = verts;

    // ring edge beside this post: edge of the run that holds the axis
    const yr = [], ur = [];
    const y0img = verts[0].y - verts[0].k * P;
    for (let y = Math.max(0, Math.round(y0img - 1.6 * P)); y <= Math.min(H - 1, Math.round(y0img + 5 * P)); y++) {
      const r = runs[y]; if (!r) continue;
      const run = r.find((q) => q.L <= xc && q.R >= xc); if (!run) continue;
      yr.push(y); ur.push(-s * (s > 0 ? run.R : run.L));
    }
    if (yr.length < 10) { side.error = "ring"; sides.push(side); continue; }
    const base = prMedian(ur);
    let iMax = -1;
    for (let i = 0; i < ur.length; i++) if (ur[i] - base < 1.5 * P && (iMax < 0 || ur[i] > ur[iMax])) iMax = i;
    const depth = ur[iMax] - base;
    if (depth < 0.5 * P) { side.error = "groove"; sides.push(side); continue; }
    const flank = (dir) => {
      const Y = [], U = [];
      for (let i = iMax + dir; i >= 0 && i < ur.length; i += dir) {
        const d = ur[i] - base;
        if (d < 0.15 * depth || d > 1.5 * P) break;
        if (d >= 0.25 * depth && d <= 0.8 * depth) { Y.push(yr[i]); U.push(ur[i]); }
      }
      return prFit(Y, U);
    };
    const apex = prMeet(flank(-1), flank(1));
    if (!apex) { side.error = "groove"; sides.push(side); continue; }
    side.apex = { x: -s * apex.u, y: apex.y };
    side.reading = (along(side.apex.x, apex.y) - zero) / P;

    // sight slot: an enclosed bright region inside this post's head
    const head = holes.filter((h) => {
      const cx = h.sx / h.area, cy = h.sy / h.area, dx = s * (cx - xc) / ppmR;
      return dx > xf + 0.5 && dx < xOut && cy > yTopS && cy < yTopS + (S.ringTop - S.stop) * ppmR;
    }).sort((a, b) => b.area - a.area)[0];
    if (head) {
      const cx = Math.round(head.sx / head.area);
      let lit = 0; for (let y = head.miny; y <= head.maxy; y++) if (B.lab[y * W + cx] === head.id) lit++;
      side.sightLit = Math.min(1, lit / P / S.sight.h);
      side.elevation = (Math.atan(Math.max(0, S.sight.h - lit / P) / S.postD) * 180) / Math.PI;
    } else side.sightLit = 0;
    sides.push(side);
  }
  const good = sides.filter((d) => d.reading != null);
  if (!good.length) return fail(sides[0].error || "teeth");
  const reading = good.reduce((q, d) => q + d.reading, 0) / good.length;
  if (good.length === 2 && Math.abs(good[0].reading - good[1].reading) > 0.3) warnings.push("sidesDiffer");
  if (good.length < 2) warnings.push("oneSide");
  if (good.some((d) => d.rms > 0.08)) warnings.push("teethIrregular");
  if (good.some((d) => Math.abs(d.ppm / ppmR - 1) > 0.15)) warnings.push("scaleMismatch");
  if (good.some((d) => d.sightLit < 0.6)) warnings.push("notLevel");
  return { ok: true, reading, sides, id, roll, ppm: good.reduce((q, d) => q + d.ppm, 0) / good.length, threshold: t, xc, yTop, warnings };
}
