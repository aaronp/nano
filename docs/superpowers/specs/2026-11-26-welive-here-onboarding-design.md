# welive.here onboarding: the town carousel, the Skyline studio and town requests

## Intent

welive.here should stop pretending to be a made-up town ("Millbrook"). Visitors land on a page showing the real
communities already set up (Eyam first), learn what welive.here is, and if their town isn't there, design it
themselves in the Skyline studio. Designing it is how people get invested. They then send the design in as a request
to join. The user (the operator) reads requests with a command, unpacks the one they approve into the repo, and
deploys. That is good enough for now; email notification comes next.

## Goals

- **`/`, the landing page.** A carousel of the towns set up in `public/towns/`. Each slide shows the town's skyline in
  its look and colours, its name and "Visit <town>" (the town's `homeUrl`), plus a link that previews its sign-in
  (`/sign-in?town=<id>`). The last slide is "Don't see your town here? Create one!", which opens `/studio`. A short
  intro and a link to `/about` sit above it.
- **`/about`.** What welive.here is, for visitors and for towns thinking of joining. It reuses the text-page look of
  `/terms`, `/privacy` and `/help`. `help#what` and the footer's "What is welive.here?" point at it.
- **Millbrook is removed.** A sign-in with no town, or an unknown `client_id`, shows a plain welive.here card ("Sign
  in to welive.here", our colours, a neutral skyline, no "Back to …"). Eyam stays as the one real town.
- **`/studio`, the Skyline studio.** The user's prototype (`design/with-editor/welive-here`: `editor.html`,
  `editor.css`, `src/studio/*.mjs`, `schema/studio-project.mjs`) is ported whole to TypeScript in `packages/web`. That
  covers the presets and building styles, pieces, the Piece maker, extras, preview, undo, open project and
  autosave. Changes for submitters:
  - the Town tab hides the client id and home page (the operator fills those in);
  - its Export stays (download the town pack);
  - a new **Send to welive.here** step submits the design.
- **Sending a town request** needs a signed-in person. Signed out, the step offers the sign-in card (passkey, one tap)
  and returns to the studio with the design intact, because it autosaves in the browser.
  - The form asks for a contact email (required; accounts hold no real email), how they're connected to the town
    ("I live there" / "I run a community site or group there" / "Other") and an optional note (≤ 1000 characters).
  - The request carries the same files Export makes (town config, skyline, overlays, project file), checked in the
    browser the way Export checks them.
- **The server keeps town requests.** `POST /api/town-requests` on the Worker (*proposed name*) is same-origin, needs
  the Better Auth session cookie, and checks the payload again on the server: the town config schema, Skyline SVG v1
  via the same parser, and the size caps below.
  - It stores the request in a new D1 table `townRequest` (*proposed name*: `id`, `userId`, `contactEmail`,
    `connection`, `note`, `townName`, `files` (JSON), `createdAt`, `updatedAt`).
  - One pending request per person: sending again replaces theirs.
  - The answer is `201`, or `400` with readable problems, `401` when signed out, or `413` when too large.
- **The operator reads requests** with `bun run town-requests` in `packages/auth` (*proposed name*), modelled on
  `register-app` (local D1 by default, `--remote` for the deployed one):
  - `list` shows the requests (newest first: id, town, person's name, contact email, connection, date);
  - `show <id>` prints one, note included;
  - `unpack <id>` writes its files into `packages/web/public/towns/` and `public/skylines/` and adds it to
    `towns/index.json`, leaving the client id and home page for the operator to fill in, commit and deploy.
- **The privacy notice** gains town requests: the contact email, connection and note, kept until the operator acts
  on them.
- **Tests:**
  - the studio's pack tests ported (as Task 2 did);
  - endpoint tests (signed out → 401, bad SVG → 400, a good request stored, a second one replacing the first, size
    caps);
  - landing and studio page tests in happy-dom;
  - one e2e: sign up, design from a preset, send, and `town-requests list` shows it.

## Non-goals

- Emailing the operator (next round; Cloudflare Email Service to a verified address, with the pack attached).
- Towns live from the database, approval states, or anyone but the operator publishing a town (the user chose files
  in the repo).
- Server-side drafts. Drafts stay in the browser's autosave, as in the prototype.
- New skyline roles (snow and blossom stay preview-only, as in the prototype).

## Anti-goals

- An endpoint strangers can flood: no request without a session, the size caps enforced, and one pending request per
  person.
- Anything uploaded reaching the public site without the operator unpacking, reviewing and committing it.
- A submitted SVG served or rendered unchecked. It is parsed by the Skyline SVG v1 rules, which refuse `script`,
  `style`, `image`, `use`, transforms and unknown elements.
- Key material, PRF or passkey data in a request.

## Approaches

1. **A small Worker route beside Better Auth, a D1 table, and an operator command** (chosen). The route reads the
   session with `auth.api.getSession({ headers })`, so it needs no new auth machinery.
2. A Better Auth plugin endpoint under `/api/auth/…`: it ties a town feature to the auth library's conventions for
   nothing.
3. Towns served from the database with an approve command: the user chose files in the repo (simpler, reviewed in
   git, and the GitHub Pages copy shows the same towns).

## Constraints

- welive.here's rules hold:
  - files ≤ 150 lines;
  - exported types ≤ 10 members;
  - TypeScript, strict;
  - new public names are the user's (the *proposed* ones above need a yes);
  - never push, commit on `master`.
- Size caps:
  - town config ≤ 16 KB;
  - each SVG ≤ 256 KB (SPEC.md's limit);
  - ≤ 4 seasonal overlays;
  - project file ≤ 512 KB;
  - the whole request ≤ 1.5 MB;
  - note ≤ 1000 characters.
- The studio reuses `packages/web/src/town/` (sky, skyline, schema, frame) and doesn't copy it. Where the prototype
  changed `skyline.mjs` (it exports `rectD` and `ellipseD`), the shared module changes once.
- The GitHub Pages copy: `/` and `/studio` work there (static). Sending shows "Sending needs the real welive.here",
  and the demo banner stays.

## Calls made in writing this up (the user's to check)

- **Where checks run.** Workers have no `DOMParser`, so the Worker checks only shape and size:
  - JSON with the fields below;
  - the file paths the studio's Export produces;
  - each file is text, within the caps;
  - the town config parses as JSON with a `name`.
  
  The full checks (town config schema, Skyline SVG v1 parser) run in the browser before sending, and again in
  `town-requests unpack` (Bun, happy-dom) before any file is written. Nothing submitted is served or rendered before
  `unpack`, so the anti-goals hold. The Worker doesn't import from `packages/web`, and auth gets no new dependency.
- **Payload.** `POST /api/town-requests` takes `application/json`:
  `{ contactEmail, connection: 'resident' | 'organiser' | 'other', note, files: { path, text }[] }`. It is refused
  (413) by `Content-Length` before the body is read, and by the length of the text read. `townName` comes from the
  config's `name`.
- **Routes.**
  - `/` is the landing page (`index.html`).
  - The lit site gets one HTML shell per route (`account.html`, `keys.html`, `consent.html`, all loading
    `src/site/main.ts`), served as `/account`, `/keys` and `/consent` by the Worker's HTML handling and by the Vite
    `PAGES` rewrite.
  - Unknown paths fall back to the landing page.
  - `/sign-up` is redirected to `/sign-in` (query kept) by the landing page's script.
  - Signed in, `/` still shows the landing page, and the header links to "Your account".
  - The post-sign-in target (`/account`) is unchanged.
- **Signing in from the studio.**
  - "Sign in to send" opens `/sign-in` in a new tab.
  - The studio checks the session again when its tab regains focus, then shows the send form.
  - The design never leaves the studio tab (and autosaves anyway).
  - No new return parameter on `/sign-in`.
- **`townRequest`.** `userId` is unique, so sending again updates that row: files, contact, note and `updatedAt`
  change, while `id` and `createdAt` stay. `list` joins `user.name`. `unpack` leaves the row; `remove <id>` deletes
  it.
- **Unpack.**
  - It writes `towns/<id>.json`, `skylines/<id>.svg` and the overlays, and adds `"<config clientId>": "<id>"` to
    `towns/index.json` (the studio's default client id `<id>-community`; the operator edits it).
  - It refuses when `towns/<id>.json` already exists (`--force` overwrites).
  - The project file goes to `packages/auth/.wrangler/town-requests/<id>.welive-studio.json` (git-ignored) for
    reopening in the studio.
- **Millbrook.**
  - `towns/default.json` and `skylines/default-street.svg` are removed.
  - The no-town card loads `towns/welive.json`: our colours and a neutral skyline from a studio preset. It is not in
    `index.json` and not in the carousel.
  - The carousel shows the towns `index.json` names.
- **Studio entry.** `studio.html`, with the prototype's `editor.css` kept as designed. The prototype's
  `tests/studio.test.mjs` and its pack tests are ported; `build.test` (single-file builds) is dropped.
- **On GitHub Pages**, the studio learns there is no identity behind it when `/api/auth/ok` doesn't answer. It then
  shows "Sending needs the real welive.here". There's no build flag.
- **`town-requests --remote`** follows `register-app`'s local/`--remote` pattern.

## Left to the builder

- The carousel's mechanics (CSS scroll-snap with buttons is enough; keyboard and reduced-motion respected).
- How the studio's files split, and the TypeScript types for its model.
- The neutral skyline for the no-town card (one of the studio's presets is fine).
- The migration number and the command's output format.
