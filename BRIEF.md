# Project brief: Lattice-spring lab

Universal parametric generator for 3D-printed compression springs, with a rate
calculator, a calibration loop and a hands-on learning layer.

This is a living document: update it as decisions are made. Decisions taken
after the original brief are logged at the end, and they override the text
above them where the two differ.

## Purpose and scope
A free, browser-based tool for designing, estimating, printing and calibrating
3D-printed lattice-tube COMPRESSION springs, primarily for vehicle suspension.
The tool is UNIVERSAL: not tied to any vehicle model or even vehicle type.
Example use cases to show in README/UI (none privileged): bicycle/e-bike/motorcycle
fork and shock springs, scooters, RC vehicles, seat posts, machine feet, general
mechanical compression springs, prototyping a spring setup before buying metal springs.

Two equal goals:
1. Practical generator with honest, calibratable rate estimates (N/mm).
2. An "experiment kit" for learning how springs and suspension work hands-on:
   design → predict → print → measure → compare. Pedagogy is a core requirement.

Credit for inspiration (README only, not in the tool's framing): u/dyebhai's post on
r/functionalprint, "I couldn't buy better forks/springs for my motorcycle, so I printed
some!" — printed lattice fork springs, ~3000 miles without visible degradation.

Match the architecture and conventions of the existing tools
(Dthgrnds/DIY-activated-charcoal-tool, Dthgrnds/wave-wall-tool, tools.tilvik.com):
single self-contained, offline-capable HTML file, MIT license, STL/3MF export,
README with images and an honest "tested / untested" section.

## Phase 1 — Generator (keep geometry simple to generate)
Common parameters (mm): outer diameter D_o, wall thickness t_r, length L, solid end
rings (height each end), segment mode (N segments with individual parameters),
optional interlock between segments (bayonet/twist-lock, self-centering, negligible
added stiffness).

Two modes:
- A. Rhombic/diamond lattice (two families of counter-rotating helical struts),
  generated as mesh in the tool. Params: cells around circumference (integer),
  strut angle θ, strut width w. Analytical stiffness model exists.
- C. Slicer-infill mode: export only a solid tube envelope (+ end rings) plus
  recommended slicer settings (0 walls, gyroid infill X %, top/bottom only in end
  rings; give instructions for at least OrcaSlicer, PrusaSlicer, Cura).
  Initially gyroid only. LATER: selectable infill types (each with its own empirical
  model and calibration). Design the data model for this from the start.
Do NOT generate gyroid/TPMS meshes in the tool.
Architecture must allow adding lattice types later.

Printability checks: strut width < 2× nozzle width, overhang limits (mode A),
L/D_o buckling warning when the spring is unguided (inside a tube it is guided).

UI: live 3D preview, presets as JSON, export STL + 3MF (per-segment objects so
material/color can be assigned per segment in the slicer).

## Phase 2 — Spring-rate estimator
Unroll the wall into a flat cellular sheet of width π·D_mean, thickness t_r, height L.
k = E* · (π · D_mean · t_r) / L  [N/mm].

- Mode A: Gibson & Ashby "Cellular Solids" ch. 4, in-plane honeycomb stiffness,
  loading along tube axis: E*/E_s = C · (w/l)^n · g(θ), defaults C=1, n=3
  (bending-dominated struts). Verify the angle convention, document it in code,
  unit-test against a hand-calculated case.
- Mode C: E*/E_s = C · ρ_rel^n, ρ_rel ≈ infill fraction. Defaults C=1, n=2
  (Gibson–Ashby open-cell foam). Published gyroid exponents vary (~1.5–2.5) —
  label defaults as rough guesses; calibration replaces them.
- Series segments: 1/k_total = Σ 1/k_i. Parallel (nested tubes): k_total = Σ k_i.
- Densification travel per segment: strain ≈ 1 − 1.4·ρ_rel (rough).
- Force–displacement curve for the stack, piecewise: segments drop out at
  densification → progressive curve. Plot it, with preload from installed vs free length.
- Always show an uncertainty band (default ±50 % uncalibrated, narrowed by calibration).

Material table (editable JSON): name, brand, Shore hardness, starting E_s
(datasheet, marked "rough — calibrate"), Tg, softening / heat-deflection temperature,
recommended max service temperature, notes.

## Phase 3 — Calibration loop
Calibration record = exact parameter set + material + print settings (nozzle, layer
height, line width, temperature, flow, infill % and type in mode C).

Input methods (design as pluggable sources, see "Future" below):
- Manual: (compression mm, force) pairs; force in N or kg from a scale (×9.81).
- Manual series-comparison: (reference spring k, reference compression, test
  compression) → k_test = k_ref · x_ref / x_test.
Loading AND unloading points encouraged.
Protocol shown in UI: precondition 3–5 full cycles (Mullins effect), fixed hold time
before reading (e.g. 10 s, creep), guided setup (vise/drill press + kitchen scale +
calipers).

Processing:
- Linear fit over selected range → k_meas, R², nonlinearity.
- Hysteresis: area between loading/unloading curves = energy lost per cycle (J) and
  % of stored energy. Show "heat input ≈ J/cycle × cycles/s = W" at a user-entered
  frequency. State clearly: heat INPUT, not temperature (cooling not modeled).
- Correction: 1 sample → fit C only. ≥3 samples with varying w/l or ρ_rel → fit C
  and n by log-linear least squares. Store per (mode, infill type, material, print
  profile). Show residuals.
- Calibration coupon generator: short segments with systematically varied strut
  width / infill % for efficient calibration.
- Calibration library export/import as JSON with a documented, versioned schema
  (future community dataset and future measurement tools will write to it).

## Phase 4 (later) — Inserts for stock coil springs
Input stock spring (wire d, coil OD, pitch, active coils, rate). Generate clip-on
spacers/dampers between coils. Rigid spacer blocking m coils:
k_new = k · n_active / (n_active − m). Elastic insert: own spring in parallel with
the blocked coil section; reuse Phase 2/3.

## Learning layer (applies to ALL phases — core requirement)
Every parameter and every output gets:
- Plain-language one-liner (what it is)
- Physical meaning (what happens inside the material)
- "If you increase it…" with live sensitivity computed from the current model,
  e.g. "k ∝ w³: +10 % width → +33 % stiffness"
- Expandable "show the math" with formula and assumptions
- Glossary link
Keep all texts in a separate content file, editable without touching code.
Examples in texts must stay vehicle-neutral or vary.

Visual aids: 2D animated unit cell showing struts bending (schematic, not FEA);
live force–displacement plot; highlight which segment in a stack is working /
has bottomed out.

Experiment cards (predict–observe–explain): question → user enters prediction →
tool generates print set → user measures → tool compares prediction, model and
measurement and explains differences. Initial set:
1. Cube law: same spring, three strut widths — how much stiffer?
2. Series: stack two identical segments — what happens to k?
3. Parallel: nest two tubes — what happens to k?
4. Progressive stack: soft + hard segment — find the knee in the curve.
5. Preload: same spring, different installed length — what changes, what doesn't?
6. Hysteresis & heat: compress fast 50 times, measure temperature; compare loading
   vs unloading curves.
7. Creep: leave compressed overnight, measure free-length loss.
8. Infill pattern vs lattice at equal density — same k or not?
Every experiment result is also stored as calibration data.

## Safety & thermal warnings (UI + README)
- Printed springs in vehicle suspension are experimental; failure can cause loss of
  control. Inspect regularly; track free length over time (set/creep).
- Repeated compression generates heat via hysteresis. Material-specific:
  - Rigid filaments (PLA ~60 °C, PETG ~80 °C Tg): above Tg stiffness collapses and
    parts deform permanently — Tg is the hard limit.
  - TPU/elastomers are already above Tg at room temperature; risk is gradual
    stiffness loss and accelerated creep/permanent set as temperature rises.
    Use max service temperature, not Tg.
  - Dark filament in sun and nearby heat sources (motor, brakes, exhaust) add to this.
- Suggested checks: IR thermometer right after use, free-length measurement over time.

## Engineering requirements
- Units everywhere, metric internally.
- Math in plain, tested functions separate from UI; small test suite.
- README: purpose (universal), models and assumptions, calibration how-to, experiment
  cards, tested / untested, credits.

## Future (separate project — only prepare hooks now)
Printable, scale-free N/mm gauge: a rigid-material flexure (PETG/PLA, not TPU) with
embossed fiducials (e.g. ArUco markers). User calibrates their own print with known
weights (e.g. water bottles 0.5/1/1.5 L ≈ 0.5/1/1.5 kg, ≥3 points to reveal
nonlinearity), then measures test springs by series comparison. Photos → image
analysis reads deflections → writes records in the calibration JSON schema.
Hook now: pluggable measurement-source interface + versioned calibration schema.

## Work order
1. ~~Read existing repo, propose architecture, wait for OK.~~ Done 2026-12-11
   (ARCHITECTURE.md approved).
2. Phase 1 (mode C first, then mode A). Stop for review. — Built 2026-12-11,
   awaiting review.
3. Phase 2 + learning texts for all Phase 1–2 parameters. Stop for review.
4. Phase 3 + experiment cards 1–3. Stop for review.
5. Remaining experiment cards, then Phase 4.

## Decision log
- 2026-12-11 — Architecture in ARCHITECTURE.md approved.
- 2026-12-11 — Repo: public `Dthgrnds/printable-springs-tool` on GitHub Pages,
  local folder `~/Documents/PrintableSpringsTool`.
- 2026-12-11 — Rates are shown in N/mm, kgf/mm and lbf/in (N/mm internally).
- 2026-12-11 — **English only.** No Swedish or i18n layer. Texts still live in
  one content file (`content/en.json`), editable without touching code.
- 2026-12-11 — The calibration library lives only in the browser
  (localStorage) and can be exported and imported as JSON. Nothing is sent
  anywhere.
- 2026-12-11 — Phase 1: the model rebuilds automatically (debounced) on every
  edit, because a build takes under a second. The twist-lock is a 3-lug
  bayonet in the end rings (needs t_r ≥ 4.1 mm and an upper bottom ring
  ≥ 5.3 mm). Mode C end rings: height-range modifiers in Orca/Prusa, a
  ring-modifier STL for Cura.
- 2026-12-11 — The default preset is a generated rhombic lattice (40 mm test
  tube). Three sample springs at the top of the page give a feel for size:
  moped/small motorcycle fork, 1/8 RC off-road shock, mountain-bike rear coil
  shock. The 3D view shows an AA battery and a 10 mm grid for scale.
- 2026-12-11 — Fourth sample: an anti-vibration foot (gyroid infill), which
  the user picked.
- 2026-12-11 — The user asked for a ballpark spring rate for known filaments
  ahead of Phase 2. Done as a first cut of the Phase 2 model (core/model.js,
  data/materials.json, rate panel). Each sample is tuned to land inside a
  typical stock range, and the fork and mountain-bike samples use TPU 75D,
  because TPU 95A can't reach those rates at those sizes with usable travel.
  Phase 2 still owes the force–displacement plot, the learning texts and the
  thermal warnings.
- 2026-12-11 — Standard test coupon (user's idea): Ø 40 × 24 mm, wider than
  tall, so it stands on a table and is tested without a jig. Fixed shape (12
  cells, θ about 47°, t_r 5, 2 mm rings). Sets vary strut width or gyroid
  infill %; notches number them. The page predicts the kg for 1/2/3 mm. This
  is the Phase 3 "calibration coupon generator"; entering measurements and
  fitting is still Phase 3.
- 2026-12-11 — Simple coupon calibration added ahead of Phase 3 (user's
  request): readings per coupon → measured k (least squares through zero),
  correction factor = geometric mean of measured/predicted (C only), measured
  vs model exponent reported, optional correction of the spring rate with a
  band of 2σ (at least 15 %). Readings are kept in localStorage and can be
  downloaded as JSON (schema "lattice-spring-lab/coupon-measurements" v1).
  The full Phase 3 calibration-library schema is still to do.
- 2026-12-11 — "Assumptions and sources" section at the bottom of the page and
  in ASSUMPTIONS.md (generated from content/en.json), for contributors. The
  user is looking for contributors.
- 2026-12-11 — Test coupons get a built-in scale (user's idea; the default,
  and optional): two scale posts on a foot joined to the bottom ring, 0–3 mm
  ticks every 0.5 mm, an index groove on a taller (8 mm) top ring, and the
  post tops as a hard stop at 3.5 mm. You put a 1 L milk carton on top and
  read the scale from the side or a photo. The lattice zone is unchanged
  (coupon v2: Ø40 × 30 mm with the scale, × 24 without). Defaults and
  suggestions now aim for 0.6–2.8 mm under one carton. Future: read the scale
  from a photo automatically (ties in with the fiducial-gauge idea).
- 2026-12-11 — The scale's 0.2–0.4 mm grooves were too small to read (user).
  Replaced by a silhouette scale: 1 mm deep 45° saw teeth on the post heads
  (tips at 0 and 2 mm, notches at 1 and 3 mm) and a 1 mm V-groove round the
  top ring as the pointer, read from the front against a light background.
  The head-to-ring gap is now 2 mm, so the tooth tips are 1 mm from the ring.
- 2026-12-11 — The credit to u/dyebhai now also appears on the page (user's
  decision, overriding "README only"): an italic grey line under the title
  thanking them for the inspiration, the iterative experiments and the field
  testing. It links to the Reddit profile.
- 2026-12-11 — Credit line reworded in a formal, article-style tone: the experiments are a thorough proof of concept, not proof that the method works.
- 2026-12-11 — Automatic photo reading of the coupon scale (user's idea),
  steps 1–2 of 3:
  - **Geometry:** sight slots (flat 45° hexagons through the post heads, lit
    only when the camera is level) and coupon-number notches on the posts'
    outer edges.
  - **Reader:** `core/photoread.js` fits the tooth faces and the V flanks with
    sub-pixel edges, gets the scale from the 1 mm teeth and the roll from the
    outer edges.
  - **Tests:** against synthetic photos from the exact silhouette
    (`test/synth-photo.mjs`).
  - **Load riser:** found that a carton hides the scale when the photo is ~2°
    off level, so a Ø 40 × 15 mm riser was added.
  - **Page:** a minimal photo panel fills the measurement table.
  - **Next:** real photos of a printed coupon from the user; then step 3 (the
    calibration flow with more loads, unloading and an exponent fit).
