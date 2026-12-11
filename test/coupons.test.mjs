import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "../vendor/manifold.js";
import { COUPON, COUPON_VARIABLES, couponSpec, couponPrediction, suggestValues, addMarks } from "../core/coupons.js";
import { analyze } from "../core/spec.js";
import { buildStack } from "../core/geometry.js";
import { G } from "../core/units.js";

const wasm = await Module({ wasmBinary: readFileSync(new URL("../vendor/manifold.wasm", import.meta.url)) });
wasm.setup();
const printer = { nozzle: 0.4, lineWidth: 0.45, layer: 0.2, overhangLimit: 45 };

test("coupon is wider than tall and the defaults pass the checks", () => {
  assert.ok(COUPON.L < COUPON.D_o);
  for (const [v, d] of Object.entries(COUPON_VARIABLES)) for (const x of d.defaults) {
    const a = analyze(couponSpec(v, x), printer);
    assert.ok(a.ok, `${v} ${x}`);
    assert.deepEqual(a.segments[0].checks.filter((c) => c.level !== "info").map((c) => c.key), [], `${v} ${x}`);
  }
});

test("TPU 95A defaults need kitchen weights (0.2–8 kg) for 2 mm", () => {
  for (const [v, d] of Object.entries(COUPON_VARIABLES)) for (const x of d.defaults) {
    const p = couponPrediction(couponSpec(v, x), 26);
    const kg = p.k * 2 / G;
    assert.ok(kg > 0.2 && kg < 8, `${v} ${x}: ${kg.toFixed(2)} kg`);
  }
});

test("suggested values are printable and ordered; stiff filaments are flagged", () => {
  const r = suggestValues("strut", 26, printer);
  assert.equal(r.heavy, false);
  assert.ok(r.values[0] >= 0.8 && r.values.every((x, i) => !i || x > r.values[i - 1]));
  assert.equal(suggestValues("strut", 396, printer).heavy, true);
});

test("marked coupons are single solids with the notches cut", () => {
  for (const n of [1, 3]) {
    const [seg] = buildStack(wasm, couponSpec("strut", 1.2));
    const m = addMarks(wasm, seg.mesh, n);
    const parts = m.decompose(); assert.equal(parts.length, 1); parts.forEach((p) => p.delete());
    assert.ok(m.volume() < seg.mesh.volume() - n * 0.5, "notches remove material");
    assert.equal(m.boundingBox().max[2], COUPON.L);
  }
});
