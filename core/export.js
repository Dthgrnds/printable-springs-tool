// File export: binary STL, 3MF (one object per segment) and a minimal "stored"
// (uncompressed) zip writer. Input meshes are { name, positions, indices } in mm.
// No DOM; returns Uint8Arrays.

const enc = new TextEncoder();

export function stl({ name, positions, indices }) {
  const nt = indices.length / 3;
  const buf = new ArrayBuffer(84 + 50 * nt);
  const dv = new DataView(buf);
  const head = enc.encode(`lattice-spring-lab ${name || ""}`.slice(0, 80));
  new Uint8Array(buf, 0, head.length).set(head);
  dv.setUint32(80, nt, true);
  let o = 84;
  const P = (i, k) => positions[3 * indices[i] + k];
  for (let t = 0; t < nt; t++) {
    const a = 3 * t;
    const ux = P(a + 1, 0) - P(a, 0), uy = P(a + 1, 1) - P(a, 1), uz = P(a + 1, 2) - P(a, 2);
    const vx = P(a + 2, 0) - P(a, 0), vy = P(a + 2, 1) - P(a, 1), vz = P(a + 2, 2) - P(a, 2);
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const v of [nx, ny, nz]) { dv.setFloat32(o, v, true); o += 4; }
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { dv.setFloat32(o, P(a + j, k), true); o += 4; }
    o += 2;
  }
  return new Uint8Array(buf);
}

const xmlEsc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);

// objects: [{ name, positions, indices, offset: [x, y, z] }]
export function threeMF(objects, { title = "Lattice spring" } = {}) {
  const parts = [];
  const items = [];
  objects.forEach((ob, i) => {
    const id = i + 1;
    const v = [], t = [];
    for (let k = 0; k < ob.positions.length; k += 3) v.push(`<vertex x="${+ob.positions[k].toFixed(4)}" y="${+ob.positions[k + 1].toFixed(4)}" z="${+ob.positions[k + 2].toFixed(4)}"/>`);
    for (let k = 0; k < ob.indices.length; k += 3) t.push(`<triangle v1="${ob.indices[k]}" v2="${ob.indices[k + 1]}" v3="${ob.indices[k + 2]}"/>`);
    parts.push(`<object id="${id}" name="${xmlEsc(ob.name)}" type="model"><mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh></object>`);
    const [x, y, z] = ob.offset || [0, 0, 0];
    items.push(`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${x} ${y} ${z}"/>`);
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${xmlEsc(title)}</metadata>
<metadata name="Application">Lattice-spring lab</metadata>
<resources>${parts.join("\n")}</resources>
<build>${items.join("")}</build>
</model>`;
  const types = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zip([
    { name: "[Content_Types].xml", data: enc.encode(types) },
    { name: "_rels/.rels", data: enc.encode(rels) },
    { name: "3D/3dmodel.model", data: enc.encode(model) },
  ]);
}

// Lay objects out in a row on the bed, gap mm apart (bounding radius each).
export function layoutRow(radii, gap = 5) {
  let x = 0;
  return radii.map((r, i) => { if (i) x += radii[i - 1] + gap + r; return [x, 0, 0]; });
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(d) {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// files: [{ name, data: Uint8Array }] → zip, stored (no compression).
export function zip(files) {
  const chunks = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + n;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const outBuf = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let p = 0;
  for (const c of all) { outBuf.set(c, p); p += c.length; }
  return outBuf;
}
