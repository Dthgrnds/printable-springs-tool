// Ballpark spring rate (Phase 2 model, first cut). Pure functions.
//
// The tube wall is unrolled into a flat cellular sheet of width π·D_mean,
// thickness t_r and height Lz (the lattice zone; end rings are taken as rigid):
//   k = E* · (π · D_mean · t_r) / Lz        [MPa · mm² / mm = N/mm]
// with E* = Es · (E*/Es from the lattice type). Segments act in series.
// A segment is taken to densify (bottom out) at strain ε_d ≈ 1 − 1.4·ρ_rel.
import { getType } from "./lattices/index.js";

export const UNCALIBRATED_BAND = 0.5; // ±50 % until calibrated

// Gent's relation between Shore A hardness and Young's modulus (MPa).
// Meant for rubbers between roughly 40A and 90A; above ~90A it overshoots
// (95A gives ~44 MPa where TPU datasheets say 26–34 MPa).
export function shoreAToE(S) {
  return (0.0981 * (56 + 7.62336 * S)) / (0.137505 * (254 - 2.54 * S));
}

export function materialE(spec, materials) {
  const m = materials.find((x) => x.id === spec.material) || materials[0];
  if (m.fromShore) return { material: m, E: shoreAToE(spec.shoreA ?? m.shoreDefault), shoreA: spec.shoreA ?? m.shoreDefault };
  return { material: m, E: m.E_MPa };
}

// corr (optional): { [latticeTypeId]: { factor, band } } from coupon measurements.
export function segmentRate(spec, i, E, corr = null) {
  const seg = spec.segments[i];
  const type = getType(seg.type);
  const common = { D_o: spec.D_o };
  const d = type.derived(seg, common);
  if (d.Lz <= 0) return null;
  const mod = type.modulus(seg, common, d);
  const area = Math.PI * d.Dm * seg.t_r;
  const c = corr?.[seg.type];
  const k = E * mod.ratio * area / d.Lz * (c ? c.factor : 1);
  const strainD = Math.max(0, 1 - 1.4 * d.rhoRel);
  const travel = strainD * d.Lz;
  return { k, corrected: !!c, band: c ? c.band : UNCALIBRATED_BAND, Estar: E * mod.ratio, ratio: mod.ratio, terms: mod, area, Lz: d.Lz, rhoRel: d.rhoRel, strainD, travel, forceAtBottom: k * travel };
}

// Series stack. Returns the stack rate before any segment bottoms out, the
// piecewise force–displacement curve (segments drop out as they bottom out:
// a progressive curve) and the total usable travel.
export function stackRate(spec, E, corr = null) {
  const segs = spec.segments.map((_, i) => segmentRate(spec, i, E, corr));
  if (segs.some((s) => !s)) return null;
  const k = 1 / segs.reduce((a, s) => a + 1 / s.k, 0);
  const order = segs.map((s, i) => ({ i, F: s.forceAtBottom })).sort((a, b) => a.F - b.F);
  const curve = [{ x: 0, F: 0 }];
  let x = 0, F = 0;
  const active = new Set(segs.map((_, i) => i));
  for (const { i, F: Fi } of order) {
    const kAct = 1 / [...active].reduce((a, j) => a + 1 / segs[j].k, 0);
    x += (Fi - F) / kAct; F = Fi;
    curve.push({ x, F, bottomed: i });
    active.delete(i);
  }
  const band = Math.max(...segs.map((s) => s.band));
  return { k, kLow: k * (1 - band), kHigh: k * (1 + band), band, corrected: segs.every((s) => s.corrected), partlyCorrected: segs.some((s) => s.corrected), segments: segs, curve, travel: x, forceAtBottom: F };
}
