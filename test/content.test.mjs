// Every text key the code uses must exist in content/en.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { TYPES } from "../core/lattices/index.js";

const content = JSON.parse(readFileSync(new URL("../content/en.json", import.meta.url)));
const files = ["src/app.js", "src/index.html", "core/spec.js", ...readdirSync(new URL("../core/lattices/", import.meta.url)).map((f) => "core/lattices/" + f)];
const src = files.map((f) => readFileSync(new URL("../" + f, import.meta.url), "utf8")).join("\n");

test("all literal keys exist", () => {
  const keys = new Set([...src.matchAll(/["'`]((?:app|section|param|out|type|warn|info|slicer|export|preset|level|coupon|rate|samples|view|meas|about)\.[\w:.]*\w)["'`]/g)].map((m) => m[1]));
  const missing = [...keys].filter((k) => !(k in content));
  assert.deepEqual(missing, []);
});

test("every lattice type has its name and parameter texts", () => {
  for (const t of Object.values(TYPES)) {
    assert.ok(content["type." + t.id], "type." + t.id);
    for (const p of t.params) assert.ok(content["param." + p.id]?.short, "param." + p.id);
  }
});

test("parameter entries have name, unit and a one-liner", () => {
  for (const [k, v] of Object.entries(content)) if (/^(param|out)\./.test(k)) {
    assert.equal(typeof v.name, "string", k); assert.equal(typeof v.unit, "string", k); assert.ok(v.short, k);
  }
});

test("every coupon variable has a label", async () => {
  const { COUPON_VARIABLES } = await import("../core/coupons.js");
  for (const k of Object.keys(COUPON_VARIABLES)) assert.ok(content["coupon.var." + k], k);
});

test("every assumption's references exist, and every source is cited", () => {
  const refs = content["about.refs"], used = new Set();
  for (const it of content["about.items"]) {
    assert.ok(it.title && it.text, it.title);
    for (const r of it.refs) { assert.ok(refs[r], r); used.add(r); }
  }
  assert.deepEqual(Object.keys(refs).filter((r) => !used.has(r)), []);
});
