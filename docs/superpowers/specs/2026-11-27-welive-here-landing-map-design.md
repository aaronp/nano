# welive.here landing page: a map of communities (short design)

## Intent

The landing page says what welive.here is for: small, local tech that a community runs. It shows where communities
already use it, starting with Eyam, and invites people to start their own. (User, 2026-11-26.)

## What the user decided

- Headline "Minimal tech to support your community". Subtext "local accounts for local people - helping drive the
  opportunities, volunteers, and coordination".
- A minimal, sepia, **drawn** map with a marker for each onboarded community. Eyam is the first. Not a tiled map.
- The map is the default view. A toggle switches to a "cards" view of the same communities.
- The bottom third reads "Can't find yours? Let us help you run yours."
- Eyam's site is https://eyam.fun.

## Approaches (map)

- **Drawn SVG (chosen):** an outline of the British Isles in sepia, with markers placed from each town's location. It
  needs no library and no third-party requests, and it matches the hand-drawn skylines. It can't zoom.
- Tiled map (Leaflet + OpenStreetMap, sepia filter): it can zoom and pan, but it adds a library, the tile server sees
  every visitor, and the privacy notice would change.

## Design (Claude's calls, for the user to check)

- **Town location:** a new optional field in the town config, `location: { lat, lon }` (degrees). Eyam's is
  `{ "lat": 53.284, "lon": -1.673 }`. A town without one appears in the cards but not on the map. Studio requests
  don't ask for it; the operator adds it after `unpack`. *New public schema field: needs the user's agreement.*
- **The outline:** the British Isles from Natural Earth (public domain), simplified once to a few hundred points and
  committed as SVG path data. Projection: equirectangular, longitude scaled by cos(54°), over a fixed frame around the
  British Isles. Sepia paper, an ink-brown coast and the same sketch filter the skylines use.
- **Markers:** a pin with the town's name, in the town's brand colour. Choosing one shows that town's card beside the
  map: the card from the cards view, with "Visit <town>" and "See its sign-in".
- **Cards view:** a grid of the town cards (today's slide: the name, the two links and the frozen skyline). The
  carousel and its arrows go.
- **Toggle:** two buttons, "Map" and "Cards" (`aria-pressed`). The page opens on the map every time.
- **Bottom third:** "Can't find yours?" (heading), "Let us help you run yours." and a button "Design your town" to
  `/studio` (button copy is Claude's placeholder).
- **Eyam:** `homeUrl` becomes `https://eyam.fun`.

## Non-goals

Zoom and pan, search, clustering of nearby markers, a map beyond the British Isles, and asking for a location in the
studio. Add each one when a town needs it.
