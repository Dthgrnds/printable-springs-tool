// Standard test coupons: short, squat lattice rings that stand on a table on
// their own (wider than tall: no tipping, no buckling, no jig). A set varies
// one thing (strut width or infill %) on one fixed geometry, so prints are
// fast and the results are comparable, between your own prints and with
// other people's.
//
// With the built-in scale (default) the coupon carries its own gauge: put a
// load straight on top (a 1 L milk carton ≈ 1.03 kg), look at it from the
// side, and read the compression off the scale posts. Without it, measure the
// height with calipers before and after: k = m·g / Δh.
//
// The lattice zone is the same with and without the scale, so predictions
// and readings from both compare directly.
import { segmentRate, stackRate } from "./model.js";
import { G } from "./units.js";

export const COUPON = {
  version: 2,
  D_o: 40,        // mm
  t_r: 5,
  lattice: 20,    // lattice zone height Lz
  ringBottom: 2,
  ringTopPlain: 2,
  // Large cells and a shallow-ish angle keep the coupon soft enough to
  // compress millimetres under kitchen weights. 2 whole rows fit at ~47°.
  rhombic: { cells: 12, theta: 45 },
};

// Built-in scale. Heights below are measured down from the coupon top (z = L).
//
//   - The top ring is taller (ringTop) and carries an index groove all round
//     at `zero` below the top.
//   - Two scale posts stand on a foot joined to the bottom ring, at ±x. Their
//     columns keep `standoff` clear of the ring, because a rhombic lattice
//     bulges outwards when compressed (by roughly tan²θ × the axial strain, so
//     ~3 mm in radius at 3 mm here). Only the heads, which sit beside the
//     solid top ring and never beside lattice, come within `gap` of it; the
//     step from column to head is a 45° overhang, so no supports.
//   - Ticks every 0.5 mm from 0 to `range` on the front face of each head
//     (facing −y), longer every 1 mm. Read the index groove against them.
//   - The post tops sit `stop` below the coupon top: a carton on top lands on
//     the posts after `stop` mm, a hard stop that protects the coupon.
export const SCALE = {
  ringTop: 8,
  zero: 4,        // index groove centre, below the top
  range: 3,       // ticks 0..range mm
  stop: 3.5,      // post tops, below the top
  gap: 1,         // head to ring
  standoff: 6,    // column to ring
  postW: 3,       // column width (x)
  postD: 4,       // post depth (y)
  foot: 1.2,      // foot slab height, bed level
  groove: 0.4,    // groove height and depth (index and whole-mm ticks)
  tickMinor: 1.2, tickMajor: 2.2, // tick lengths from the head's inner edge
};

export const MILK_CARTON_KG = 1.03; // 1 L of milk

export const COUPON_VARIABLES = {
  strut: { type: "rhombic", unit: "mm", defaults: [1.0, 1.2, 1.4], min: 0.3, max: 4 },
  infill: { type: "infill:gyroid", unit: "%", defaults: [10, 12, 14], min: 3, max: 60 },
};

// Compressions to report the load for: within the scale's 0–3 mm.
export const TEST_DEFLECTIONS_MM = [1, 2, 3];
export const TEST_CARTONS = [1, 2];

export function couponHeight(scale = true) {
  return COUPON.ringBottom + COUPON.lattice + (scale ? SCALE.ringTop : COUPON.ringTopPlain);
}

export function couponSpec(variable, value, base = {}, { scale = true } = {}) {
  const v = COUPON_VARIABLES[variable];
  const params = variable === "strut"
    ? { cells: COUPON.rhombic.cells, theta: COUPON.rhombic.theta, strut: value }
    : { infill: value };
  const ringTop = scale ? SCALE.ringTop : COUPON.ringTopPlain;
  return {
    version: 1,
    name: `Coupon ${variable} ${value}`,
    D_o: COUPON.D_o, guided: false, interlock: false,
    material: base.material, shoreA: base.shoreA,
    coupon: { version: COUPON.version, variable, value, scale },
    segments: [{ type: v.type, t_r: COUPON.t_r, L: couponHeight(scale), ringBottom: COUPON.ringBottom, ringTop, params }],
  };
}

// Predicted rate, the load (kg) for each test compression and the compression
// under 1 and 2 milk cartons (null = past the scale's stop or packed solid).
export function couponPrediction(spec, E, corr = null) {
  const r = stackRate(spec, E, corr);
  if (!r) return null;
  const seg = segmentRate(spec, 0, E, corr);
  const limit = Math.min(r.travel, SCALE.stop);
  const loads = TEST_DEFLECTIONS_MM.map((x) => ({ x, kg: x <= r.travel ? r.k * x / G : null }));
  const cartons = TEST_CARTONS.map((n) => { const x = n * MILK_CARTON_KG * G / r.k; return { n, x: x <= limit ? x : null }; });
  return { k: r.k, kLow: r.kLow, kHigh: r.kHigh, travel: r.travel, rhoRel: seg.rhoRel, loads, cartons };
}

