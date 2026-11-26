# welive.here onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** welive.here lands on a carousel of real towns, explains itself on `/about`, and lets a signed-in person
design their town in the Skyline studio and send it as a request, which the operator reads and unpacks with a
command.

**Architecture:** Everything visible lives in `packages/web` (Vite, multi-page):
- `/` is the landing page;
- `/about` is a text page;
- `/studio` is the studio, a TypeScript port of the user's prototype that reuses `src/town/`;
- the lit site gets one HTML shell per route.

`packages/auth` gains a D1 table, a small Worker route `POST /api/town-requests` (session-checked, shape and size
only), and an operator command `town-requests` that does the full checks at unpack.

**Tech Stack:** Bun, Vite 8, TypeScript (strict), lit (existing pages), TypeBox, happy-dom, Better Auth 1.7.28,
Cloudflare Worker + D1, wrangler 4, Playwright.

**Spec:** `/Users/aaron/dev/sandbox/nano/docs/superpowers/specs/2026-11-26-welive-here-onboarding-design.md`.
**Prototype (read-only):** `/Users/aaron/dev/sandbox/nano/welive.here/design/with-editor/welive-here`
(`editor.html`, `editor.css`, `src/studio/*.mjs`, `schema/studio-project.mjs`, `tests/studio.test.mjs`, README "The
Skyline studio").

## Global Constraints

- Repo `welive.here`, branch `master`: commit there; never branch, never push.
- Never modify or `git add` anything under `welive.here/design/`. Stage files by name.
- Never read, print or log any `.env` or `.dev.vars`. Never stage `.dev.vars`, `.wrangler`, `dist`, `node_modules`
  or `test-results`.
- No private key, seed, PRF output or passkey data in any request, log or test output.
- Source files ≤ 150 lines; exported types ≤ 10 members; TypeScript strict; root `bunx tsc --noEmit` clean (build
  keys-core first if its dist is missing).
- Tests: `cd packages/<p> && bun test`, never a bare `bun test` at the root.
- New public names, approved by the user:
  - the route `POST /api/town-requests`;
  - the D1 table `townRequest`;
  - the command `bun run town-requests` (`list`, `show <id>`, `unpack <id> [--force]`, `remove <id>`, `--remote`).
  
  Pages `/`, `/about` and `/studio`. No other new package exports.
- Request JSON: `{ contactEmail: string, connection: 'resident' | 'organiser' | 'other', note: string, files: { path:
  string, text: string }[] }`.
- Caps:
  - town config ≤ 16 KB;
  - each SVG ≤ 256 KB;
  - ≤ 4 seasonal overlays;
  - project file ≤ 512 KB;
  - whole request ≤ 1.5 MB (1_572_864 bytes);
  - note ≤ 1000 characters;
  - contact email ≤ 254 characters, matching `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
- Allowed request file paths:
  - `towns/<id>.json`;
  - `skylines/<id>.svg`;
  - `skylines/<id>-<extra>.svg` (extra ∈ `lights`, `bunting`, `pumpkins`);
  - `<id>.welive-studio.json`;
  
  where `<id>` matches `/^[a-z0-9]+(-[a-z0-9]+)*$/` and is the same in every path.
- Responses:
  - `201 { id }`;
  - `400 { problems: string[] }`;
  - `401` when there is no session;
  - `413` when too large;
  - `405` for any method but POST.
- Ports: never kill a process you didn't start. `make dev` picks free ports. The e2e needs 5396, which the user's
  other server may hold: report, don't stop it.
- Git writes, `bun install`, Playwright and wrangler need the Bash tool's `dangerouslyDisableSandbox: true`.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A request whose `files` include a path outside the allowed set (`../x`, `index.html`, `towns/eyam.json` for
   another id): 400, and nothing is stored. *Test in Task 5.*
2. A body over 1.5 MB, with or without `Content-Length`: 413, never read into memory past the cap. *Test in Task 5.*
3. `unpack` of a request whose SVG holds `<script>` or `<image>`: refused with the parser's reason, and no file is
   written. *Test in Task 7.*
4. Sending while signed out, then signing in in another tab: the studio shows the form on return, and the design is
   unchanged. *Test in Task 6.*
5. An unknown path such as `/nowhere`, and `/sign-up?x=1`: the landing page (no 404), and `/sign-in?x=1`. *Test in
   Task 1.*

---

### Task 1: Routes, and the plain welive.here card in place of Millbrook

**Files (`packages/web` unless noted):**
- Create:
  - `account.html`, `keys.html` and `consent.html` (each the current `index.html` shell loading
    `/src/site/main.ts`);
  - `public/towns/welive.json` and `public/skylines/welive.svg` (the no-town card: our green `#2F6B4F`, a
    neutral skyline from the prototype's `village` preset exported once, look `silhouette`);
  - `test/routes.test.ts`.
- Modify:
  - `index.html` becomes a placeholder landing page (Task 2 fills it): `<h1>welive.here</h1>` and a link to
    `/sign-in`;
  - `src/site/main.ts` drops its `/` and `/sign-up` handling;
  - `src/town/loader.ts`: no `client_id`, or an unknown one → town `welive`;
  - `src/town/branding.ts`: town `welive` → heading "Sign in to welive.here" with no "Back to …" link;
  - `vite.config.ts`: `PAGES` adds `account`, `keys` and `consent`, and the inputs follow;
  - `public/towns/index.json` drops `millbrook-example`;
  - the tests that named Millbrook;
  - `e2e/*.e2e.ts`, where they expect "Millbrook".
- Delete: `public/towns/default.json`, `public/skylines/default-street.svg`.
- Add a small `src/landing/main.ts` with only the `/sign-up` → `/sign-in` redirect (query kept), loaded by
  `index.html`.

**Interfaces:**
- Produces:
  - routes `/` → `index.html` (landing; also the SPA fallback for unknown paths), `/account`, `/keys`, `/consent`,
    `/sign-in`, `/terms`, `/privacy`, `/help`;
  - the town id `welive` for "no town".

- [ ] **Step 1: Failing tests.** `test/routes.test.ts`, with the dev middleware's mapping exported from
  `vite.config.ts` as a pure function, or tested through the file list:
  - each of `account`, `keys`, `consent`, `sign-in`, `terms`, `privacy` and `help` has `<name>.html`;
  - the landing script, run in happy-dom at `/sign-up?x=1`, calls `location.replace('/sign-in?x=1')` (Review
    Focus 5).
  
  In `test/town-page.test.ts`:
  - `''` and `?client_id=nobody` → `#town-name-head` is "welive.here", the heading is "Sign in to welive.here",
    `#back-link` is hidden, and `#fatal` is hidden.
- [ ] **Step 2:** Run `cd packages/web && bun test`. Expected: the new assertions FAIL.
- [ ] **Step 3:** Implement as listed. Check the Worker's asset handling serves `/account` as `account.html` (the same
  html handling that serves `/sign-in`). `not_found_handling = "single-page-application"` now falls back to the
  landing page.
