// Standard test coupons: short, squat lattice rings that stand on a table on
// their own (wider than tall: no tipping, no buckling, no jig). A set varies
// one thing (strut width or infill %) on one fixed geometry, so prints are
// fast and the results are comparable, between your own prints and with
// other people's.
//
// Test without a jig: put the coupon flat on a table, lay a stiff board on it,
// add known weights (water bottles: 1 L ≈ 1 kg) and measure the height with
// calipers before and after: k = m·g / Δh. Or press it down on a kitchen scale.
import { segmentRate, stackRate } from "./model.js";
import { G } from "./units.js";

export const COUPON = {
  version: 1,
  D_o: 40,       // mm
  L: 24,         // mm: H/D = 0.6
  t_r: 5,
  ring: 2,       // top and bottom ring height
  // Large cells and a shallow-ish angle keep the coupon soft enough to
  // compress millimetres under kitchen weights. 2 whole rows fit at ~47°.
  rhombic: { cells: 12, theta: 45 },
};

export const COUPON_VARIABLES = {
  strut: { type: "rhombic", unit: "mm", defaults: [0.8, 1.2, 1.6], min: 0.3, max: 4 },
  infill: { type: "infill:gyroid", unit: "%", defaults: [10, 14, 18], min: 3, max: 60 },
};

// Compressions to report the load for. Calipers read ~0.02 mm, so 1–3 mm
// gives a few per cent of reading error.
export const TEST_DEFLECTIONS_MM = [1, 2, 3];

export function couponSpec(variable, value, base = {}) {
  const v = COUPON_VARIABLES[variable];
  const params = variable === "strut"
    ? { cells: COUPON.rhombic.cells, theta: COUPON.rhombic.theta, strut: value }
    : { infill: value };
  return {
    version: 1,
    name: `Coupon ${variable} ${value}`,
    D_o: COUPON.D_o, guided: false, interlock: false,
    material: base.material, shoreA: base.shoreA,
    coupon: { version: COUPON.version, variable, value },
    segments: [{ type: v.type, t_r: COUPON.t_r, L: COUPON.L, ringBottom: COUPON.ring, ringTop: COUPON.ring, params }],
  };
}

// Predicted rate, and the load (kg on the coupon) for each test compression
// (null = the lattice would pack solid first).
export function couponPrediction(spec, E) {
  const r = stackRate(spec, E);
  if (!r) return null;
  const seg = segmentRate(spec, 0, E);
  const loads = TEST_DEFLECTIONS_MM.map((x) => ({ x, kg: x <= r.travel ? r.k * x / G : null }));
  return { k: r.k, kLow: r.kLow, kHigh: r.kHigh, travel: r.travel, rhoRel: seg.rhoRel, loads };
}

// Pick n values whose 2 mm load spans roughly 0.4–6 kg (kitchen weights),
// keeping struts printable (≥ 2 × nozzle). For stiff filaments nothing is
// that soft: then the softest printable values are returned, flagged.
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
    const kg2 = p.k * 2 / G;
    if (kg2 > 6) break;
    if (kg2 >= 0.4) ok.push(val);
  }
  if (ok.length >= 2) {
    const pick = Array.from({ length: n }, (_, i) => ok[Math.round(i * (ok.length - 1) / (n - 1))]);
    return { values: [...new Set(pick)], heavy: false };
  }
  return { values: Array.from({ length: n }, (_, i) => +(lo + i * stepv * (variable === "strut" ? 2 : 3)).toFixed(2)), heavy: true };
}

// Number marks: `count` small notches in the outer edge of the top ring, so
// the coupons in a set can be told apart after printing.
export function addMarks(wasm, mesh, count) {
  const { Manifold } = wasm;
  const R = COUPON.D_o / 2, w = 1.6, depth = 1.6, h = 1.4;
  const cuts = [];
  for (let i = 0; i < count; i++) {
    const a = -90 + (i - (count - 1) / 2) * 8; // degrees, on the −y side (front in the 3D view)
    const box = Manifold.cube([depth * 2, w, h * 2], true);
    const placed = box.translate([R, 0, COUPON.L]).rotate([0, 0, a]);
    box.delete();
    cuts.push(placed);
  }
  const all = Manifold.union(cuts);
  const out = mesh.subtract(all);
  cuts.forEach((c) => c.delete()); all.delete();
  return out;
}
