import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "../vendor/manifold.js";
import { COUPON, COUPON_VARIABLES, couponSpec, couponPrediction, suggestValues, addMarks, couponHeight } from "../core/coupons.js";
import { analyze } from "../core/spec.js";
import { buildStack } from "../core/geometry.js";
import { G } from "../core/units.js";

const wasm = await Module({ wasmBinary: readFileSync(new URL("../vendor/manifold.wasm", import.meta.url)) });
wasm.setup();
const printer = { nozzle: 0.4, lineWidth: 0.45, layer: 0.2, overhangLimit: 45 };

test("coupon is wider than tall and the defaults pass the checks", () => {
  assert.ok(couponHeight(true) < COUPON.D_o && couponHeight(false) < COUPON.D_o);
  for (const [v, d] of Object.entries(COUPON_VARIABLES)) for (const x of d.defaults) {
    const a = analyze(couponSpec(v, x), printer);
    assert.ok(a.ok, `${v} ${x}`);
    assert.deepEqual(a.segments[0].checks.filter((c) => c.level !== "info").map((c) => c.key), [], `${v} ${x}`);
  }
});

test("TPU 95A defaults: one 1 L carton reads 0.6–2.8 mm on the scale", () => {
  for (const [v, d] of Object.entries(COUPON_VARIABLES)) for (const x of d.defaults) {
    const p = couponPrediction(couponSpec(v, x), 26);
    const mm = p.cartons[0].x;
    assert.ok(mm != null && mm >= 0.6 && mm <= 2.8, `${v} ${x}: ${mm} mm`);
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
    const L = couponHeight(true);
    const m = addMarks(wasm, seg.mesh, n, L);
    const parts = m.decompose(); assert.equal(parts.length, 1); parts.forEach((p) => p.delete());
    assert.ok(m.volume() < seg.mesh.volume() - n * 0.5, "notches remove material");
    assert.equal(m.boundingBox().max[2], L);
  }
});

test("scale coupon: one solid, posts touch the coupon only at the foot, stop below the top", async () => {
  const { SCALE, scalePosts, addScale, couponHeight } = await import("../core/coupons.js");
  for (const [v, x] of [["strut", 1.2], ["infill", 14]]) {
    const sp = couponSpec(v, x);
    const L = sp.segments[0].L;
    assert.equal(L, couponHeight(true));
    const [seg] = buildStack(wasm, sp);
    const posts = scalePosts(wasm, L);
    // above the foot, posts and coupon must not overlap
    const above = wasm.Manifold.cube([200, 200, 100], true).translate([0, 0, 50 + SCALE.foot + 0.01]);
    const hit = posts.intersect(seg.mesh).intersect(above);
    assert.ok(hit.volume() < 1e-6, `${v}: overlap ${hit.volume()}`);
    // clearance to the solid top ring at rest: posts end below L − stop
    assert.ok(Math.abs(posts.boundingBox().max[2] - (L - SCALE.stop)) < 1e-6);
    const m = addScale(wasm, seg.mesh, L);
    const parts = m.decompose(); assert.equal(parts.length, 1, v); parts.forEach((p) => p.delete());
    assert.equal(m.status(), "NoError");
    // the lattice zone is the same as the plain coupon's
    assert.equal(sp.segments[0].L - sp.segments[0].ringBottom - sp.segments[0].ringTop, couponSpec(v, x, {}, { scale: false }).segments[0].L - 4);
  }
});
