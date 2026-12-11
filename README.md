# Lattice-spring lab

Design, print and (soon) calibrate 3D-printed **lattice-tube compression
springs** in your browser. A spring is a tube whose wall is a lattice; the
lattice bends when you compress the tube. Stack segments to make a progressive
spring, and export STL or 3MF.

![The page with a rhombic lattice spring](docs/screenshot.png)

**Use it:** open `index.html` in a browser, or the hosted copy at
<https://dthgrnds.github.io/printable-springs-tool/>. It is a single static
file (HTML, JavaScript and WebAssembly) and needs no server or internet
connection.

> **Safety.** Printed springs are experimental. In vehicle suspension a failed
> spring can cause loss of control. Inspect them often and track their free
> length over time (permanent set and creep). Repeated compression heats the
> spring. Rigid plastics lose their stiffness above their glass transition
> (PLA about 60 °C, PETG about 80 °C). TPU and other elastomers slowly lose
> stiffness and creep faster as they warm. Dark filament in the sun, and nearby
> motors, brakes or exhausts, add heat.

## What it is for

It is universal: not tied to any vehicle, or to vehicles at all. Typical uses:

- bicycle, e-bike and motorcycle fork and shock springs, and scooters
- RC vehicles, seat posts, machine and appliance feet
- general mechanical compression springs
- trying out a spring setup before buying metal springs

