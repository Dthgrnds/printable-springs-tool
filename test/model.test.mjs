import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { rhombic } from "../core/lattices/rhombic.js";
import { getType } from "../core/lattices/index.js";
import { shoreAToE, segmentRate, stackRate, materialE } from "../core/model.js";
import { newSegment, defaultSpec } from "../core/spec.js";

const near = (a, b, rel, msg) => assert.ok(Math.abs(a / b - 1) < rel, `${msg}: ${a} vs ${b}`);
const materials = JSON.parse(readFileSync(new URL("../data/materials.json", import.meta.url))).materials;

test("rhombic modulus, hand-checked at θ = 45°, w/l = 0.1", () => {
  // bending 0.1³·sin45/cos³45 = 0.001·2 = 0.002; stretching 0.1/(sin45·cos45) = 0.2;
  // in series 1/(500 + 5) = 0.0019802
  const m = rhombic.modulus(null, null, { thetaActual: 45, wOverL: 0.1 });
  near(m.bend, 0.002, 1e-9, "bend"); near(m.stretch, 0.2, 1e-9, "stretch"); near(m.ratio, 1 / 505, 1e-9, "combined");
});

test("relative density equals the stretching term (G&A, h = 0)", () => {
  const seg = newSegment("rhombic"), d = rhombic.derived(seg, { D_o: 40 });
  near(rhombic.modulus(seg, null, d).stretch, d.rhoRel, 1e-9, "ρ_rel");
});

test("gyroid: C·ρ² with defaults", () => {
  const seg = newSegment("infill:gyroid", { params: { infill: 20 } }), t = getType(seg.type);
  near(t.modulus(seg, null, t.derived(seg, { D_o: 40 })).ratio, 0.04, 1e-9, "0.2²");
});

test("k = E*·π·Dm·t / Lz by hand for a gyroid tube", () => {
  const spec = { ...defaultSpec(), D_o: 40, segments: [newSegment("infill:gyroid", { t_r: 5, L: 40, ringBottom: 3, ringTop: 3, params: { infill: 20 } })] };
  const r = segmentRate(spec, 0, 26);
  near(r.k, 26 * 0.04 * Math.PI * 35 * 5 / 34, 1e-9, "k"); // 16.82 N/mm
  near(r.travel, (1 - 1.4 * 0.2) * 34, 1e-9, "travel");
});

test("two identical segments in series: half the rate, twice the travel", () => {
  const one = { ...defaultSpec(), segments: [newSegment("rhombic")] };
  const two = { ...one, segments: [newSegment("rhombic"), newSegment("rhombic")] };
  const a = stackRate(one, 26), b = stackRate(two, 26);
  near(b.k, a.k / 2, 1e-9, "k"); near(b.travel, 2 * a.travel, 1e-9, "travel");
});

test("progressive stack: the soft segment bottoms out first", () => {
  const spec = { ...defaultSpec(), segments: [newSegment("infill:gyroid", { params: { infill: 10 } }), newSegment("infill:gyroid", { params: { infill: 30 } })] };
  const r = stackRate(spec, 26);
  assert.equal(r.curve[1].bottomed, 0);
  const k1 = r.curve[1].F / r.curve[1].x, k2 = (r.curve[2].F - r.curve[1].F) / (r.curve[2].x - r.curve[1].x);
  assert.ok(k2 > k1, "stiffer after the knee");
});

test("Gent: Shore A → E", () => {
  near(shoreAToE(85), 13.2, 0.01, "85A"); // NinjaFlex 85A datasheet: 12 MPa
  near(shoreAToE(90), 20.8, 0.01, "90A");
});

test("every sample lands in its typical stock range with its material", () => {
  const dir = new URL("../data/presets/", import.meta.url);
  for (const f of readdirSync(dir)) {
    const p = JSON.parse(readFileSync(new URL(f, dir)));
    if (!p.typical) continue;
    const r = stackRate(p, materialE(p, materials).E);
    assert.ok(r.k >= p.typical.rate[0] && r.k <= p.typical.rate[1], `${f}: ${r.k.toFixed(2)} N/mm`);
    assert.ok(r.travel > 0.2 * p.segments.reduce((a, s) => a + s.L, 0), `${f}: travel ${r.travel.toFixed(1)}`);
  }
});

test("calibration: rate through the origin, correction factor and exponent", async () => {
  const { fitRate, couponCorrection } = await import("../core/calibration.js");
  const { G } = await import("../core/units.js");
  near(fitRate([{ kg: 1, mm: 2 }, { kg: 2, mm: 4 }]).k, G / 2, 1e-9, "k");
  // measured = 0.5 × predicted everywhere, model k ∝ v³, measured too
  const rows = [1, 1.5, 2].map((v) => ({ value: v, kPred: 10 * v ** 3, kMeas: 5 * v ** 3 }));
  const c = couponCorrection(rows);
  near(c.factor, 0.5, 1e-9, "factor"); near(c.nMeasured, 3, 1e-9, "n meas"); near(c.nModel, 3, 1e-9, "n model");
  assert.equal(c.band, 0.15, "minimum band when the points agree");
  const spec = { ...defaultSpec(), segments: [newSegment("rhombic")] };
  const plain = stackRate(spec, 26), fixed = stackRate(spec, 26, { rhombic: { factor: 0.5, band: 0.15 } });
  near(fixed.k, plain.k / 2, 1e-9, "corrected k"); assert.ok(fixed.corrected);
  near(fixed.kHigh, fixed.k * 1.15, 1e-9, "narrower band");
});