// Pick n values for which one 1 L milk carton compresses the coupon by about
// 0.6–2.8 mm (the readable part of the 0–3 mm scale), keeping struts
// printable (≥ 2 × nozzle). For stiff filaments nothing is that soft: then
// the softest printable values are returned, flagged.
const SUGGEST_MM = [0.6, 2.8];
export function suggestValues(variable, E, printer, n = 3) {
  const v = COUPON_VARIABLES[variable];
  // infill: coarse enough that a gyroid cell still fits across the wall
  const lo = variable === "strut" ? Math.max(v.min, 2 * printer.nozzle) : Math.ceil(100 * printer.lineWidth / COUPON.t_r);
  const stepv = variable === "strut" ? 0.1 : 1;
  const ok = [];
  for (let x = lo; x <= v.max + 1e-9; x += stepv) {
    const val = +x.toFixed(2);
    const p = couponPrediction(couponSpec(variable, val), E);
    if (!p || p.travel < 3) break;
    const x1 = MILK_CARTON_KG * G / p.k; // compression under one carton
    if (x1 < SUGGEST_MM[0]) break;
    if (x1 <= SUGGEST_MM[1]) ok.push(val);
  }
  if (ok.length >= 2) {
    const pick = Array.from({ length: n }, (_, i) => ok[Math.round(i * (ok.length - 1) / (n - 1))]);
    return { values: [...new Set(pick)], heavy: false };
  }
  return { values: Array.from({ length: n }, (_, i) => +(lo + i * stepv * (variable === "strut" ? 2 : 3)).toFixed(2)), heavy: true };
}

// Number marks: `count` small notches in the outer edge of the top ring, on
// the front (−y), so the coupons in a set can be told apart after printing.
export function addMarks(wasm, mesh, count, L) {
  const { Manifold } = wasm;
  const R = COUPON.D_o / 2, w = 1.6, depth = 1.6, h = 1.4;
  const cuts = [];
  for (let i = 0; i < count; i++) {
    const a = -90 + (i - (count - 1) / 2) * 8;
    const box = Manifold.cube([depth * 2, w, h * 2], true);
    cuts.push(box.translate([R, 0, L]).rotate([0, 0, a]));
    box.delete();
  }
  const all = Manifold.union(cuts);
  const out = mesh.subtract(all);
  cuts.forEach((c) => c.delete()); all.delete();
  return out;
}

// The two scale posts with their feet, as one Manifold (no ticks).
export function scalePosts(wasm, L) {
  const { Manifold, CrossSection } = wasm;
  const S = SCALE, R = COUPON.D_o / 2;
  const top = L - S.stop, headBottom = L - S.ringTop;
  const xIn = R + S.gap, xCol = R + S.standoff, xOut = xCol + S.postW;
  // Post profile in (x, z), extruded along y. The 45° step from column to head:
  const stepBottom = headBottom - (xCol - xIn);
  const prof = [[xCol, 0], [xOut, 0], [xOut, top], [xIn, top], [xIn, headBottom], [xCol, stepBottom]];
  const cs = new CrossSection([prof]);
  // extrude along z, then turn so the extrusion runs along y
  const ext = cs.extrude(S.postD);
  const post = ext.rotate([90, 0, 0]).translate([0, S.postD / 2, 0]);
  const foot = Manifold.cube([xCol + 0.01 - (R - 1), S.postD, S.foot], false).translate([R - 1, -S.postD / 2, 0]);
  const one = Manifold.union([post, foot]);
  const other = one.mirror([1, 0, 0]);
  const both = Manifold.union([one, other]);
  [cs, ext, post, foot, one, other].forEach((o) => o.delete());
  return both;
}

// The grooves: an index line all round the top ring, and ticks on the front
// face of both post heads.
function scaleGrooves(wasm, L) {
  const { Manifold, CrossSection } = wasm;
  const S = SCALE, R = COUPON.D_o / 2, g = S.groove;
  const z0 = L - S.zero;
  const parts = [];
  const outer = CrossSection.circle(R + 0.5, 192), inner = CrossSection.circle(R - g, 192);
  const ringCut = outer.subtract(inner);
  [outer, inner].forEach((o) => o.delete());
  parts.push(ringCut.extrude(g).translate([0, 0, z0 - g / 2]));
  const xIn = R + S.gap;
  for (let k = 0; k * 0.5 <= S.range + 1e-9; k++) {
    // Whole mm: long, 0.4 mm high. Half mm: short, 0.2 mm high (one layer at
    // 0.2 mm), so 0.2 mm of wall stays between neighbouring grooves.
    const major = k % 2 === 0, len = major ? S.tickMajor : S.tickMinor, hgt = major ? g : g / 2;
    const z = z0 - k * 0.5;
    for (const sx of [1, -1]) {
      const box = Manifold.cube([len + 0.01, g + 1, hgt], false);
      // from the head's inner edge outwards, cut g deep into the front face (y = −postD/2)
      const x0 = sx > 0 ? xIn - 0.01 : -xIn - len;
      parts.push(box.translate([x0, -S.postD / 2 - 1, z - hgt / 2]));
      box.delete();
    }
  }
  const all = Manifold.union(parts);
  parts.forEach((p) => p.delete());
  return all;
}

// Coupon body + posts − grooves.
export function addScale(wasm, mesh, L) {
  const { Manifold } = wasm;
  const posts = scalePosts(wasm, L);
  const grooves = scaleGrooves(wasm, L);
  const joined = Manifold.union([mesh, posts]);
  const out = joined.subtract(grooves);
  [posts, grooves, joined].forEach((o) => o.delete());
  return out;
}
