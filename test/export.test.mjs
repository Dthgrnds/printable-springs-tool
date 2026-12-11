import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Module from "../vendor/manifold.js";
import { buildStack, meshData } from "../core/geometry.js";
import { defaultSpec, newSegment } from "../core/spec.js";
import { stl, threeMF, zip, crc32, layoutRow } from "../core/export.js";

const wasm = await Module({ wasmBinary: readFileSync(new URL("../vendor/manifold.wasm", import.meta.url)) });
wasm.setup();
const dir = mkdtempSync(join(tmpdir(), "spring-export-"));

test("crc32 known value", () => assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926));

test("zip opens with the system unzip", () => {
  const f = join(dir, "t.zip");
  writeFileSync(f, zip([{ name: "a.txt", data: new TextEncoder().encode("hello") }, { name: "d/b.txt", data: new Uint8Array(1000) }]));
  const out = execFileSync("unzip", ["-t", f]).toString();
  assert.match(out, /No errors detected/);
});

test("STL size and 3MF with one object per segment", () => {
  const spec = { ...defaultSpec(), segments: [newSegment("rhombic"), newSegment()] };
  const segs = buildStack(wasm, spec);
  const meshes = segs.map((s) => ({ name: s.name, ...meshData(s.mesh) }));
  const b = stl(meshes[0]);
  assert.equal(b.length, 84 + 50 * meshes[0].indices.length / 3);
  const offs = layoutRow(meshes.map(() => spec.D_o / 2));
  const f = join(dir, "t.3mf");
  writeFileSync(f, threeMF(meshes.map((m, i) => ({ ...m, offset: offs[i] }))));
  assert.match(execFileSync("unzip", ["-t", f]).toString(), /No errors detected/);
  const model = execFileSync("unzip", ["-p", f, "3D/3dmodel.model"], { maxBuffer: 1 << 28 }).toString();
  assert.equal((model.match(/<object /g) || []).length, 2);
  assert.equal((model.match(/<item /g) || []).length, 2);
});
