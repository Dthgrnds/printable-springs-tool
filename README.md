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

Three samples across the top of the page give a feel for what size a spring
for a given job is. Each card shows the outer diameter, length and bore, and
the 3D view puts an AA battery and a 10 mm grid next to the spring for scale.

| Sample | Size | Why that size |
|---|---|---|
| Moped / small motorcycle fork | Ø 25 × 280 mm, 2 segments, bore 16.6 | Long and slender, inside the fork tube around the damper rod; split in two with the twist-lock so each part fits ~220 mm of printer height |
| 1/8 RC off-road shock | Ø 21 × 70 mm, bore 17 | Short and small, over the shock body |
| Mountain-bike rear coil shock | Ø 54 × 150 mm, bore 40 | Short and fat, over the shock body |

The sizes follow typical stock springs for each use. The stiffness is not
tuned yet: the rate estimator comes in Phase 2. The page opens on a 40 mm
rhombic test tube; the Presets menu also has a gyroid test tube of the same
size and a two-stage stack.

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
- **Presets:** save the spec as JSON and load it again. Three samples and three
  test presets are built in.

## Status

Phase 1 (generator) of four. Still to come: the spring-rate estimator and
force–displacement curve with an uncertainty band, explanations for every
parameter, the material table, the calibration loop and library, experiment
cards, and inserts for stock coil springs. The full brief is in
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
- Build time: up to about 0.6 s for a two-segment lattice stack.

**Untested**

- No spring from this tool has been printed yet.
- The twist-lock clearance (0.3 mm) has not been tried on a print.
- The slicer recipes follow each slicer's menus but have not been sliced and
  printed in each slicer.

## Files

- `core/`: math and geometry, with no page code; runs in Node.
  - `lattices/`: the lattice-type registry (`rhombic.js` for mode A,
    `slicer.js` for mode C). Add a type here.
  - `spec.js`: the spring spec, defaults and checks.
  - `geometry.js`: segments, end rings and twist-lock, on manifold-3d.
  - `export.js`: STL, 3MF and zip.
  - `units.js`: unit conversions (N/mm, kgf/mm, lbf/in).
- `content/en.json`: all text shown on the page, editable without touching
  code.
- `data/presets/`: built-in presets, in the same JSON the Save button writes.
- `src/`: the page (`index.html`, `app.js`).
- `build.py`: inlines everything into `index.html` (`python3 build.py`,
  standard library only).
- `test/`: `node --test test/`.

## Credits

Inspired by u/dyebhai's post on r/functionalprint, "I couldn't buy better
forks/springs for my motorcycle, so I printed some!": printed lattice fork
springs, about 3000 miles without visible wear.

## Licenses

- This tool: MIT (`LICENSE`).
- Bundled: [three.js](https://threejs.org) r128 (MIT) and
  [manifold-3d](https://github.com/elalish/manifold) 3.5.5 (Apache-2.0); see
  `licenses/`.
