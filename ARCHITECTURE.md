# Lattice-spring lab: architecture

Status: approved 2026-12-11. See BRIEF.md for the brief and the decision log.

## 1. What is carried over from the existing tools

From `DIY-activated-charcoal-tool` and `wave-wall-tool`:

- **One self-contained `index.html`**, built by `python3 build.py` (standard
  library only). The build inlines the vendor libraries, the modules and (new)
  the JSON content files, so the page works offline as a local file and on
  GitHub Pages.
- **Vendor:** three.js r128 + OrbitControls for the preview; manifold-3d 3.5.5
  (WASM, base64-inlined) for geometry. Licenses go in `licenses/`.
- **Modules are ES modules with no DOM.** They run in Node for tests and are
  wrapped as `window.X` by `build.py`, using the same `classic()` wrapper.
- **Tests:** `test/*.mjs` run in Node. New here: they use `node:test` +
  `node:assert`, so `node --test` passes or fails rather than only printing
  numbers. There are still no dependencies.
- **Expensive geometry is built only on "Generate"** (as in the filter
  designer), while the numbers and curves update on every edit.
- MIT, `.nojekyll`, README with images and a Status section (tested /
  untested).

New compared with the earlier tools: **3MF export**. Neither existing tool
has it. A small "stored" zip writer (no compression, about 60 lines) plus the
3MF model XML is enough, with one `<object>` per segment.

## 2. File layout

```
index.html               built output (Pages serves this)
build.py                 inlines src/index.html + modules + content + vendor
src/index.html           page: layout, form, 3D view, plots, panels
src/ui/*.js              UI-only code (form binding, plots, unit-cell animation)

core/units.js            unit conversions (N, kgf, lbf; mm, in), formatting
core/model.js            stiffness math: unroll, k, series/parallel, curve,
                         densification, uncertainty band, sensitivities
core/lattices/index.js   lattice-type registry
core/lattices/rhombic.js mode A: params, relDensity, modulus, checks, geometry
core/lattices/slicer.js  mode C: infill types (gyroid first), empirical model,
                         slicer settings per slicer
core/calibration.js      fits (linear k, C, C+n), hysteresis, record handling
core/schema.js           calibration-library schema: validate, migrate (v1→vN)
core/sources/index.js    measurement-source registry (pluggable)
core/sources/manual.js   (x, F) pairs, N or kg
core/sources/series.js   series comparison against a reference spring
core/geometry.js         tube, end rings, segment stack, interlock (manifold)
core/coupons.js          calibration coupon sets
core/experiments.js      experiment-card logic (print sets, compare, explain)
core/export.js           STL (binary) + 3MF (per-segment objects) + zip

content/en.json          all user-facing text (see §5)
data/materials.json      editable material table (§6)
data/presets/*.json      presets (the same JSON the "save preset" button writes)

test/*.test.mjs          node --test
README.md, LICENSE, licenses/, vendor/
```

Rule: everything in `core/` is pure and testable. `src/ui/` holds only
binding and drawing.

## 3. Lattice-type registry (built for more types from the start)

Each lattice type is one object. The model, UI and calibration code never
branch on a type name; they ask the registry.

```js
{
  id: "rhombic",                 // or "infill:gyroid", later "infill:cubic", ...
  kind: "mesh" | "slicer",       // mesh = tool generates struts; slicer = envelope + settings
  params: [ { id: "cells", unit: "", int: true, min, max, default }, ... ],
  derived(p, seg)  -> { rhoRel, wOverL, l, theta, ... },
  modulus(p, seg, fit) -> { ratio, terms },   // E*/Es; fit = {C, n} or defaults
  defaultFit: { C: 1, n: 3, basis: "wOverL" },  // which variable n applies to
  checks(p, seg, printer) -> [ { level: "warn"|"error", key, values } ],
  geometry(wasm, p, seg) -> Manifold,           // mesh kind only
  slicerSettings(p, seg) -> { orca: {...}, prusa: {...}, cura: {...} } // slicer kind only
}
```

Calibration fits are stored per **(lattice type id, material id, print-profile
id)**, so each future infill type automatically gets its own C and n.

## 4. Stiffness model (Phase 2, written down now so the data model fits it)

Unrolled sheet: width `b = π·D_mean`, `D_mean = D_o − t_r`, thickness `t_r`,
height `L` (lattice part only; the end rings are treated as rigid).

`k = E* · (π·D_mean·t_r) / L`   [E* in MPa = N/mm², result in N/mm]

