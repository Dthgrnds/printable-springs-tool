// Build stacks in Node and check they are single closed solids of the right size.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "../vendor/manifold.js";
import { buildStack } from "../core/geometry.js";
import { defaultSpec, newSegment, analyze } from "../core/spec.js";

const wasm = await Module({ wasmBinary: readFileSync(new URL("../vendor/manifold.wasm", import.meta.url)) });
wasm.setup();

function check(spec, name) {
  const t0 = performance.now();
  const segs = buildStack(wasm, spec);
  const ms = performance.now() - t0;
  for (const s of segs) {
    const m = s.mesh, bb = m.boundingBox();
    const shells = m.decompose(); const n = shells.length; shells.forEach((x) => x.delete());
    assert.equal(m.status(), "NoError", `${name} ${s.name} status`);
    assert.equal(n, 1, `${name} ${s.name} one shell`);
    assert.ok(Math.abs(bb.min[2]) < 1e-6, `${name} ${s.name} sits on z = 0`);
    assert.ok(Math.abs(bb.max[0] - bb.min[0] - spec.D_o) < 0.05, `${name} ${s.name} diameter`);
    const L = spec.segments[s.index].L;
    const spig = spec.interlock && s.index < segs.length - 1 ? 4 : 0;
    assert.ok(Math.abs(bb.max[2] - (L + spig)) < 1e-3, `${name} ${s.name} height ${bb.max[2]} vs ${L + spig}`);
  }
  return { segs, ms };
}

test("mode C envelope: plain annulus, genus 1, exact volume", () => {
  const spec = defaultSpec();
  const { segs } = check(spec, "C");
  const s = spec.segments[0], m = segs[0].mesh;
  assert.equal(m.genus(), 1);
  const vol = Math.PI * ((spec.D_o / 2) ** 2 - (spec.D_o / 2 - s.t_r) ** 2) * s.L;
  assert.ok(Math.abs(m.volume() / vol - 1) < 0.002, "volume within polygon error");
  assert.ok(segs[0].ringModifier, "ring modifier for Cura");
});

test("mode A lattice: one shell, holes counted by genus", () => {
  const spec = { ...defaultSpec(), segments: [newSegment("rhombic", { L: 40 })] };
  const a = analyze(spec).segments[0].derived;
  const { segs, ms } = check(spec, "A");
  const N = spec.segments[0].params.cells;
  // N·R whole holes + N·(R+1) half holes on the node rows, + 1 for the tube
  assert.equal(segs[0].mesh.genus(), N * a.rows + N * (a.rows + 1) + 1);
  assert.ok(ms < 5000, `built in ${ms.toFixed(0)} ms`);
});

test("interlocked mixed stack: three segments, each one solid", () => {
  const spec = { ...defaultSpec(), interlock: true, segments: [
    newSegment("rhombic", { t_r: 5, L: 30, ringTop: 4 }),
    newSegment("infill:gyroid", { t_r: 5, L: 30, ringBottom: 6, ringTop: 4 }),
    newSegment("rhombic", { t_r: 5, L: 30, ringBottom: 6 }),
  ] };
  assert.ok(analyze(spec).ok, JSON.stringify(analyze(spec).stack));
  check(spec, "lock");
});

test("interlock refused when the wall is too thin", () => {
  const spec = { ...defaultSpec(), interlock: true, segments: [newSegment(), newSegment()] };
  spec.segments.forEach((s) => (s.t_r = 3));
  const r = analyze(spec);
  assert.equal(r.ok, false);
  assert.ok(r.stack.some((c) => c.key === "warn.interlockWall"));
});

test("twist-lock: stacked parts do not collide at entry, mid-turn and locked", async () => {
  const { INTERLOCK } = await import("../core/spec.js");
  const spec = JSON.parse(readFileSync(new URL("../data/presets/03-two-stage-stack.json", import.meta.url)));
  const [a, b] = buildStack(wasm, spec);
  for (const ang of [0, -INTERLOCK.turn / 2, -INTERLOCK.turn]) {
    const top = b.mesh.rotate([0, 0, ang]).translate([0, 0, b.stackZ]);
    const hit = a.mesh.intersect(top);
    assert.ok(hit.volume() < 1e-3, `overlap ${hit.volume().toFixed(3)} mm³ at ${ang}°`);
    hit.delete(); top.delete();
  }
  // and the lugs would collide with a socket rotated off the entry slot
  const wrong = b.mesh.rotate([0, 0, INTERLOCK.turn]).translate([0, 0, b.stackZ]);
  assert.ok(a.mesh.intersect(wrong).volume() > 1, "lugs must be blocked outside the slots");
});
