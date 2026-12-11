// Every built-in preset passes the checks; the first one (the page default) is a generated lattice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { analyze } from "../core/spec.js";

const dir = new URL("../data/presets/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const presets = files.map((f) => [f, JSON.parse(readFileSync(new URL(f, dir)))]);

test("all presets pass the checks", () => {
  for (const [f, p] of presets) assert.ok(analyze(p).ok, f);
});
test("default preset is a rhombic lattice", () => {
  assert.ok(presets[0][1].segments.every((s) => s.type === "rhombic"), presets[0][0]);
});
test("three sample springs with a description", () => {
  const s = presets.filter(([, p]) => p.sample);
  assert.equal(s.length, 3);
  for (const [f, p] of s) assert.ok(p.description?.length > 40, f);
});
