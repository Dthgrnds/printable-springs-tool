// Synthetic backlit photos of a scale coupon, for testing core/photoread.js.
// The silhouette is the exact orthographic projection of the real coupon
// geometry (Manifold.project), compressed by a known amount: the top ring
// moves down by x, the lattice is squashed. A carton and a table can be added.
import { couponSpec, indexGroove, scalePosts, loadRiser, RISER, SCALE } from "../core/coupons.js";
import { buildStack } from "../core/geometry.js";

export function synthPhoto(wasm, {
  x = 0, ppm = 30, elevation = 0, roll = 0, id = 2, carton = x > 0, table = true,
  blur = 1.0, noise = 3, seed = 1, value = 1.2, riser = carton,
} = {}) {
  const { Manifold } = wasm;
  const sp = couponSpec("strut", value);
  const L = sp.segments[0].L, ringZ = L - SCALE.ringTop;
  const [seg] = buildStack(wasm, sp);
  const groove = indexGroove(wasm, L);
  const body = seg.mesh.subtract(groove);
  const big = 500;
  const upper = body.intersect(Manifold.cube([big, big, big], true).translate([0, 0, ringZ + big / 2]));
  const lower = body.intersect(Manifold.cube([big, big, big], true).translate([0, 0, ringZ - big / 2]));
  const parts = [
    upper.translate([0, 0, -x]),
    lower.scale([1, 1, (ringZ - x) / ringZ]),
    scalePosts(wasm, L, id),
  ];
  const lift = riser ? RISER.h : 0;
  if (riser) parts.push(loadRiser(wasm).translate([0, 0, L - x]));
  if (carton) parts.push(Manifold.cube([70, 95, 60], false).translate([-35, -47.5, L - x + lift]));
  if (table) parts.push(Manifold.cube([400, 400, 5], false).translate([-200, -200, -5]));
  let scene = Manifold.union(parts);
  // camera looks along +y; roll about the view axis, then tilt for elevation
  scene = scene.rotate([0, roll, 0]).rotate([90 + elevation, 0, 0]);
  const polys = scene.project().toPolygons();
  [seg.mesh, groove, body, upper, lower, ...parts, scene].forEach((m) => m.delete());

  // frame: x −45..45 mm, z −3..L+12 (image y = −z after the rotation)
  const x0 = -45, x1 = 45, y0 = -(L + 12 + lift), y1 = 3;
  const W = Math.round((x1 - x0) * ppm), H = Math.round((y1 - y0) * ppm);
  const cov = new Float32Array(W * H);
  const edges = [];
  for (const poly of polys) for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ax = (a[0] - x0) * ppm, ay = (a[1] - y0) * ppm, bx = (b[0] - x0) * ppm, by = (b[1] - y0) * ppm;
    if (ay !== by) edges.push(ay < by ? [ay, by, ax, (bx - ax) / (by - ay)] : [by, ay, bx, (ax - bx) / (ay - by)]);
  }
  edges.sort((p, q) => p[0] - q[0]);
  const SS = 4;
  for (let r = 0; r < H; r++) for (let j = 0; j < SS; j++) {
    const yy = r + (j + 0.5) / SS, xs = [];
    for (const e of edges) { if (e[0] > yy) break; if (e[1] > yy) xs.push(e[2] + (yy - e[0]) * e[3]); }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, xs[k]), b = Math.min(W, xs[k + 1]);
      for (let px = Math.floor(a); px < b; px++) cov[r * W + px] += (Math.min(b, px + 1) - Math.max(a, px)) / SS;
    }
  }
  // grey: bright background, dark part; gaussian blur; noise
  let img = new Float32Array(W * H);
  for (let i = 0; i < img.length; i++) img[i] = 235 - 205 * Math.min(1, cov[i]);
  if (blur > 0) img = gaussian(img, W, H, blur);
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < img.length; i++) img[i] += noise * (rnd() + rnd() + rnd() - 1.5) * 2;
  return { width: W, height: H, data: img, truth: { x, ppm, id } };
}

function gaussian(src, W, H, sigma) {
  const r = Math.ceil(3 * sigma), k = [];
  let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(v); sum += v; }
  const kk = k.map((v) => v / sum), tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0; for (let i = -r; i <= r; i++) a += kk[i + r] * src[y * W + Math.min(W - 1, Math.max(0, x + i))];
    tmp[y * W + x] = a;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0; for (let i = -r; i <= r; i++) a += kk[i + r] * tmp[Math.min(H - 1, Math.max(0, y + i)) * W + x];
    out[y * W + x] = a;
  }
  return out;
}
