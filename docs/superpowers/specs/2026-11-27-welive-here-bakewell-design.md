# welive.here: Bakewell, water, bridges and golf (design)

## Intent

Bakewell becomes the second onboarded town, and the example that shows the studio can draw more than houses. Its
skyline needs what the town is known for: All Saints' spire above stone terraces, and the medieval five-arch bridge over
the River Wye. A small golf course shows the studio handles landscape features, not only buildings. (User, 2026-11-27,
with photos of the spire over the town, the bridge from both banks, and the Peacock pub's stone frontage.)

## What the user decided

- Bakewell is both a studio "Start from" preset and an onboarded town: landing map pin, card, sign-in page.
- Water gets its own layer: a new `water` role in Skyline SVG v1. A river is not faked with window or light colours.
- The landing map gets both: a pin's label flips to the other side when another town is close, and a zoomed-in
  Peak District inset.
- New studio pieces: a bridge, a river or stream, and a small golf course.

## Approaches considered

- **Water:** a new `water` role (chosen); a bridge with no river (nothing says "river"); faking it with the window and
  light colours (misuses roles, and the water would glow at night like windows).
- **Close pins:** labels on opposite sides, a Peak District inset, or both (chosen: both).

## Design (Claude's calls, for the user to check)

### Skyline SVG v1: the `water` role

- `ROLES` gains `water`, painted after the ground and before every other layer of the street, so bridges, banks and
  boats draw over it. It casts no shadow. A skyline without water still loads unchanged: this is an addition to v1,
  not a v2.
- Each look's palette gains a `water` colour, which changes with the sky like the ground does: silhouette mixes the
  horizon into the ground colour; sketch and the plain (static) palette use a pale blue-grey with the usual ink
  outline; the storybook look a saturated blue. The colours are Claude's first pass.
- Water is drawn in the ground band (from the ground line down), so a river reads as running across the foreground.

### New studio pieces

- **River** (`river`): a band of water across the ground, from `x` for `w`, with two or three ripple lines. For a
  stream, make it narrow. Listed with the landscape pieces.
- **Bridge** (`bridge`): a stone deck and parapet on `arches` arches (1 to 7, default 5), with cutwaters between them
  in the style of Bakewell's bridge. The openings are dark (`door`), and the water shows beneath when a river is
  placed under it. It takes the wall and roof textures like the buildings do.
- **Golf green** (`golf`): a low green mound (`tree` colour) with a sand bunker (`wall`), a flag pole (`line`) and a
  flag in the town's colour (`accent`).
- Each is a new piece type in the studio project schema and its piece catalogue. No new fields beyond `arches`.

### The Bakewell preset and town

- **Preset "Bakewell"**, on the dales terrain: stone terraces with slate roofs and chimneys; the Peacock as a pub with
  its sign; All Saints' church with a spire, on the rise; trees; the River Wye across the foreground under a five-arch
  bridge; and the golf green at the edge of town.
- **Town:** `towns/bakewell.json` and `skylines/bakewell.svg`, exported from that preset, plus `towns/index.json`
  `"bakewell-community": "bakewell"`.
  - Name "Bakewell", id `bakewell`, client id `bakewell-community`, location `{ lat: 53.2135, lon: -1.6763 }`.
  - Home `https://bakewell.example` until the user gives the real address.
  - Brand colour `#3E6670`, the blue-grey of the Peacock's window frames. Look `sketch`, like Eyam.
  - No seasonal extras.

### The landing map

- **Labels:** a pin whose neighbour lies within a label's width puts its label on the left. Of two close towns, the
  western one's label flips; on a tie, the southern one's.
- **Peak District inset:** a small framed map in its own panel beside the British Isles outline (190px; between the
  map and the town card, stacked on phones), covering lat 53.1 to 53.42 and lon -1.95 to -1.38. A matching rectangle
  on the main map shows where it is. *Changed while building:* drawn inside the map, at the wider frame first planned,
  it was too small to tell Eyam from Bakewell, so the frame was tightened and the inset moved out of the map.
  - It is shown only when a town falls inside its frame.
  - Its content: sepia paper, faint reference places for orientation (Buxton, Matlock, Sheffield; Chesterfield was
    dropped, its label sat on Bakewell's) in small grey type, and the towns' pins, drawn as on the main map and choosing
    the same card. Screen readers and Tab skip its pins, since the main map's pins carry the same towns.
  - The frame is fixed. A general zoom is still a non-goal.

## Non-goals

Water in any layer other than the street; boats; reflections; a general clustering or zoom for the map; the real
Bakewell site address (the user supplies it); asking for a location in the studio.