- [ ] **Step 4:** Run `bun test`, root `bunx tsc --noEmit` and `bun run build`. Expected: pass, with
  `dist/{account,keys,consent}.html` present. Update the e2e's Millbrook assertion to "welive.here".
- [ ] **Step 5:** Commit: `feat(web): / for the landing page, a page per lit route, the plain welive.here card`.

### Task 2: The landing carousel and `/about`

**Files (`packages/web`):**
- Create:
  - `src/landing/carousel.ts` (slides from the town index, scroll-snap with previous/next buttons, keyboard arrows);
  - `src/landing/slide.ts` (one town's static skyline in its look and colours via `staticPalette`/`frame` and
    `parseSkyline`);
  - `src/landing/styles.css`;
  - `about.html` (in `src/pages/doc.css`'s look);
  - `test/landing.test.ts`.
- Modify:
  - `index.html` (the landing page);
  - `src/landing/main.ts`;
  - `vite.config.ts` (`PAGES` adds `about`);
  - `help.html` (`#what` links to `about`);
  - the footer "What is welive.here?" links in `sign-in.html` and the text pages → `about`;
  - `test/pages.test.ts`;
  - `.github/workflows/pages.yml`: drop the step that overwrites `dist/index.html` with a redirect, because the
    landing page is now the root. When the session check fails, the landing page shows "Sign in".

**Interfaces:**
- Consumes: `createFetchLoader`, `parseSkyline`, `staticPalette` and `frame` from `src/town/`.
- Produces: the landing page.
  - The slides are the towns named in `towns/index.json` (deduplicated, in file order). Each has the town name,
    "Visit <name>" → `homeUrl` (`target="_blank" rel="noopener"`) and "See its sign-in" →
    `sign-in?town=<id>&demo=1`.
  - The last slide is "Don't see your town here? Create one!" → `studio`.
  - The header has "About", and "Sign in" (or "Your account" when `GET /api/auth/get-session` returns a user).

- [ ] **Step 1: Failing tests.** `test/landing.test.ts` loads `index.html` in happy-dom over a fetch that reads
  `public/`:
  - the slides are `["Eyam", "Don't see your town here?"]`, in order;
  - Eyam's slide links `https://eyam.example` and `sign-in?town=eyam&demo=1`;
  - the last slide links `studio`;
  - ArrowRight on the carousel moves to the next slide;
  - a session stub returning a user → the header link reads "Your account" and points at `account`; a stub
    returning null → "Sign in" pointing at `sign-in`.
  
  `test/pages.test.ts` adds `about` to its page list.
- [ ] **Step 2:** Run `bun test`. Expected: FAIL.
- [ ] **Step 3:** Implement. `prefers-reduced-motion` disables smooth scrolling. `about.html` covers:
  - what welive.here is: one sign-in for the places you live;
  - what a town gets: its own sign-in page in its colours and skyline, and accounts its people own;
  - how a town joins: design it in the studio and send it, then we set it up;
  - links to Help, Terms and Privacy.
- [ ] **Step 4:** Run `bun test`, root tsc and `bun run build`. Then `make dev` (it picks free ports), open `/` and
  `/about` in Chrome, screenshot both at 1280×800 and 390×844, and look at them. Stop what you started.
- [ ] **Step 5:** Commit: `feat(web): the landing carousel of towns, and /about`.

### Task 3: The studio's model in TypeScript

**Files (`packages/web`):**
- Create:
  - `src/studio/` modules porting the prototype's `model.mjs`, `project.mjs` and `zip.mjs`, split by concern, each
    ≤150 lines (for example `pieces.ts`, `parts.ts`, `textures.ts`, `scene.ts`, `presets.ts`, `seasons.ts`,
    `project.ts`, `export.ts`, `zip.ts`);
  - `src/studio/schema.ts` (TypeBox `StudioProject`, `checkStudioProject`, from `schema/studio-project.mjs`);
  - `test/studio-model.test.ts`.
- Modify: `src/town/skyline.ts` to export `rectD` and `ellipseD`, as the prototype's `skyline.mjs` does.

**Interfaces:**
- Consumes: `src/town/` (`ROLES`, `parseSkyline`, `toSkylineSvg`, `emptyGeometry`, `checkTownConfig`, `DAY`).
- Produces (names as in the prototype):
  - `newProject(presetKey, buildingStyle)`, `townProblems(town)`, `townConfigOf(project)`;
  - `exportFiles(project, parser): { path: string, text: string }[]`;
  - `exportZip(project, parser, when): Uint8Array`, `readProject(text)`;
  - `buildScene`, `PRESETS`, `PRESET_ORDER`, `EXPORTABLE_EXTRAS`, `slugify`, `zipFiles`, `crc32`.
- Rule: `newProject`'s default town name is no longer "Millbrook": it is "My town", except for the `eyam` preset.

- [ ] **Step 1: Failing tests.** Port the prototype's `tests/studio.test.mjs` model cases verbatim in substance:
  - every preset, building style, piece, size and texture exports a skyline the page accepts;
  - custom pieces keep their shape;
  - a new project is valid and exports valid files;
  - town problems are explained field by field and block export;
  - `readProject` refuses anything that is not a valid v1 project;
  - the zip holds every file under one folder with a README.
  
  Add `newProject('village','uk').town.name === 'My town'`.
- [ ] **Step 2:** Run `bun test`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Port. Same behaviour; fix how happy-dom's parser is used rather than weakening an assertion. List any
  exported type over 10 members in the report.
- [ ] **Step 4:** Run `bun test` and root tsc. Expected: pass.
- [ ] **Step 5:** Commit: `feat(web): the Skyline studio's model in TypeScript (from the prototype)`.

### Task 4: The studio at `/studio`

**Files (`packages/web`):**
- Create:
  - `studio.html` (the prototype's `editor.html`);
  - `src/studio/editor.css` (the prototype's `editor.css`, as designed);
  - `src/studio/ui/` (the prototype's `editor.mjs` split by panel: shell and tabs, stage (select, drag, resize),
    town tab, buildings and landscape, pieces, piece maker, extras, preview, export dialog, undo history), each
    ≤150 lines;
  - `src/studio/browser-env.ts`;
  - `src/studio/main.ts`;
  - `test/studio-ui.test.ts`.
- Modify: `vite.config.ts` (`PAGES` adds `studio`).

**Interfaces:**
- Consumes: Task 3's model.
- Produces: `startEditor(env: StudioEnv): { project(): StudioProject }`, where `StudioEnv` is the prototype's
  `browserEnv` shape (`win`, `root`, `now`, `download`, `pickFile`, `storage`, `initialProject`) and `project()`
  returns the current project for Task 6.
- Town tab: the client id and home page fields are not shown. Their values stay the generated defaults
  (`<id>-community`, `https://<id>.example`) and still export.

- [ ] **Step 1: Failing tests.** Port the prototype's editor cases from `tests/studio.test.mjs`:
  - select, drag, resize and undo on the stage;
  - presets, library, extras and the Town tab;
  - export refuses a broken town, then downloads a pack once fixed;
  - the Piece maker saves a new piece;
  - open project replaces the picture and can be undone;
  - restoring the autosave, and saying so when it can't.
  
  Add: the Town tab has no `t-client` or `t-home` field.
- [ ] **Step 2:** Run `bun test`. Expected: FAIL.
- [ ] **Step 3:** Port. The landing page's "Create one!" lands here.
- [ ] **Step 4:** Run `bun test`, root tsc and `bun run build`. Then, with `make dev`, open `/studio` in Chrome: pick
  the village preset, drag a piece, export, and screenshot. Look at it; it should match the prototype's
  `docs/screenshots/studio-*.png`.
- [ ] **Step 5:** Commit: `feat(web): the Skyline studio at /studio`.

### Task 5: `POST /api/town-requests`

**Files (`packages/auth`):**
- Create:
  - `migrations/0003_town_requests.sql`: table `townRequest` (`id` text pk, `userId` text not null unique
    references `user(id)` on delete cascade, `contactEmail`, `connection`, `note`, `townName`, `files` (text,
    JSON), `createdAt`, `updatedAt`);
  - `src/town-requests.ts`;
  - `test/town-requests.test.ts`.
- Modify: `src/worker.ts` (route `/api/town-requests` before the assets).

**Interfaces:**
- Produces:
  - `handleTownRequest(req: Request, env: AuthEnv, auth: Auth): Promise<Response>`, which checks
    `auth.api.getSession({ headers: req.headers })` and then the checks below;
  - `checkTownRequest(body: unknown): { ok: true, value } | { ok: false, problems: string[] }`, which is pure.

- [ ] **Step 1: Failing tests** over the existing test harness (`test/harness.ts`, a signed-in session via a passkey
  sign-up as in `passkey.test.ts`):
  - no session → 401;
  - GET → 405;
  - a valid request → 201 with an `{ id }`, and the row exists with `townName` from the config's `name`;
  - a second request from the same person → 201 with the same `id`, the row updated and `createdAt` unchanged;
  - (Review Focus 1) each of `../x`, `index.html` and a path with a different id → 400, no row;
  - a bad email, a connection outside the three, a note of 1001 characters, 5 overlays, and an SVG of 256 KB + 1
    → 400, each with a readable problem;
  - (Review Focus 2) `Content-Length: 1572865` → 413 without reading the body, and a chunked body over the cap
    → 413;
  - a town config that isn't JSON or has no string `name` → 400.
- [ ] **Step 2:** Run `cd packages/auth && bun test test/town-requests.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Read the body as a stream with a running byte count, and stop past the cap. Store `files`
  as JSON text. `id` is `crypto.randomUUID()`. Upsert on `userId`. Log nothing from the body.
- [ ] **Step 4:** Run `bun test` (all of auth) and root tsc. Expected: pass.
- [ ] **Step 5:** Commit: `feat(auth): POST /api/town-requests — a signed-in person's town design, kept for the
  operator`.

### Task 6: Sending from the studio

**Files (`packages/web`):**
- Create:
  - `src/studio/ui/send.ts` (the "Send to welive.here" dialog);
  - `src/studio/send.ts` (pure: builds the request body from `exportFiles`, and checks the caps in the browser);
  - `test/studio-send.test.ts`.
- Modify: the studio shell (a "Send to welive.here" button beside Export).

**Interfaces:**
- Consumes: `startEditor(...).project()`, `exportFiles`, `makeClient().getSession()`, `POST /api/town-requests`.
- Produces: `requestBody(project, parser, form: { contactEmail, connection, note }): TownRequestBody`, where
  `TownRequestBody` is the request JSON in Global Constraints.
- Behaviour:
  - signed out → "Sign in to send", which opens `sign-in` in a new tab (`target="_blank"`); on `focus` the dialog
    checks the session again and shows the form;
  - signed in → the form (contact email, connection as three radios labelled "I live there", "I run a community
    site or group there" and "Other", and a note) and Send;
  - 201 → "Sent. We'll be in touch at <email>.";
  - 400 → the problems listed;
  - 401 → back to "Sign in to send";
  - no identity behind the page (`GET /api/auth/ok` fails, as on GitHub Pages) → "Sending needs the real
    welive.here", and no form.

- [ ] **Step 1: Failing tests:**
  - `requestBody` matches the export's files, and the paths satisfy Global Constraints;
  - the dialog with a session stub returning null shows "Sign in to send" with `target="_blank"`;
  - (Review Focus 4) the stub then returning a user, plus a `focus` event → the form shows and
    `project()` is deep-equal to before;
  - a 400 stub lists its problems;
  - an `ok` probe failing → "Sending needs the real welive.here".
- [ ] **Step 2:** Run `bun test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `bun test` and root tsc. With `make dev`, in Chrome with the virtual authenticator:
  - sign up on `/sign-in`, then open `/studio`, pick a preset and Send;
  - expect "Sent.";
  - `wrangler d1 execute nano-auth --local --command "select townName from townRequest"` shows it.
  
  Stop what you started.
- [ ] **Step 5:** Commit: `feat(web): send a town design to welive.here from the studio`.

### Task 7: `town-requests`, the privacy notice and the docs

**Files:**
- Create: `packages/auth/scripts/town-requests.ts`, `packages/auth/test/town-requests-cli.test.ts`.
- Modify:
  - `packages/auth/package.json` (script `town-requests`);
  - `packages/web/privacy.html` ("Town requests": contact email, connection, note and design, kept until we act on
    them);
  - `packages/auth/README.md`, `packages/web/README.md`, `AGENTS.md`.

**Interfaces:**
- Consumes: the `townRequest` table; `parseSkyline` and `checkTownConfig` from `packages/web/src/town/` (Bun
  script, happy-dom's `DOMParser`).
- Produces `bun run town-requests <list | show <id> | unpack <id> [--force] | remove <id>> [--remote]
  [--persist-to=<dir>]`, reading D1 through `wrangler d1 execute nano-auth --json` as `register-app` writes:
  - `list`: one line per request, newest first: id, town, `user.name`, contact email, connection, updatedAt;
  - `show <id>`: those, plus the note and the file list;
  - `unpack <id>`:
    - checks the town config against the schema and every SVG with `parseSkyline`;
    - refuses with the reason and writes nothing if any check fails, or if `packages/web/public/towns/<id>.json`
      exists (without `--force`);
    - then writes the town and skylines into `packages/web/public/`, adds `"<clientId>": "<id>"` to
      `towns/index.json`, and writes the project file to
      `packages/auth/.wrangler/town-requests/<id>.welive-studio.json`;
    - prints "fill in clientId and homeUrl in towns/<id>.json, then commit".
  - `remove <id>`: deletes the row.

- [ ] **Step 1: Failing tests.** The pure parts take rows and return lines or files, so no wrangler is needed:
  - `list` formatting;
  - `unpack` writes the expected paths into a temp dir and updates the index;
  - (Review Focus 3) a row whose SVG has `<script>` → refused, naming the element, and the temp dir stays empty;
  - an existing town file → refused, and with `force` it is overwritten.
- [ ] **Step 2:** Run `cd packages/auth && bun test test/town-requests-cli.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement, with the docs and the privacy notice.
- [ ] **Step 4:** Run `bun test` in auth and web, and root tsc. Against the local D1 from Task 6's check: `list`
  shows the request and `unpack` writes it, then revert those written files (don't commit them).
- [ ] **Step 5:** Commit: `feat(auth): town-requests — list, show, unpack and remove town requests`.

### Task 8: e2e, from landing to request

**Files:** Create `e2e/onboarding.e2e.ts`.

- [ ] **Step 1:** Write the e2e on the existing servers (identity on 5396, with built assets):
  - `/` shows Eyam's slide;
  - "Create one!" opens `/studio`;
  - pick the village preset;
  - "Sign in to send" → in the new tab, sign up with a name on the card (virtual authenticator, PRF), then close it;
  - back on the studio, the form shows: fill in the contact email, "I live there" and a note, then Send → "Sent.";
  - then `bun run town-requests list --persist-to=.wrangler/e2e` in `packages/auth` prints the town's name.
- [ ] **Step 2: Run it.** If `curl localhost:5396` answers, stop and report BLOCKED (5396 busy, the user's server).
  Otherwise run `bunx playwright test` (all e2e files). Expected: all pass.
- [ ] **Step 3:** Commit: `test(e2e): a town designed in the studio and sent, seen by town-requests`.
