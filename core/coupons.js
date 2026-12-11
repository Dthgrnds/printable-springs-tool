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

// Built-in scale, read in silhouette. Heights below are measured down from
// the coupon top (z = L).
//
//   - The top ring is taller (ringTop) and has a 45° V-groove all round, its
//     apex `zero` below the top: the index, which moves down with the load.
//   - Two scale posts stand on a foot joined to the bottom ring, at ±x. Their
//     columns keep `standoff` clear of the ring, because a rhombic lattice
//     bulges outwards when compressed (by roughly tan²θ × the axial strain, so
//     ~3 mm in radius at 3 mm here). Only the heads, which sit beside the
//     solid top ring and never beside lattice, come within `gap` of it.
//   - The inner edge of each head is a comb of 45° saw teeth, `tooth` deep,
//     pointing at the ring: tips at 0, 2, 4 mm, notches at 1, 3 mm. Seen from
//     the front against a light background, the V-groove and the teeth are
//     sharp outlines side by side in the same plane, so there is no parallax.
//   - A sight slot through each head shows light only in a level photo, and
//     notches on the outer edge of each column number the coupon, so a photo
//     can be read automatically (core/photoread.js).
//   - Every face is 45° or steeper, so no supports.
//   - The post tops sit `stop` below the coupon top: a load on top lands on
//     the posts after `stop` mm, a hard stop that protects the coupon.
export const SCALE = {
  ringTop: 8,
  zero: 4,        // index apex and the first tooth tip, below the top
  range: 3,       // readable 0..range mm
  stop: 3.5,      // post tops, below the top
  gap: 2,         // tooth notches to the ring (tips come within gap − tooth)
  tooth: 1,       // tooth depth; pitch is 2 × tooth (45° faces)
  vDepth: 1,      // index V-groove depth (2 × vDepth high)
  standoff: 6,    // column to ring
  postW: 3,       // column width (x)
  postD: 4,       // post depth (y)
  foot: 1.2,      // foot slab height, bed level
  // Sight slot: a flat hexagon (45° roof, so no supports) straight through
  // each head, front to back. It shows light only when the camera looks along
  // it, so a lit slot means a level, square photo: the lit height is
  // sight.h − postD·tan(elevation).
  sight: { w: 3, h: 1.2 },
  // Coupon number in silhouette: n 45° V-notches on the outer edge of each
  // post column, from idFirst up, idPitch apart.
  idFirst: 4, idPitch: 2.5, idDepth: 0.8,
};

export const MILK_CARTON_KG = 1.03; // 1 L of milk

// Load riser: a cap that sits on the coupon and lifts the load clear of the
// scale. A carton reaches ~47 mm towards the camera; without the riser its
// bottom edge hides the scale heads as soon as the photo is ~2° off level.
// With the riser 15 mm up, a photo up to ~15° off level still sees the scale.
// The riser is no wider than the coupon, so it hides nothing itself. Printed
// upside down (top plate on the bed); the spigot centres it in the bore.
// Any rigid filament will do.
export const RISER = { h: 15, plate: 2, wall: 2.4, spigot: 3, clearance: 0.3 };
export function loadRiser(wasm) {
  const { Manifold } = wasm;
  const R = COUPON.D_o / 2, bore = R - COUPON.t_r, r = RISER;
  const body = Manifold.cylinder(r.h, R, R, 128);
  const rin = bore - r.clearance - r.wall; // one bore through spigot and body
  const hollow = Manifold.cylinder(r.h - r.plate + 0.01, rin, rin, 128).translate([0, 0, -0.01]);
  const spigot = Manifold.cylinder(r.spigot + 0.01, bore - r.clearance, bore - r.clearance, 128).translate([0, 0, -r.spigot]);
  const spigotIn = Manifold.cylinder(r.spigot + 0.02, rin, rin, 128).translate([0, 0, -r.spigot - 0.01]);
  const out = Manifold.union([body, spigot]).subtract(Manifold.union([hollow, spigotIn]));
  [body, hollow, spigot, spigotIn].forEach((m) => m.delete());
  return out; // z = 0 is the coupon top; spigot below, plate on top
}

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