**Mode A, rhombic. Angle convention (to be documented in code):** x1 is the
circumferential direction and x2 is the tube axis (load direction). θ is the
strut angle **from the circumferential direction**. This is the Gibson & Ashby
ch. 4 honeycomb with vertical wall h = 0 (a diamond cell), with their θ, t → w
(the in-plane strut width) and depth → t_r.

- Cell pitch around the circumference: `s = π·D_mean / N`, so the strut length is
  `l = s / (2·cos θ)`.
- Bending (G&A eq. 4.13 with h = 0): `E2_b/Es = (w/l)³ · sin θ / cos³ θ`
- Axial stretching of the struts, added in series: `E2_s/Es = (w/l) / (sin θ·cos θ)`.
  Without this term, k goes to infinity as θ → 90°.
- Combined: `1/E* = 1/E2_b + 1/E2_s`, and the calibration factor applies as
  `C·(w/l)^n·g(θ)` to the bending term (default C = 1, n = 3).
- Relative density: `ρ_rel = (w/l) / (sin θ·cos θ)`. Note that this equals
  E2_s/Es, which is a useful consistency check in the tests.
- Hand-check unit test: θ = 45°, w/l = 0.1 → bending 0.0020, stretching 0.20,
  combined 0.00198·Es.
- The model is in-plane only. When `w > t_r` the struts may bend radially
  (out of plane) instead, so the tool shows a warning. The same applies to
  global wall buckling when `t_r` is small compared with `D_o`.

**Mode C, slicer infill:** `E*/Es = C·ρ_rel^n`, ρ_rel ≈ infill fraction,
default C = 1, n = 2, labelled "rough guess" (published gyroid values for n
are about 1.5–2.5).

**Stack:** series `1/k = Σ 1/k_i`; nested tubes in parallel `k = Σ k_i`.
Densification strain per segment is `ε_d ≈ 1 − 1.4·ρ_rel`, so the travel per
segment is `ε_d·L_i`. Force–displacement is piecewise linear: as each segment
bottoms out it leaves the series sum, which gives a progressive curve. Preload
comes from the free length minus the installed length.

**Uncertainty band:** ±50 % uncalibrated. When calibrated, it is ±2σ of the
log residuals of the matching fit, at least ±10 %.

**Sensitivities ("if you increase it…"):** computed numerically for each
parameter as the change in k for +10 % in that parameter, from the current
model. The cube-law text then comes out of the model: "+10 % width → +33 %
stiffness", or less once the stretching term starts to matter.

## 5. Content file (texts)

`content/en.json` (English only): flat keys, one entry per parameter / output / glossary
term / warning / experiment. The code refers only to keys.

```json
{
  "_meta": { "version": 1 },
  "param.strutWidth": {
    "name": "Strut width",
    "unit": "mm",
    "short": "How wide each diagonal bar of the lattice is.",
    "physics": "The struts bend like small beams when the spring is compressed; ...",
    "increase": "Wider struts resist bending much more strongly: +10 % width → {dk} stiffness right now.",
    "math": "E*/Es = C·(w/l)^n·sinθ/cos³θ ... Assumes: in-plane bending, rigid nodes, ...",
    "glossary": ["strut", "bending-dominated"]
  },
  "glossary.strut": { "term": "Strut", "text": "..." },
  "warn.strutTooThin": "Strut width {w} mm is less than 2× your nozzle ({n} mm) ...",
  "exp.cubeLaw": { "title": "...", "question": "...", "explainMatch": "...", "explainMiss": "..." }
}
```

- Placeholders such as `{dk}` and `{w}` are filled by the code with
  unit-formatted values.
- A test checks that every key the code uses exists in the file, and lists
  keys that nothing uses.
- The math is written as plain text with Unicode (no TeX library, so the page
  stays small and works offline).
- Examples rotate between bike, RC, scooter, machine foot and so on. A test
  can flag words such as "motorcycle" when they are overused.

## 6. Material table (`data/materials.json`)

```json
{ "version": 1, "materials": [
  { "id": "tpu-95a-generic", "name": "TPU 95A", "brand": "generic", "shore": "95A",
    "Es_MPa": 26, "EsSource": "datasheet, rough — calibrate",
    "Tg_C": -30, "hdt_C": null, "maxService_C": 60, "class": "elastomer",
    "notes": "..." }
]}
```

`class` (`rigid` | `elastomer`) selects which thermal limit the warnings use:
Tg for rigid plastics, max service temperature for elastomers. Users can edit
the table in the page, and the changes are stored in localStorage and can be
exported.

