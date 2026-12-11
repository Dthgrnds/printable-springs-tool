// Mode A: rhombic (diamond) lattice tube.
//
// Two families of counter-rotating helical struts. Everything is defined on the
// UNROLLED wall: a flat sheet of width P = π·D_mean (u, around the tube) and
// height Lz (v, along the tube axis = the load direction).
//
// ANGLE CONVENTION (used everywhere in this tool):
//   θ is the strut angle measured FROM THE CIRCUMFERENTIAL DIRECTION (u).
//   θ → 0°: struts run around the tube (very soft axially).
//   θ → 90°: struts run along the axis (very stiff axially).
//   In print orientation (tube axis vertical) θ is also the strut angle from
//   the bed, so the overhang check compares θ with the printer's limit.
//   This is Gibson & Ashby's honeycomb angle θ (Cellular Solids, ch. 4) with
//   x1 = circumferential, x2 = axial, and vertical wall h = 0 (a diamond cell).
//
// Cell layout on the sheet: N cells around, R rows along the axis.
//   cell pitch around   s = P / N
//   cell pitch along    h = Lz / R          (R is rounded so whole rows fit)
//   actual angle        θ = atan(h / s)      (may differ from the requested one)
//   strut length        l = √((s/2)² + (h/2)²)  (node to node)
//   Nodes sit at (i·s, j·h) and ((i+½)·s, (j+½)·h); the end rings meet the
//   lattice at a row of nodes.
// The strut width w is measured perpendicular to the strut, in the sheet, at
// the mean diameter.

const DEG = Math.PI / 180;

export const rhombic = {
  id: "rhombic",
  kind: "mesh",
  // Phase 2 model defaults: bending term C·(w/l)^n·g(θ).
  defaultFit: { C: 1, n: 3 },
  label: "Rhombic lattice (generated)",
  params: [
    { id: "cells", unit: "", int: true, min: 3, max: 60, step: 1, default: 12 },
    { id: "theta", unit: "°", min: 20, max: 80, step: 0.5, default: 55 },
    { id: "strut", unit: "mm", min: 0.3, max: 10, step: 0.05, default: 1.6 },
  ],

  derived(seg, common) {
    const { cells: N, theta, strut: w } = seg.params;
    const Dm = common.D_o - seg.t_r;
    const P = Math.PI * Dm;
    const Lz = seg.L - seg.ringBottom - seg.ringTop;
    const s = P / N;
    const R = Math.max(1, Math.round(Lz / (s * Math.tan(theta * DEG))));
    const h = Lz / R;
    const th = Math.atan2(h, s);
    const l = Math.hypot(s / 2, h / 2);
    const wl = w / l;
    // Fraction of the wall area that is strut (Gibson & Ashby, h = 0):
    // ρ_rel = (w/l) / (sin θ · cos θ). Overlap at the nodes is ignored, so
    // this overestimates for fat struts; capped at 1.
    const rhoRel = Math.min(1, wl / (Math.sin(th) * Math.cos(th)));
    // Diamond hole between the struts: similar to the cell diamond, each side
    // pulled in by w/2. Distance from cell centre to a side = (s/2)·sin θ.
    const inset = 1 - (w / 2) / ((s / 2) * Math.sin(th));
    return { Dm, P, Lz, s, rows: R, h, thetaActual: th / DEG, l, wOverL: wl, rhoRel, holeScale: inset };
  },

  // E*/Es along the tube axis (Gibson & Ashby ch. 4, h = 0), with θ from the
  // circumferential direction as documented at the top of this file:
  //   bending     E_b/Es = C·(w/l)^n · sin θ / cos³ θ     (G&A ch. 4, E2* with h = 0: n = 3, C = 1)
  //   stretching  E_s/Es = (w/l) / (sin θ · cos θ)         (axial strain of the struts)
  // The two act in series: 1/E* = 1/E_b + 1/E_s. Calibration changes C and n
  // of the bending term only.
  modulus(seg, common, d, fit = this.defaultFit) {
    const th = d.thetaActual * DEG, s = Math.sin(th), c = Math.cos(th);
    const bend = fit.C * d.wOverL ** fit.n * s / c ** 3;
    const stretch = d.wOverL / (s * c);
    return { ratio: 1 / (1 / bend + 1 / stretch), bend, stretch };
  },

  checks(seg, common, printer, d) {
    const out = [];
    const w = seg.params.strut;
    if (d.Lz <= 0) out.push({ level: "error", key: "warn.noLatticeZone" });
    if (d.holeScale <= 0.05) out.push({ level: "error", key: "warn.strutsFillCell", values: { w } });
    if (w < 2 * printer.nozzle) out.push({ level: "warn", key: "warn.strutThin", values: { w, n: printer.nozzle } });
    if (d.thetaActual < printer.overhangLimit) out.push({ level: "warn", key: "warn.overhang", values: { a: d.thetaActual, lim: printer.overhangLimit } });
    if (Math.abs(d.thetaActual - seg.params.theta) > 0.05) out.push({ level: "info", key: "info.thetaSnapped", values: { want: seg.params.theta, got: d.thetaActual, rows: d.rows } });
    if (w > seg.t_r) out.push({ level: "info", key: "info.outOfPlane", values: { w, t: seg.t_r } });
    return out;
  },

  // The cutters for the holes, as one Manifold in world coordinates, or null.
  // zBase is where this segment's lattice zone starts. The caller subtracts
  // the result from the solid tube and clips it to the lattice zone itself.
  holes(wasm, seg, common, d, zBase) {
    const { CrossSection, Manifold } = wasm;
    if (d.Lz <= 0 || d.holeScale <= 0.05) return null;
    const trash = [];
    const keep = (o) => (trash.push(o), o);
    const a = (d.s / 2) * d.holeScale, b = (d.h / 2) * d.holeScale;
    const rIn = common.D_o / 2 - seg.t_r - 1, rOut = common.D_o / 2 + 1;
    const Rm = d.Dm / 2;
    // One diamond prism in sheet coordinates (x = u, y = v, z = radius).
    const diamond = keep(new CrossSection([[[a, 0], [0, b], [-a, 0], [0, -b]]]));
    const prism = keep(keep(diamond.extrude(rOut - rIn)).translate([0, 0, rIn]));
    // Refine so the hole follows the cylinder once warped (≤ 0.75 mm edges).
    const fine = keep(prism.refineToLength(0.75));
    const parts = [];
    const N = seg.params.cells;
    for (let j = 0; j <= d.rows; j++) {
      for (let i = 0; i < N; i++) {
        // half-shifted holes on the node rows, whole ones between them
        parts.push(keep(fine.translate([(i + 0.5) * d.s, j * d.h, 0])));
        if (j < d.rows) parts.push(keep(fine.translate([i * d.s, (j + 0.5) * d.h, 0])));
      }
    }
    // The prisms are disjoint, so compose (no boolean) is exact and fast.
    const flat = keep(Manifold.compose(parts));
    const wrapped = flat.warp((p) => {
      const ang = p[0] / Rm, v = p[1], r = p[2];
      p[0] = r * Math.cos(ang); p[1] = r * Math.sin(ang); p[2] = zBase + v;
    });
    trash.forEach((o) => o.delete());
    return wrapped;
  },
};