// The two scale posts with their feet and toothed heads, as one Manifold.
// id > 0 cuts the coupon number into the columns' outer edges.
export function scalePosts(wasm, L, id = 0) {
  const { Manifold, CrossSection } = wasm;
  const S = SCALE, R = COUPON.D_o / 2;
  const top = L - S.stop, headBottom = L - S.ringTop, z0 = L - S.zero;
  const xf = R + S.gap, xt = xf - S.tooth, xCol = R + S.standoff, xOut = xCol + S.postW;
  // Post profile in (x, z), counter-clockwise, extruded along y.
  const prof = [[xCol, 0], [xOut, 0], [xOut, top]];
  // top edge, then the partial tooth face down to the zero tip
  prof.push([xt + (top - z0), top]);
  // tips every 2·tooth, notches between, down to the head bottom
  for (let z = z0, tip = true; z >= headBottom - 1e-9; z -= S.tooth, tip = !tip) prof.push([tip ? xt : xf, z]);
  const last = prof[prof.length - 1];
  // 45° step from the head's last point out to the column
  prof.push([xCol, last[1] - (xCol - last[0])]);
  const cs = new CrossSection([prof]);
  const ext = cs.extrude(S.postD);
  const post = ext.rotate([90, 0, 0]).translate([0, S.postD / 2, 0]);
  const foot = Manifold.cube([xCol + 0.01 - (R - 1), S.postD, S.foot], false).translate([R - 1, -S.postD / 2, 0]);
  const solid = Manifold.union([post, foot]);
  const cuts = [];
  // sight slot, centred in the head
  const xs = (xf + xOut) / 2, zs = (top + headBottom) / 2, hw = S.sight.w / 2, hh = S.sight.h / 2;
  const slot = new CrossSection([[[xs - hw, zs], [xs - hw + hh, zs - hh], [xs + hw - hh, zs - hh], [xs + hw, zs], [xs + hw - hh, zs + hh], [xs - hw + hh, zs + hh]]]);
  const slotExt = slot.extrude(S.postD + 2);
  cuts.push(slotExt.rotate([90, 0, 0]).translate([0, S.postD / 2 + 1, 0]));
  slot.delete(); slotExt.delete();
  // number notches
  for (let k = 0; k < id; k++) {
    const z = S.idFirst + k * S.idPitch, d = S.idDepth, o = 0.5;
    const tri = new CrossSection([[[xOut + o, z - d - o], [xOut + o, z + d + o], [xOut - d, z]]]); // counter-clockwise
    const ext2 = tri.extrude(S.postD + 2);
    cuts.push(ext2.rotate([90, 0, 0]).translate([0, S.postD / 2 + 1, 0]));
    tri.delete(); ext2.delete();
  }
  const one = solid.subtract(Manifold.union(cuts));
  cuts.forEach((c) => c.delete()); solid.delete();
  const other = one.mirror([1, 0, 0]);
  const both = Manifold.union([one, other]);
  [cs, ext, post, foot, one, other].forEach((o) => o.delete());
  return both;
}

// The index: a 45° V-groove all round the top ring, apex at the zero level.
export function indexGroove(wasm, L) {
  const { Manifold, CrossSection } = wasm;
  const S = SCALE, R = COUPON.D_o / 2, z0 = L - S.zero, d = S.vDepth, over = 0.5;
  const cs = new CrossSection([[[R - d, z0], [R + over, z0 - d - over], [R + over, z0 + d + over]]]);
  const m = Manifold.revolve(cs, 192);
  cs.delete();
  return m;
}

// Coupon body + posts − index groove.
export function addScale(wasm, mesh, L, id = 0) {
  const { Manifold } = wasm;
  const posts = scalePosts(wasm, L, id);
  const groove = indexGroove(wasm, L);
  const cut = mesh.subtract(groove);
  const out = Manifold.union([cut, posts]);
  [posts, groove, cut].forEach((o) => o.delete());
  return out;
}
