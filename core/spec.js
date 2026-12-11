// The spring spec (what a preset stores) and the checks that need no geometry.
// Pure: runs in Node and in the page.
import { getType, defaultParams } from "./lattices/index.js";

export const SPEC_VERSION = 1;

// Bayonet / twist-lock between segments. Lives in the end rings, which the
// stiffness model treats as rigid, so it adds no stiffness of its own.
export const INTERLOCK = {
  spigotH: 4,      // how far the spigot reaches into the next segment (mm)
  spigotWall: 1.6, // radial wall of the spigot
  clearance: 0.3,  // radial and axial play
  lugDepth: 1.0,   // how far a lug sticks out of the spigot
  lugH: 2.0,       // lug height (underside chamfered 45°, so ≥ lugDepth + 0.6)
  lugs: 3,
  lugWidth: 24,    // degrees
  turn: 30,        // degrees to twist to lock
  minWall: 1.2,    // wall left outside the slots
  floor: 1.0,      // solid ring left between socket and lattice
};

export const DEFAULT_PRINTER = { nozzle: 0.4, lineWidth: 0.45, layer: 0.2, overhangLimit: 45 };

export function newSegment(type = "infill:gyroid", over = {}) {
  return { type, t_r: 4, L: 40, ringBottom: 3, ringTop: 3, params: defaultParams(type), ...over };
}

export function defaultSpec() {
  return {
    version: SPEC_VERSION,
    name: "Untitled spring",
    D_o: 40,
    guided: true,
    interlock: false,
    material: "tpu-95a",
    shoreA: 90,
    segments: [newSegment()],
  };
}

export function interlockNeeds(I = INTERLOCK) {
  return {
    wall: I.spigotWall + I.lugDepth + I.clearance + I.minWall, // minimum t_r
    ring: I.spigotH + I.clearance + I.floor,                     // minimum female ring
  };
}

// Everything that can be said about a spec without building it.
export function analyze(spec, printer = DEFAULT_PRINTER) {
  const common = { D_o: spec.D_o };
  const segs = spec.segments.map((seg, i) => {
    const type = getType(seg.type);
    const d = type.derived(seg, common);
    const checks = type.checks(seg, common, printer, d);
    if (seg.t_r < 2 * printer.lineWidth) checks.push({ level: "warn", key: "warn.thinWall", values: { t: seg.t_r, lw: printer.lineWidth } });
    if (seg.t_r >= spec.D_o / 2) checks.push({ level: "error", key: "warn.noBore", values: { t: seg.t_r, D: spec.D_o } });
    if (seg.ringBottom < 0 || seg.ringTop < 0) checks.push({ level: "error", key: "warn.negativeRing" });
    return { index: i, type, kind: type.kind, derived: d, checks };
  });
  const stack = [];
  const L = spec.segments.reduce((a, s) => a + s.L, 0);
  const slender = L / spec.D_o;
  if (!spec.guided && slender > 2.5) stack.push({ level: "warn", key: "warn.buckling", values: { ratio: slender } });
  if (spec.interlock && spec.segments.length > 1) {
    const need = interlockNeeds();
    spec.segments.forEach((s, i) => {
      if (s.t_r < need.wall) stack.push({ level: "error", key: "warn.interlockWall", values: { seg: i + 1, t: s.t_r, need: need.wall } });
      if (i > 0 && s.ringBottom < need.ring) stack.push({ level: "error", key: "warn.interlockRing", values: { seg: i + 1, h: s.ringBottom, need: need.ring } });
    });
  }
  const errors = [...stack, ...segs.flatMap((s) => s.checks)].filter((c) => c.level === "error").length;
  return { segments: segs, stack, totalLength: L, slenderness: slender, ok: errors === 0 };
}
