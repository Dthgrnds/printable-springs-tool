// The photo reader against synthetic backlit photos made from the real coupon
// geometry (test/synth-photo.mjs), where the true compression is known.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "../vendor/manifold.js";
import { readScalePhoto } from "../core/photoread.js";
import { scalePosts, loadRiser, SCALE, couponHeight } from "../core/coupons.js";
import { synthPhoto } from "./synth-photo.mjs";

const wasm = await Module({ wasmBinary: readFileSync(new URL("../vendor/manifold.wasm", import.meta.url)) });
wasm.setup();

const cases = [
  { name: "unloaded", x: 0 },
  { name: "loaded", x: 2.4 },
  { name: "coarse photo (20 px/mm)", x: 1.13, ppm: 20 },
  { name: "rolled 3°", x: 1.7, roll: -3, ppm: 25 },
  { name: "6° above level", x: 1.7, elevation: 6, table: false },
  { name: "blurred and noisy", x: 1.4, blur: 2.5, noise: 10, ppm: 22, tol: 0.03 },
  { name: "coupon 5", x: 0.5, id: 5 },
];
for (const c of cases) test(`reads the scale: ${c.name}`, () => {
  const r = readScalePhoto(synthPhoto(wasm, c));
  assert.ok(r.ok, r.error);
  assert.ok(Math.abs(r.reading - c.x) < (c.tol ?? 0.01), `read ${r.reading} for ${c.x}`);
  assert.equal(r.sides.filter((s) => s.reading != null).length, 2);
  assert.equal(r.id, c.id ?? 2);
});

test("the sight slot reports the camera's elevation", () => {
  const level = readScalePhoto(synthPhoto(wasm, { x: 1, table: false }));
  assert.ok(level.sides.every((s) => s.sightLit > 0.95) && !level.warnings.includes("notLevel"));
  const high = readScalePhoto(synthPhoto(wasm, { x: 1, elevation: 10, table: false }));
  assert.ok(high.warnings.includes("notLevel"));
  assert.ok(high.sides.every((s) => Math.abs(s.elevation - 10) < 1.5), high.sides.map((s) => s.elevation).join());
});

test("without the riser a carton hides the scale when the photo is off level, and the reader says so", () => {
  const r = readScalePhoto(synthPhoto(wasm, { x: 1.7, elevation: 4, table: false, riser: false }));
  assert.equal(r.ok, false);
});

test("posts: sight slot is open, number notches are cut; riser is one solid no wider than the coupon", () => {
  const L = couponHeight(true);
  const p0 = scalePosts(wasm, L, 0), p3 = scalePosts(wasm, L, 3);
  assert.ok(Math.abs(p0.volume() - p3.volume() - 3 * 2 * SCALE.idDepth ** 2 * SCALE.postD) < 0.05);
  const xs = (20 + SCALE.gap + 20 + SCALE.standoff + SCALE.postW) / 2, zs = L - (SCALE.stop + SCALE.ringTop) / 2;
  const probe = wasm.Manifold.cube([0.5, 10, 0.5], true).translate([xs, 0, zs]);
  assert.ok(p0.intersect(probe).volume() < 1e-6, "slot is open through the head");
  const r = loadRiser(wasm), bb = r.boundingBox();
  assert.equal(r.decompose().length, 1);
  assert.ok(bb.max[0] <= 20 + 1e-6 && bb.min[0] >= -20 - 1e-6);
});