## 7. Calibration library schema v1 (versioned; future tools write to it)

```json
{
  "schema": "lattice-spring-lab/calibration",
  "version": 1,
  "generator": { "name": "lattice-spring-lab", "version": "0.1.0" },
  "materials":  [ /* copies of the material entries used, so records stand alone */ ],
  "profiles":   [ { "id": "p-...", "name": "0.4 nozzle TPU slow",
                    "printer": "", "slicer": "OrcaSlicer 2.5", "nozzle_mm": 0.4,
                    "layer_mm": 0.2, "lineWidth_mm": 0.45, "temp_C": 225,
                    "flow": 1.0, "infill": { "type": "gyroid", "percent": 20 } } ],
  "records": [ {
    "id": "uuid", "created": "ISO-8601",
    "spec": { "latticeType": "rhombic", "segments": [ { /* full params */ } ],
              "derived": { "rhoRel": 0.21, "wOverL": 0.12, "theta_deg": 55 } },
    "materialId": "tpu-95a-generic", "profileId": "p-...",
    "measurement": {
      "source": { "id": "manual", "version": 1 },
      "protocol": { "preconditionCycles": 4, "hold_s": 10, "ambient_C": 21 },
      "points": [ { "x_mm": 1.0, "F_N": 12.3, "phase": "load", "t_s": null } ],
      "reference": null
    },
    "results": { "k_Nmm": 11.8, "r2": 0.997, "fitRange_mm": [0.5, 6],
                 "nonlinearity": 0.04, "hysteresis_J": 0.012, "lossFraction": 0.18 },
    "experiment": { "id": "cubeLaw", "prediction": { "k_Nmm": 30 } },
    "notes": ""
  } ],
  "fits": [ { "latticeType": "rhombic", "materialId": "...", "profileId": "...",
              "C": 0.62, "n": 3.0, "nFitted": false, "recordIds": ["..."],
              "residualSigmaLog": 0.08 } ]
}
```

- The **points are the source of truth**. `results` and `fits` are recomputed
  on import; the stored values are only for reading the file by hand.
- `schema.js` validates the file and migrates old versions step by step, so a
  v1 file always loads. A bump in the major version means the meaning of a
  field changed.
- A record stores the complete parameter set, so a record from someone else
  can be rebuilt and compared.

## 8. Measurement sources (hook for the future fiducial gauge)

```js
{
  id: "manual" | "series" | (future) "fiducial-gauge",
  version: 1,
  inputSpec,                 // what the UI form needs (fields, units)
  toPoints(input) -> { points: [{x_mm, F_N, phase, t_s?}], reference?, meta }
}
```

- `series`: k_test = k_ref·x_ref/x_test. Each pair becomes a synthetic point,
  and the reference spring is stored as data.
- The future gauge returns points with `meta` (photo ids, marker
  displacements, gauge calibration). The calibration code stays the same.

## 9. Geometry approach (Phase 1)

- **Mode C:** an annular tube (solid envelope) plus end rings, as separate
  bodies per segment. Slicer instructions for OrcaSlicer, PrusaSlicer and
  Cura: 0 walls, gyroid X %, top/bottom shells only in the end rings (using a
  height-range / modifier per slicer).
- **Mode A:** draw the lattice as a 2D sheet (manifold `CrossSection`: a
  rectangle minus rhombic holes, which gives clean, closed nodes), extrude it
  by t_r, refine it, then `warp` it onto the cylinder. The result is closed
  without unioning hundreds of struts. The end rings are joined on. As your
  small-scale-first note asks, a 1-segment, low-cell proof of concept comes
  first, with timings, before the full sizes.
- **Interlock:** a bayonet with 2–3 lugs plus a conical centring lip, part of
  the end ring, and therefore outside the stiffness model.
- **3MF:** one object per segment with its name ("seg1 soft", …), so a
  material or colour can be assigned per segment in the slicer.

## 10. Checks (Phase 1)

| check | rule | level |
|---|---|---|
| strut width | w < 2 × nozzle | warn |
| overhang (A) | strut angle from the bed below the limit (default 45°, editable) | warn |
| buckling | L/D_o > ~2.5 (editable) and "unguided" ticked | warn |
| out-of-plane | w > t_r | info (model assumption broken) |
| thin wall | t_r < 2 × line width | warn |

## 11. Decisions

- Repo: public `Dthgrnds/printable-springs-tool` on GitHub Pages.
- Rates are shown in N/mm, kgf/mm and lbf/in.
- English only.
- The calibration library is kept in localStorage, with JSON export and
  import.
