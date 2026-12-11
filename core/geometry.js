// Segment geometry on manifold-3d. Each segment is built in print orientation:
// upright, bottom ring on the bed (z = 0). Stacking order = spec order,
// segment 1 at the bottom.
//
// Solid tube (envelope) → minus the lattice holes (mesh types only, clipped
// to the lattice zone between the rings) → plus/minus the interlock.
import { getType } from "./lattices/index.js";
import { INTERLOCK } from "./spec.js";

const TAU = 2 * Math.PI;
const segsFor = (r) => Math.max(96, Math.ceil(TAU * r / 0.5)); // ≤ 0.5 mm chords

export function buildStack(wasm, spec, I = INTERLOCK) {
  const { Manifold, CrossSection } = wasm;
  const trash = [];
  const keep = (o) => (trash.push(o), o);
  const Ro = spec.D_o / 2;
  const n = spec.segments.length;
  const out = [];
  let z = 0;
  // A sector of a revolved (r, z) profile, from angle a0, width da (degrees).
  const sector = (pts, a0, da) => {
    const cs = keep(new CrossSection([pts]));
    const m = keep(Manifold.revolve(cs, Math.max(8, Math.ceil(segsFor(Ro) * da / 360)), da));
    return keep(m.rotate([0, 0, a0]));
  };

  spec.segments.forEach((seg, i) => {
    const type = getType(seg.type);
    const common = { D_o: spec.D_o };
    const d = type.derived(seg, common);
    const Ri = Ro - seg.t_r;
    const ring = (r0, r1) => keep(keep(CrossSection.circle(r1, segsFor(r1))).subtract(keep(CrossSection.circle(r0, segsFor(r0)))));
    let body = keep(ring(Ri, Ro).extrude(seg.L));

    const holes = type.holes ? type.holes(wasm, seg, common, d, seg.ringBottom) : null;
    if (holes) {
      keep(holes);
      const zone = keep(Manifold.cube([2 * Ro + 4, 2 * Ro + 4, d.Lz], false).translate([-Ro - 2, -Ro - 2, seg.ringBottom]));
      body = keep(body.subtract(keep(holes.intersect(zone))));
    }

    const lock = spec.interlock && n > 1;
    if (lock) {
      const c = I.clearance;
      // Male on top of every segment but the last: spigot with lugs.
      if (i < n - 1) {
        const RiN = Math.max(Ri, Ro - spec.segments[i + 1].t_r);
        const rsp = RiN + I.spigotWall;
        const spig = keep(ring(RiN, rsp).extrude(I.spigotH + 0.01)).translate([0, 0, seg.L - 0.01]);
        const z0 = seg.L + I.spigotH - I.lugH;
        const lugPts = [[rsp - 0.05, z0], [rsp + I.lugDepth, z0 + I.lugDepth], [rsp + I.lugDepth, seg.L + I.spigotH], [rsp - 0.05, seg.L + I.spigotH]];
        const lugs = [];
        for (let k = 0; k < I.lugs; k++) lugs.push(sector(lugPts, k * 360 / I.lugs - I.lugWidth / 2, I.lugWidth));
        body = keep(Manifold.union([body, keep(spig), ...lugs]));
      }
      // Female at the bottom of every segment but the first: socket + L-slots.
      if (i > 0) {
        const RiP = Math.max(Ri, Ro - spec.segments[i - 1].t_r);
        const rsp = RiP + I.spigotWall;
        const ro = rsp + I.lugDepth + c;
        const top = I.spigotH + c;
        const cuts = [keep(ring(Ri - 1, rsp + c).extrude(top + 1)).translate([0, 0, -1])];
        const slot = (r0, z0, z1, a0, da) => sector([[r0, z0], [ro, z0], [ro, z1], [r0, z1]], a0, da);
        const half = I.lugWidth / 2 + (c / rsp) * 180 / Math.PI;
        const zl = I.spigotH - I.lugH - c;
        for (let k = 0; k < I.lugs; k++) {
          const a = k * 360 / I.lugs;
          cuts.push(slot(Ri - 1, -1, top, a - half, 2 * half));          // entry, straight down
          cuts.push(slot(rsp - 0.05, zl, top, a - half, 2 * half + I.turn)); // twist to lock
        }
        cuts.forEach(keep);
        body = keep(body.subtract(keep(Manifold.union(cuts))));
      }
    }

    // Cura has no height-range modifier: a ring-shaped modifier mesh per segment.
    let ringModifier = null;
    if (type.kind === "slicer") {
      const rb = keep(ring(Ri - 0.2, Ro + 0.2).extrude(seg.ringBottom + 0.01)).translate([0, 0, -0.01]);
      const rt = keep(ring(Ri - 0.2, Ro + 0.2).extrude(seg.ringTop + 0.01)).translate([0, 0, seg.L - seg.ringTop]);
      ringModifier = Manifold.union([keep(rb), keep(rt)]);
    }

    const mesh = body.translate([0, 0, 0]); // a copy the caller owns
    out.push({ index: i, name: `seg${i + 1}`, type: type.id, mesh, ringModifier, stackZ: z, derived: d });
    z += seg.L;
  });
  trash.forEach((o) => { try { o.delete(); } catch { /* already gone */ } });
  return out;
}

// Plain triangle data (positions in mm, triangle indices) for export and view.
export function meshData(m) {
  const mesh = m.getMesh();
  const np = mesh.numProp;
  const vp = mesh.vertProperties;
  const nv = vp.length / np;
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { pos[3 * i] = vp[np * i]; pos[3 * i + 1] = vp[np * i + 1]; pos[3 * i + 2] = vp[np * i + 2]; }
  return { positions: pos, indices: new Uint32Array(mesh.triVerts) };
}
