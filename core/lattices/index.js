// Lattice-type registry. The rest of the tool asks this registry and never
// branches on a type name. To add a type: write a module with the same shape
// (see rhombic.js / slicer.js) and add it to TYPES.
import { rhombic } from "./rhombic.js";
import { makeInfillType, INFILL_PATTERNS } from "./slicer.js";

export const TYPES = {};
for (const t of [makeInfillType("gyroid"), rhombic]) TYPES[t.id] = t;

export function getType(id) {
  const t = TYPES[id];
  if (!t) throw new Error(`unknown lattice type "${id}"`);
  return t;
}

export function defaultParams(id) {
  return Object.fromEntries(getType(id).params.map((p) => [p.id, p.default]));
}

export { INFILL_PATTERNS };
