// Mode C: slicer-infill springs.
//
// The tool exports only the solid tube envelope (plus end rings); the slicer
// fills it with its own infill pattern, with no walls and no top/bottom
// skins except in the end rings. The tool never builds the infill geometry.
//
// Each infill pattern is its own lattice type ("infill:<pattern>") with its
// own empirical model and its own calibration. Only gyroid is offered now;
// adding a pattern = one more entry in INFILL_PATTERNS (plus texts).

export const INFILL_PATTERNS = {
  gyroid: {
    names: { orca: "Gyroid", prusa: "Gyroid", cura: "Gyroid" },
    // Phase 2 model defaults: E*/Es = C·ρ_rel^n. Rough guesses until calibrated.
    defaultFit: { C: 1, n: 2 },
  },
};

// Settings per slicer, by the names the slicer shows in its UI.
// Values are filled in from the segment (infill %, ring heights).
function slicerRecipe(pattern, seg, printer) {
  const pct = seg.params.infill;
  const pat = INFILL_PATTERNS[pattern].names;
  const ringLayers = (h) => Math.max(1, Math.round(h / printer.layer));
  const rings = { bottom: seg.ringBottom, top: seg.ringTop, total: seg.L };
  return {
    rings,
    orca: {
      name: "OrcaSlicer",
      global: [
        ["Strength → Walls → Wall loops", "0"],
        ["Strength → Top/bottom shells → Top shell layers", "0"],
        ["Strength → Top/bottom shells → Bottom shell layers", "0"],
        ["Strength → Sparse infill → Sparse infill density", `${pct} %`],
        ["Strength → Sparse infill → Sparse infill pattern", pat.orca],
      ],
      rings: "Right-click the object → Height range Modifier. Add one range per end ring (heights below) and set in each: Wall loops 2, Sparse infill density 100 %.",
    },
    prusa: {
      name: "PrusaSlicer",
      global: [
        ["Print Settings → Layers and perimeters → Vertical shells → Perimeters", "0"],
        ["Print Settings → Layers and perimeters → Horizontal shells → Solid layers: Top", "0"],
        ["Print Settings → Layers and perimeters → Horizontal shells → Solid layers: Bottom", "0"],
        ["Print Settings → Infill → Fill density", `${pct} %`],
        ["Print Settings → Infill → Fill pattern", pat.prusa],
      ],
      rings: "Right-click the object → Height range Modifier. Add one range per end ring (heights below) and set in each: Perimeters 2, Fill density 100 %.",
    },
    cura: {
      name: "UltiMaker Cura",
      global: [
        ["Walls → Wall Line Count", "0"],
        ["Top/Bottom → Top Layers", "0"],
        ["Top/Bottom → Bottom Layers", "0"],
        ["Infill → Infill Density", `${pct} %`],
        ["Infill → Infill Pattern", pat.cura],
      ],
      rings: `Cura has no height-range modifier. Load this segment's ring-modifier STL from the download, drop it on the spring (same position), and with Per Model Settings choose "Modify settings for overlaps": Infill Density 100 %, Wall Line Count 2. (${ringLayers(seg.ringBottom)} + ${ringLayers(seg.ringTop)} layers at ${printer.layer} mm.)`,
    },
  };
}

export function makeInfillType(pattern) {
  return {
    id: `infill:${pattern}`,
    kind: "slicer",
    pattern,
    label: `Slicer infill: ${pattern}`,
    params: [
      { id: "infill", unit: "%", min: 3, max: 60, step: 1, default: 15 },
    ],
    defaultFit: INFILL_PATTERNS[pattern].defaultFit,

    derived(seg, common) {
      const Dm = common.D_o - seg.t_r;
      return {
        Dm, P: Math.PI * Dm,
        Lz: seg.L - seg.ringBottom - seg.ringTop,
        // The slicer's infill % is taken as the solid fraction. Slicers differ
        // slightly (line width vs spacing); calibration absorbs the difference.
        rhoRel: seg.params.infill / 100,
      };
    },

    // E*/Es = C·ρ_rel^n (Gibson & Ashby open-cell foam; n = 2, C = 1 are
    // rough guesses for printed gyroid; published exponents span ~1.5–2.5).
    modulus(seg, common, d, fit = INFILL_PATTERNS[pattern].defaultFit) {
      return { ratio: fit.C * d.rhoRel ** fit.n };
    },

    checks(seg, common, printer, d) {
      const out = [];
      if (d.Lz <= 0) out.push({ level: "error", key: "warn.noLatticeZone" });
      // A gyroid cell needs a few lines across the wall to be a lattice at all.
      const cellsAcross = seg.t_r / (100 * printer.lineWidth / seg.params.infill);
      if (cellsAcross < 1) out.push({ level: "warn", key: "warn.infillCoarse", values: { t: seg.t_r, pct: seg.params.infill } });
      return out;
    },

    holes: () => null,
    slicerSettings: (seg, common, printer) => slicerRecipe(pattern, seg, printer),
  };
}