It is also an **experiment kit** for learning how springs work: design,
predict, print, measure, compare. The rate estimator, calibration and
experiment cards come in the next phases (see [Status](#status)).

## Sample springs

Four samples across the top of the page give a feel for what size and rate a
spring for a given job has. Each card shows the outer diameter, length, bore
and ballpark rate. The 3D view puts an AA battery and a 10 mm grid next to the
spring for scale. Each sample is tuned so that its ballpark rate falls inside
the typical range for a stock spring for that use.

| Sample | Size | Material | Ballpark | Typical stock spring |
|---|---|---|---|---|
| Moped / small motorcycle fork | Ø 25 × 280 mm, 2 segments, bore 16.6 | TPU 75D | ≈ 5.0 N/mm | 4–7 N/mm |
| 1/8 RC off-road shock | Ø 21 × 70 mm, bore 17 | TPU 95A | ≈ 1.0 N/mm | 0.7–1.4 N/mm |
| Mountain-bike rear coil shock | Ø 54 × 150 mm, bore 40 | TPU 75D | ≈ 74 N/mm | 52–105 N/mm (300–600 lbf/in) |
| Anti-vibration foot (gyroid infill) | Ø 50 × 25 mm, bore 38 | TPU 95A | ≈ 11 N/mm | 6–14 N/mm per foot, for a 10 kg machine on four feet at 8–12 Hz |

There is a lesson in the materials column. At fork and bike-shock sizes, TPU
95A cannot reach a stock rate and still leave travel: the lattice would have
to be nearly solid. A stiffer filament (TPU 75D) gets there with an open
lattice.

The page opens on a 40 mm rhombic test tube. The Presets menu also has a
gyroid test tube of the same size and a two-stage stack.

## Ballpark spring rate

The rate panel shows an estimate in N/mm, kgf/mm and lbf/in, with a ±50 %
range. Next to it is the travel before the lattice packs solid, and the force
at that point. When the spec comes from a sample, a log-scale bar compares the
design with the typical stock range.

How it is worked out: the tube wall is unrolled into a flat lattice sheet
(width π·D_mean, thickness t_r, lattice length Lz; the end rings count as
rigid), and

    k = E* · π · D_mean · t_r / Lz

- **Rhombic:** E*/Es is struts bending, (w/l)³ · sin θ / cos³ θ (Gibson &
  Ashby, *Cellular Solids* ch. 4, with no vertical walls), in series with the
  struts stretching, (w/l) / (sin θ cos θ). θ is measured from the
  circumferential direction.
- **Gyroid infill:** E*/Es = ρ², taking ρ as the infill fraction (the open-cell
  foam law; published exponents for gyroid run from about 1.5 to 2.5).
- Segments in series: 1/k = Σ 1/k_i. A segment packs solid at a strain of about
  1 − 1.4·ρ. In a stack the soft segments bottom out first, so the curve is
  progressive.

**Materials** (`data/materials.json`; the stiffness of the solid filament,
rough, to be calibrated):

| Material | Es | Source |
|---|---|---|
| TPU 85A | 12 MPa | NinjaFlex datasheet |
| TPU 95A | 26 MPa | NinjaTek Cheetah datasheet; Polymaker PolyFlex TPU95 lists 29–34 MPa |
| TPU by Shore A | Gent's formula | good for about 40–90A; overshoots above 90A (95A → 44 MPa) |
| TPU 75D | 396 MPa | NinjaTek Armadillo datasheet |
| PETG | 2000 MPa | typical datasheets, 1.5–2.1 GPa |
| PLA | 3000 MPa | typical datasheets, 2.3–3.5 GPa |

These are datasheet values for solid test bars. Printed lattices are usually
softer (layer bonding, under-extrusion, rounded nodes), so treat the estimate
as ±50 % until calibrated. Calibration comes in Phase 3.

## Test coupons

Short, wide test rings that stand on a table on their own. They can't tip
over or buckle, so you need no jig. Print a set that varies one thing:

- **strut width**, rhombic lattice (default 1.0 / 1.2 / 1.4 mm), or
- **infill %**, slicer gyroid (default 10 / 12 / 14 %),

in the spring's material. Every coupon has the same lattice (Ø 40 mm, 20 mm
lattice zone, 12 cells, about 47°, 5 mm wall), so results compare between
your own prints and with other people's. Notches in the top ring number them
(1 notch = coupon 1).

**Built-in scale (default).** Each coupon carries its own gauge, read in
silhouette:

- **Posts:** two scale posts stand beside the coupon, joined only to the
  bottom ring. Each post head has a row of 1 mm deep, 45° saw teeth pointing
  at the ring: tips at 0 and 2 mm, notches at 1 and 3 mm.
- **Pointer:** a V-groove round a taller solid top ring, which moves down with
  the load.
- **Reading:** put a 1 L milk carton (about 1.03 kg) straight on top. Look
  from the front against a light background, or take a level photo and zoom
  in, and read where the V's point sits against the teeth on both posts. The
  compression is the reading with the load minus the reading without. The V
  and the teeth are outlines side by side in the same plane, so there is no
  parallax, and with 1 mm marks you can estimate to about 0.1–0.2 mm.
- **Stop:** the post tops sit 3.5 mm below the coupon top, so they also act
  as a hard stop.
- **Size:** the coupon is Ø 40 × 30 mm, 58 mm wide with the posts. Without
  the scale it is Ø 40 × 24 mm with the same lattice.

**Reading from photos (experimental).** The page can read the scale from a
photo by itself. Stand the coupon on a white sheet in front of a bright
background, put the printed load riser on it (Ø 40 × 15 mm, any rigid
filament) and the carton on the riser. Then take level, zoomed-in photos
without and with the load. The page finds the coupon from its outline:

- **Scale:** straight lines are fitted to the 45° tooth faces and intersected,
  which gives the zero and the pixels per millimetre in each photo. The camera
  distance doesn't matter.
- **Pointer:** the V-groove's apex is found the same way.
- **Roll:** comes from the posts' straight outer edges.
- **Coupon number:** read from 1–6 notches on the posts' outer edges.
- **Level check:** a flat sight slot through each post head lets light through
  only when the phone is level, and its lit height gives the camera's
  elevation.

Then **Fill the measurement table** turns the readings into compressions. On
synthetic photos made from the coupon's exact silhouette it reads within
0.01 mm, with up to 3° of tilt and 6° of elevation. On real prints it is
untested so far. The riser is needed because a carton reaches about 47 mm
towards the camera: without it, the carton's bottom edge hides the scale as
soon as the photo is about 2° off level. Photos are read in the browser and
never uploaded.

Some details that matter for printing:

- **Bulge clearance:** the post columns stand 6 mm clear of the coupon,
  because a rhombic lattice bulges outward when squeezed (about 3 mm at 3 mm
  of compression, estimated). Only the toothed heads, which sit beside the
  solid top ring, come close (tooth tips 1 mm away).
- **No supports:** every face is 45° or steeper.
- **Gyroid coupons:** the STL download includes a modifier mesh that keeps the
  rings and posts solid.
- **Riser:** it prints upside down, top plate on the bed, so it needs no
  supports.

![Three strut-width coupons with built-in scales](docs/coupons.png)

![Close-up, front view: the V-groove in the ring against the saw-tooth post heads](docs/coupon-scale-closeup.png)

For each coupon the page predicts the rate, the load in kg for 1, 2 and 3 mm,
and the reading under one and two 1 L cartons. In TPU 95A the default set
reads about 0.7–1.9 mm under one carton. **Suggest values for this material**
picks a set that reads 0.6–2.8 mm under one carton. For stiff filaments
(TPU 75D, PETG, PLA) it says that a carton is too light. The full test steps
are on the page.

**Your measurements:** enter one or two readings (load in kg, compression in
mm) per coupon. The page fits the measured rate, shows measured ÷ predicted
for each coupon, and reports how fast stiffness actually grows with strut
width or infill compared with the model. The average ratio becomes a
correction factor. If you tick the option, it corrects your spring's rate
(for segments of the coupons' type, in the same material) and narrows the
range to the coupons' spread, at least ±15 %. Readings stay in the browser and
can be downloaded as JSON to share.

![A set of three strut-width coupons](docs/coupons.png) 

## Two kinds of spring

| | Rhombic lattice (mode A) | Slicer infill (mode C) |
|---|---|---|
| Who builds the lattice | this tool, as a mesh | your slicer |
| What you download | the finished lattice | a solid tube + slicer settings |
| Parameters | cells around, strut angle, strut width | infill % (gyroid for now) |
| Stiffness model (Phase 2) | analytical (Gibson & Ashby) | empirical; needs calibration |

**Rhombic lattice.** Two families of helical struts wind around the tube in
opposite directions. The strut angle θ is measured from the circumferential
direction: at 0° the struts would run around the tube, at 90° along it. In
print orientation (tube upright) θ is also the strut angle from the bed, so it
is checked against your printer's overhang limit. The tool rounds the number
of cell rows so that whole rows fit between the end rings, and shows the
actual angle this gives.

![Rhombic lattice segment](docs/rhombic.png)

**Slicer infill.** The file is a plain tube. In the slicer, set 0 walls, 0 top
and bottom layers and gyroid infill, and make the end rings solid with a
height-range modifier. The page lists the settings for OrcaSlicer, PrusaSlicer
and Cura, filled in with your segment's numbers. Cura has no height-range
modifier, so the STL download includes a ring-shaped modifier mesh for each
infill segment.

## Segments and the twist-lock

A spring is a stack of segments, segment 1 at the bottom. Each segment has its
own type, wall thickness, length, end rings and lattice settings. The outer
diameter is shared. Segments in series add their softness: a soft segment
bottoms out first, which gives a progressive spring.

With **Twist-lock between segments** turned on, each joint gets a bayonet in
the end rings: a spigot with three lugs on top of the lower segment, and a
socket with L-shaped slots in the bottom ring of the upper one. Push the
segments together and twist 30° to lock. The joint centres the segments and
sits inside the rigid end rings, so it adds no spring stiffness of its own. It
needs a wall of at least 4.1 mm and a bottom ring of at least 5.3 mm on the
upper segment. The lug undersides are chamfered at 45°, so they print without
support.

![Two segments with the twist-lock, exploded](docs/stack-twist-lock.png)

## Checks

- strut width under 2 × the nozzle (too thin to print well)
- strut angle shallower than your overhang limit
- wall thinner than two line widths
- infill pattern coarser than the wall
- an unguided spring more than 2.5 × longer than wide may buckle sideways (a
  spring inside a tube or over a rod is guided)
- struts wider than the wall is thick (the rate model will not cover that)
- twist-lock wall and ring sizes

## Export

- **STL:** a zip with one STL per segment, the Cura ring modifiers, and the
  spec as JSON.
- **3MF:** one object per segment, named, so you can give each segment its own
  filament or colour in the slicer.
- **Presets:** save the spec as JSON and load it again. Four samples and three
  test presets are built in.

## Status

Phase 1 (generator) of four is done, with early parts of Phases 2 and 3.
Already in: the ballpark rate, the material table, test coupons and a simple
coupon calibration. Still to come: the force–displacement plot, explanations
for every parameter, the full calibration library (fitting the exponent as
well, and other measurement methods), experiment cards, thermal warnings, and
inserts for stock coil springs. The full brief is in
[BRIEF.md](BRIEF.md), the design in [ARCHITECTURE.md](ARCHITECTURE.md).

**Tested**

- Every segment type builds as a single closed solid of the right size, in
  Node (`node --test`) and in Chrome: mode C plain tube; mode A, with the
  number of holes confirmed by the genus; a three-segment mixed stack with
  twist-locks.
- Twist-lock fit, checked in geometry: no overlap between the parts at entry,
  halfway and locked, and the lugs are blocked when the segments are not
  aligned with the slots.
- The 3MF opens in OrcaSlicer 2.5 as separate, manifold objects; the zip and
  3MF pass `unzip -t`.
- Rate model: unit tests against hand calculations (θ = 45°, w/l = 0.1 →
  E*/Es = 1/505; the gyroid tube's k worked out by hand; series stacking;
  Gent's formula at 85A and 90A).
- Build time: up to about 1.4 s for the 280 mm two-segment fork sample.

**Untested**

- No spring from this tool has been printed or measured yet, so the rate
  estimates are unchecked against reality.
- The twist-lock clearance (0.3 mm) has not been tried on a print.
- The test coupons have not been printed. Coupons are short (two cell rows),
  so the end rings may stiffen them more than the model assumes. Calibration
  will show by how much.
- The slicer recipes follow each slicer's menus but have not been sliced and
  printed in each slicer.

## Files

- `core/`: math and geometry, with no page code; runs in Node.
  - `lattices/`: the lattice-type registry (`rhombic.js` for mode A,
    `slicer.js` for mode C). Add a type here.
  - `spec.js`: the spring spec, defaults and checks.
  - `geometry.js`: segments, end rings and twist-lock, on manifold-3d.
  - `export.js`: STL, 3MF and zip.
  - `model.js`: ballpark spring rate, travel and progressive curve.
  - `coupons.js`: the standard test coupon, sets and predictions.
  - `calibration.js`: measured rate from readings, correction factor and
    exponent.
  - `units.js`: unit conversions (N/mm, kgf/mm, lbf/in).
- `data/materials.json`: the material table (editable).
- `content/en.json`: all text shown on the page, editable without touching
  code.
- `data/presets/`: built-in presets, in the same JSON the Save button writes.
- `src/`: the page (`index.html`, `app.js`).
- `build.py`: inlines everything into `index.html` (`python3 build.py`,
  standard library only).
- `test/`: `node --test test/`.

## Assumptions, sources and contributing

Every assumption behind the calculations, each with its published source or
marked as our own judgement, is listed at the bottom of the page and in
[ASSUMPTIONS.md](ASSUMPTIONS.md) (generated from `content/en.json` by
`build.py`).

Contributions are welcome: issues and pull requests. Especially useful:

- **Coupon measurements:** print a set, measure it, and attach the JSON from
  **Download measurements** to an issue. Say which printer, slicer and
  filament brand you used.
- **Sources:** better published values for gyroid exponents, filament
  stiffness, or typical stock spring rates.
- **Slicer checks:** confirm (or correct) the OrcaSlicer, PrusaSlicer and Cura
  recipes.
- **Code:** run `node --test test/` and `python3 build.py` before a pull
  request.

## Credits

Inspired by u/dyebhai's post on r/functionalprint, "I couldn't buy better
forks/springs for my motorcycle, so I printed some!": printed lattice fork
springs, about 3000 miles without visible wear.

## Licenses

- This tool: MIT (`LICENSE`).
- Bundled: [three.js](https://threejs.org) r128 (MIT) and
  [manifold-3d](https://github.com/elalish/manifold) 3.5.5 (Apache-2.0); see
  `licenses/`.
