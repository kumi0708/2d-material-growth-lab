# Kime — a 2D lab for growing textures

[日本語](README.md) | English

Bark splits, leaves pile up and rot, a carpet is tied one knot at a time. This browser lab grows ten surfaces by computing how each one forms, with no photos pasted on. There are no 3D models and no three.js: everything is one flat plane, drawn from computed height and light. *Kime* (肌理) is Japanese for the grain or texture of a surface.

**Play: https://kumi0708.github.io/2d-material-growth-lab/#lang=en**

There is also an [illustrated walkthrough](docs/note/README.md) (in Japanese).

![Ten surfaces. From left: bark, forest floor, stone setts, painted ceiling, rock, carpet, clover, timber, stained glass, living ground](docs/images/hero.jpg)

|Bark splits|Leaves fall and rot|Clover spreads|
|---|---|---|
|![Bark](docs/images/grow-bark.gif)|![Forest floor](docs/images/grow-forest.gif)|![Clover](docs/images/grow-clover.gif)|

|A carpet is woven|A vine grows|Glass is set|
|---|---|---|
|![Carpet](docs/images/grow-carpet.gif)|![Mural](docs/images/grow-mural.gif)|![Stained glass](docs/images/grow-glass.gif)|

The idea comes from [xirtus/Matsynth](https://github.com/xirtus/Matsynth), a Rust project that computes how a surface formed instead of painting how it looks. This lab turns that idea into something you can touch in 2D on the web. It is not a port: the code was written from scratch in JavaScript and GLSL.

## How to play

![The whole screen](docs/images/app.jpg)

| To do this | Desktop | Phone |
|---|---|---|
| Move the light | Move the cursor (further out means a lower sun) | One finger |
| Zoom and pan | Wheel, drag | Two fingers |
| Move through time | Drag along the yellow ruler, or press play | Same |
| Mark the ground | Drag for a tyre, click for a boot | Drag, tap |
| Hunt four-leaf clovers | Click one in the clover view (there are only three) | Tap |

Keys: `1`–`0` pick a surface, `Space` play, `V` split view, `L` sun or lamp, `R` rain.

The four "How it forms" buttons show the calculation part-way. "Save 4 maps" writes colour, normal, roughness and height as PNG files.

## Overall flow

```mermaid
flowchart LR
  U[Seed, time, sliders] --> W
  subgraph W[Web Worker / CPU]
    P[Prepare<br>cracks, leaf order, noise] --> R[Assemble the surface at that time] --> B[Bake normals and occlusion]
  end
  B --> T[4 textures<br>colour+roughness / normal+occlusion+metal<br>height / transmission]
  T --> G[WebGL2<br>one fragment shader on one plane]
  C[Cursor, rain] --> G
  G --> S[Screen]
```

Growing runs on a separate thread, so the page never freezes. While you drag, the worker answers at 512 px; when you stop, it regrows at a higher resolution. Light and rain are computed on the GPU, so they move without regrowing anything.

### Five kinds of image make one picture

![From left: colour, height, normal, roughness, occlusion, finished](docs/images/split.jpg)

| Image | What it holds | What it is for |
|---|---|---|
| Colour | The plain colour, with no shading | What the light multiplies |
| Height | Relief, with the tile width as 1 | Shadows, puddles |
| Normal | Slope of the height, from neighbouring pixels | How light strikes |
| Roughness | Shiny or dull | Sharpness of reflections |
| Occlusion | Darker where a spot lies below its surroundings | Shade in the hollows |

## How each surface works

The numbers match buttons 1–4 under "How it forms" in the app.

### Bark: a trunk that widens, a skin that cannot

![Steps for bark](docs/images/steps-bark.jpg)

1. As the trunk widens, the outer bark is pulled sideways, and wide plates are pulled hardest. Row by row, the code finds the widest plate and splits it once it passes a limit.
2. A split runs up and down the trunk until it joins or stops near an earlier one. Older splits have seen more growth, so they are wider and deeper.
3. A stretched Voronoi pattern makes the scales, lifted only at their lower edge. Fibres are noise that is fine across the trunk and coarse along it.
4. Red-brown goes in the furrows, grey on the faces. Moss starts at the damp furrow edges, lichen on the dry faces.

### Rock face: cracks that stop at older cracks

![Steps for rock](docs/images/steps-rock.jpg)

1. Parallel joints run in three generations. Later ones stop where they hit an earlier one, making T-junctions.
2. A flood fill finds the blocks between joints, and each gets its own level and colour. Faces are patches of tilted planes plus fbm noise with a Hurst exponent of about 0.8.
3. The distance to the nearest joint rounds the edges, and grit settles in the widened cracks.
4. Iron stains and lichen discs that spread over the years go on top.

### Forest floor: stacked in the order it fell

![Steps for forest floor](docs/images/steps-forest.jpg)

1. A bed of soil crumbs and pebbles.
2. Maple, ginkgo, oak and beech leaves fall over three autumns. Heights are compared pixel by pixel and the higher one stays, exactly like a Z-buffer. Colour shows the order of falling.
3. Older leaves turn brown and open holes where the noise is low. Veins resist, so a net is left at the end.
4. Grass and moss grow, and mushrooms open in autumn.

Leaf shapes are formulas, not images. Maple is a length for each angle; ginkgo is a fan with a notch.

### Mud and clover: spreading by runners

![Steps for clover](docs/images/steps-clover.jpg)

1. Mud that dried and shrank. Cracks appear where the nearest and second-nearest Voronoi points are almost equally far away.
2. Starting from six plants, each parent sets children a little further on. Nothing grows where it would be too crowded.
3. Three heart-shaped leaflets per plant, stacked from the shortest plant up.
4. Pale bands and flowers. Every seed hides exactly three four-leaf clovers.

### Stone setts: laid, trodden, overgrown

![Steps for setts](docs/images/steps-setts.jpg)

1. Each course gets stones of different widths, with joints staggered against the course above.
2. The distance to a rounded box is bent by noise, and each stone gets its own tilt and sink.
3. One Voronoi cell is one crystal of feldspar, quartz or mica.
4. Trodden faces lose relief and gain shine. Moss and grass spread from the low joints.

### Timber: wood all the way through

![Steps for timber](docs/images/steps-wood.jpg)

1. Each plank knows where the heart of its log was, and every point gets its distance from it.
2. That distance divided by one year of growth leaves a remainder, which is the ring. Spring wood is pale and wide; summer wood ends dark and thin.
3. A branch is a cone running outward from the heart, and the rings bend around it.
4. Raise the char and the shrinking charcoal cracks like alligator skin.

The code asks for the colour of a point inside the log, not for a surface pattern. Move the ruler and the grain changes continuously, as if you were planing the board.

![From left: before planing, 20 mm down, charred](docs/images/wood.jpg)

### Living ground: keeping a record of steps

![Steps for ground](docs/images/steps-soil.jpg)

1. Tyre and boot marks come from the distance to a path and the length travelled along it. They are stored as how hard each spot was packed.
2. Blue has sunk; orange has risen along the edges.
3. Packed soil turns dark and smooth.
4. Grass disappears where it was trodden and creeps back from the edges as days pass. Ruts soften through blurring.

### Knotted carpet: one knot, one colour

![Steps for carpet](docs/images/steps-carpet.jpg)

1. On a grid of 372×248 knots, only a quarter of the design is drawn and then mirrored. Spirals are packed into the free space, largest first.
2. Every knot gets the bulge of a wool tuft. Colours are never blended.
3. Colour drifts from row to row, as it does when yarn is dyed in small lots (abrash).
4. Worn places lose pile and fade.

### Gilded scrolls: each turns against its parent

![Steps for the mural](docs/images/steps-mural.jpg)

1. Largest first, each circle looks for a place that touches its parent and overlaps nothing else. Its spiral turns the opposite way, so the vine reads as one connected plant.
2. Vines and leaves are raised like plaster. A leaf is a tapering stroke with branches.
3. Gold is treated as metal, not yellow paint, so the bright spots travel with the light.
4. Cracks and flaking paint go on top.

### Rose window: folded into twelve

![Steps for stained glass](docs/images/steps-glass.jpg)

1. The circle is folded by angle into twelve, and only one slice is designed. Colour is the piece number.
2. The distance to each opening shapes the rounded stone frame.
3. Lead runs wherever the piece number changes.
4. Uneven thickness, bubbles and fired lines block some of the light.

Glass alone takes its colour from light behind the plane, at your cursor, instead of light in front of it.

## Light in 2D

![From left: overhead sun, low sun top left, low sun bottom right, lamp](docs/images/light.jpg)

The same images, with only the light changed.

- **Brightness** is the dot product of the normal and the light direction.
- **Shadow** walks 18–30 steps across the height image toward the light. If anything rises above the ray, the pixel is in shadow. The further away the blocker, the softer the edge.
- **Shine** is a GGX reflection driven by roughness. Gold leaf also mirrors a simple sky.
- **Glow around glass** adds shrunken copies of the image (its mipmaps) in place of a blur.

### Rain and puddles

![From left: dry soil, puddles forming, steady rain](docs/images/rain.jpg)

A table made in advance says which height leaves a given share of the surface under water, and the level rises as rain goes on. Below it, normals are flattened and reflect drifting clouds and ripples. The soil around turns darker and shinier.

## Shared parts

| Part | Used for |
|---|---|
| fbm noise with joined edges | Rolling soil, fibres, dirt. Lattice numbers wrap around, so tiles show no seam |
| Voronoi cells with joined edges | Scales, cracks, crystals, moss tips |
| Distance propagation | Distance to rock joints, and block numbers |
| Height-compared stamps | Leaves, grass, clover |
| Seeded random numbers | The same seed always gives the same picture |

The seven surfaces from bark to ground are tiles that repeat with no seam in any direction. The carpet, mural and window are single pieces.

## How this differs from Matsynth

| | Matsynth | This lab |
|---|---|---|
| Runs in | A Rust command and library | A browser |
| Makes | Material images for games and engines | 2D pictures whose making you can explore |
| Compared with photos | Fits colour and shape to real scans | No. Colour and shape were judged by eye |
| Surfaces | Over 100 presets, plus figures, leather, snow and more | Ten |
| Time | Mostly outputs the finished state | Shows any moment on the way |

Sizes and years are rough values chosen to look right, not measurements.

## Run it yourself

There is no build step and nothing to install.

```bash
git clone https://github.com/kumi0708/2d-material-growth-lab
```

```bash
cd 2d-material-growth-lab && python3 -m http.server 8123
```

Open http://localhost:8123 in a browser with WebGL2.

Tests run on Node.js 22 or later. They check that a seed always gives the same picture, that tile edges meet, and that no slider position breaks the values.

```bash
npm test
```

```
src/engines/   ten surfaces, one file each
src/core.js    random numbers, noise, distance, normals and occlusion
src/worker.js  grows surfaces on a separate thread
src/gl.js      shader for light, shadow, rain and glass
src/app.js     screen and controls
docs/note/     illustrated article (Japanese) and its figures
tools/         images for the README and article, and checks
```

## Licence

[Mozilla Public License 2.0](LICENSE). The approach and subjects come from [xirtus/Matsynth](https://github.com/xirtus/Matsynth) (MPL-2.0). No photographs or outside image files are used.
