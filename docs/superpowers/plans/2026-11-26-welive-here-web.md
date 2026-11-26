# welive.here web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The user's town sign-in page (the pack, `welive.here/design/welive-here`) becomes welive.here's real sign-in.
It is ported to TypeScript in a new Vite package, wired to the Better Auth identity with one-tap passkey unlock, and
run with `make dev`.

**Architecture:** `packages/web` is the identity's whole front end. It holds the pack's town page at `/sign-in` and
the existing lit pages (`/account`, `/keys`, `/consent`), moved from `packages/auth/site`. `vite build` writes
`packages/web/dist`, which the auth Worker serves as its assets. In dev, Vite sits on 5396 in front and forwards
`/api` to `wrangler dev` on 5393, so the browser sees one origin.

**Tech Stack:** Bun workspaces, Vite (multi-page), TypeScript (strict, root `tsc`), lit (existing pages), TypeBox
(town config schema), Better Auth 1.7.28 client, happy-dom (`@happy-dom/global-registrator`) for DOM tests, Playwright
for the e2e.

**Spec:** `/Users/aaron/dev/sandbox/nano/docs/superpowers/specs/2026-11-26-welive-here-web-design.md`. The pack is the
reference for behaviour and look: `welive.here/design/welive-here` (README.md, SPEC.md, src/, tests/).

## Global Constraints

- Repo `welive.here`, branch `main`: commit on main. Never branch, never push.
- Never modify `nano-keys`, the kerits repo, or `welive.here/design/` (the user's reference). Never `git add design/`.
  Stage files by name.
- Never read, print or log any `.env` or `.dev.vars`, and never stage `.dev.vars`, `test-results/`, `node_modules`,
  `.wrangler` or `dist`.
- No private key, seed, PRF output or derived key in the clear in any message, log, test output or storage. The page
  never logs a WebAuthn result.
- Source files ≤ 150 lines; exported types ≤ 10 members. TypeScript, strict. `bunx tsc --noEmit` at the root stays
  clean (add `packages/web/src`, `packages/web/test` and `packages/web/scripts` to the root tsconfig `include` if the
  glob misses them).
- Tests: `cd packages/<p> && bun test`, never a bare `bun test` at the root.
- Package `packages/web`, npm name `@welive.here/web`, `"private": true`, no `exports`.
- No new exports from `packages/auth` or the keys packages, and no new server endpoints.
- Ports:
  - dev: Vite **5396**, wrangler **5393**; `BETTER_AUTH_URL` stays `http://localhost:5396`;
  - e2e (unchanged): identity 5396 serving built assets, fake Google 5397, apps 5398 and 5399.
  - Never kill a process you didn't start. 5396 may be held by the user's nano-keys server.
- Providers this identity implements: `['google']`. A town's other social providers are not shown.
- Google from the card: `signIn.social({ provider: 'google', callbackURL: '/account', errorCallbackURL: '/sign-in' })`
  (as the lit page does today).
- The town comes only from `client_id` (`towns/index.json`) or `?town=<id>`. An unknown `client_id`, or none, gives
  the default town (`default`). An unknown `?town=` id stops the page with a visible reason. `?return_to` is ignored.
- Card control names, kept for the e2e:
  - `button[name=passkey]`: "Sign in with a passkey";
  - `input[name=name]`: "Your name";
  - `button[name=create]`: "Create my account";
  - `button[name=google]`: "Google".
- Git writes, `bun install`, Playwright and wrangler need the Bash tool's `dangerouslyDisableSandbox: true`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. The passkey prompt cancelled or failing (`NotAllowedError`): the card shows the error, the button is enabled again,
   and no unlock is saved. *Test in Task 3.*
2. An authenticator without PRF: sign-in and sign-up still complete and go on, with no unlock saved. *Test in Task 3.*
3. An unknown or missing `client_id` shows the default town, never the fatal box. *Test in Task 3.*
4. A town that lists `apple` and `facebook` shows only Google. *Test in Task 3.*
5. `?return_to=https://evil.example` is never followed or linked. *Test in Task 2 (options) and Task 3 (page).*

---

### Task 1: `packages/web`, with the lit site moved in and served by the Worker

**Files:**
- Create: `packages/web/package.json`, `packages/web/vite.config.ts`, `packages/web/index.html`.
- Move (`git mv`, keeping history):
  - `packages/auth/site/*.ts` → `packages/web/src/site/`;
  - `packages/auth/test/site.test.ts` and `packages/auth/test/unlocks.test.ts` → `packages/web/test/`.
- Delete: `packages/auth/site/index.html` (replaced by `packages/web/index.html`), `packages/auth/scripts/build-site.ts`.
- Modify:
  - `packages/auth/wrangler.toml`: `[assets] directory = "../web/dist"`;
  - `packages/auth/package.json`: drop `lit` and the `build-site` script; `dev` and `deploy` build the web package
    first (`bun run --cwd ../web build && …`);
  - `packages/auth/Makefile` (`dev-services` builds the web package instead of `build-site.ts`);
  - `packages/auth/test-apps/identity.ts` (build the web package instead of `build-site`);
  - root `tsconfig.json` if needed.

**Interfaces:**
- Produces:
  - `packages/web/src/site/` with every file as before (`client.ts`: `makeClient`, `call`, `signedIn`,
    `queryError`, `message`, type `Auth`; `unlocks.ts`: `makeUnlocks`, `prfOf`, types `Unlocks` and `Shelf`;
    `shelf.ts`: `idbShelf`; `page.ts`: `Page`);
  - `bun run build` in `packages/web` writes `packages/web/dist/index.html` plus hashed assets.

- [ ] **Step 1:** `package.json`:
  - name `@welive.here/web`, private, `"type": "module"`;
  - scripts `dev: vite`, `build: vite build`, `test: bun test`;
  - dependencies moved from auth's site use: `lit`, `better-auth` and `@better-auth/passkey` (1.7.28),
    `@better-auth/oauth-provider` (1.7.28), `@welive.here/keys-passkey` and `@welive.here/keys` (`workspace:*`);
  - devDependencies `vite` (current major) and `@happy-dom/global-registrator`.
  
  Run `bun install` at the root.
- [ ] **Step 2:** `git mv` the site and the two test files. Fix the tests' relative imports (`../site/…` →
  `../src/site/…`). `index.html` is the old one, with `<script type="module" src="/src/site/main.ts">`.
  `vite.config.ts` has `appType: 'spa'` and `build.rollupOptions.input` = `{ index: 'index.html' }` (Task 3 adds
  the town page).
- [ ] **Step 3: Verify the move changed no behaviour.** Run `cd packages/web && bun test` and
  `cd packages/auth && bun test`. Expected: all pass, and the two counts add up to auth's 52 from before the move.
- [ ] **Step 4:** Point the Worker at `../web/dist`, and switch the auth scripts, the Makefile and `identity.ts` to
  `bun run --cwd ../web build`. Delete `build-site.ts`. Run `cd packages/web && bun run build`. Expected:
  `dist/index.html` references a hashed JS asset. Then run `bunx tsc --noEmit` at the root (after
  `cd packages/keys-core && bun run build` if its dist is missing). Expected: clean.
- [ ] **Step 5:** Commit: `refactor(web): the identity site moves to packages/web, built by Vite, served by the Worker`.

### Task 2: The pack's pure modules in TypeScript

**Files (all in `packages/web`):**
- Create:
  - `src/town/colour.ts` (pack `hexToRgb`, `rgbToHex`, `mix`, `luminance`, `contrast`, `onColour`);
  - `src/town/sky.ts` (`DAY`, `SKY_MODES`, `LOOKS`, `skyPhase`, `thetaOf`, `sampleSky`, `shadowFor`, `paletteFor`,
    `staticPalette`, `frame`), split into two files if it passes 150 lines;
  - `src/town/skyline.ts` (`ROLES`, `CASTERS`, `VIEWBOX`, `WIDTH`, `HEIGHT`, `GROUND_Y`, `MAX_SVG_BYTES`,
    `roleFromName`, `parseSkyline`, `mergeGeometry`, `castersPath`, `emptyGeometry`, `toSkylineSvg`, type `Geometry`);
  - `src/town/seasonal.ts` (`inSeason`, `activeOverlays`);
  - `src/town/flow.ts` (pack `flow.mjs` as is, typed);
  - `src/town/options.ts`;
  - `src/town/schema.ts` (the pack's TypeBox `TownConfig` schema and type, with `checkTownConfig` and
    `townConfigErrors`);
  - `scripts/schema.ts` (writes `public/schema/town-config.schema.json`) and `scripts/validate-towns.ts`;
  - `public/towns/{index,default,eyam}.json`, `public/skylines/*.svg`, `public/schema/town-config.schema.json`
    (copied from the pack, `$schema` paths kept valid);
  - tests `test/sky.test.ts`, `test/skyline.test.ts`, `test/flow.test.ts`, `test/options.test.ts`,
    `test/schema.test.ts`.
- Modify: `package.json` (dependency `@sinclair/typebox` at the pack's `^0.34.52`; scripts `schema` and `validate`).

**Interfaces:**
- Produces:
  - `readOptions(search: string): TownOptions`, where `TownOptions` is
    `{ town: { clientId: string } | { id: string }, demo: boolean, skyMode: string | null, nowMs: number | null }`;
  - `checkTownConfig(x: unknown): x is TownConfig`;
  - `townConfigErrors(x: unknown): string[]`;
  - `parseSkyline(svgText: string, parser: DOMParser): Geometry`;
  - `frame(input)` exactly as the pack, typed;
  - `initialFlow()` and `nextFlow(state, event)` as the pack.
- Dropped from the pack:
  - `safeReturnUrl` and `returnTo`;
  - the generated browser validator (`src/generated/`): `checkTownConfig` uses TypeBox `Value.Check` and
    `townConfigErrors` uses `Value.Errors`;
  - `build-standalone` and `dist/`.

- [ ] **Step 1: Port the pack's tests first.** Port `tests/skyline.test.mjs`, `flow.test.mjs` and `schema.test.mjs`
  to `bun:test`:
  - use happy-dom's `DOMParser` (registered as in `test/site.test.ts`) in place of xmldom;
  - drop the "generated files are up to date" and "browser validator agrees" tests; replace them with
    `test('the committed JSON Schema is what scripts/schema.ts writes')`.
  
  Add `test/options.test.ts`:
  ```ts
  expect(readOptions('?client_id=eyam-community').town).toEqual({ clientId: 'eyam-community' })
  expect(readOptions('').town).toEqual({ id: 'default' })
  expect(() => readOptions('?client_id=a&town=b')).toThrow()
  const o = readOptions('?return_to=https://evil.example')   // Review Focus 5
  expect(JSON.stringify(o)).not.toContain('evil')
  expect(() => readOptions('?now=nope')).toThrow()
  ```
- [ ] **Step 2:** Run `cd packages/web && bun test`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Port the modules: same behaviour, typed, each file ≤150 lines. If happy-dom's XML parsing makes a
  pack assertion fail, fix the parser use, not the assertion.
- [ ] **Step 4:** Run `bun test`, `bun run validate` and root `bunx tsc --noEmit`. Expected: all pass, and validate
  prints every town OK.
- [ ] **Step 5:** Commit: `feat(web): the town model, sky and skyline in TypeScript (from the pack)`.

### Task 3: The town page at `/sign-in`, wired to the identity

**Files (all in `packages/web`):**
- Create:
  - `sign-in.html` (the pack's `index.html`, with `<script type="module" src="/src/town/main.ts">`);
  - `src/town/styles.css` (the pack's);
  - `src/town/main.ts` (entry);
  - `src/town/boot.ts`, `src/town/branding.ts`, `src/town/scene.ts` (skyline DOM, stars, apply frame) and
    `src/town/wire.ts` (the card's flow), from the pack's `page.mjs`, each ≤150 lines;
  - `src/town/loader.ts`;
  - `src/town/auth.ts`;
  - `src/site/keep.ts`;
  - `test/town-auth.test.ts` and `test/town-page.test.ts`.
- Modify:
  - `src/site/page.ts`: `Page.keep` calls `keep()`;
  - `src/site/main.ts`: `/sign-up` → `location.replace('/sign-in' + location.search)`, and the sign-in/sign-up
    tags are removed;
  - `vite.config.ts`: input `{ index: 'index.html', 'sign-in': 'sign-in.html' }`, plus a dev middleware serving
    `/sign-in` as `/sign-in.html`;
  - `test/site.test.ts`: drop the sign-in and sign-up page tests and move their `keep` cases to
    `town-auth.test.ts`.
- Delete: `src/site/sign-in.ts`, `src/site/sign-up.ts`.

**Interfaces:**
- Consumes (Task 1): `makeClient`, `call`, `signedIn`, `queryError`, type `Auth`; `makeUnlocks`, `idbShelf`, type
  `Unlocks`; `prfExtension` from `@welive.here/keys-passkey`.
- Consumes (Task 2): `readOptions`, `checkTownConfig`, `parseSkyline`, `frame`, `nextFlow`, `activeOverlays`.
- Produces:
  - `keep(auth: Auth, unlocks: Unlocks, result: unknown, created: boolean): Promise<void>`: today's `Page.keep`
    body, unchanged in behaviour (PRF zeroed on every path, never throws);
  - `withPrf`: the object `Page.withPrf` holds today, exported from `keep.ts`;
  - `interface TownAuth { signInWithPasskey(): Promise<void>; signUpWithPasskey(name: string): Promise<void>;
    signInWithSocial(provider: string): Promise<void> }`. Each rejects with an `Error` whose message is safe to
    show;
  - `createIdentityAuth(auth: Auth, unlocks: Unlocks): TownAuth`:
    - passkey sign-in = `signIn.passkey(withPrf)`, then `keep(…, false)`, then `signedIn(await call(r))`;
    - sign-up = `passkey.addPasskey({ context: name, createSession: true, ...withPrf })`, then `keep(…, true)`,
      then `signedIn(await call(r))`;
    - social = `call(signIn.social({ provider, callbackURL: '/account', errorCallbackURL: '/sign-in' }))`;
  - `createDemoAuth(delayMs: number): TownAuth`;
  - `createFetchLoader(base: URL, fetch)`: as the pack, except that an unknown `clientId` gives town `default`;
  - `boot({ win, doc, loader, auth, options })`.
- The card in A:
  - the join form's email field becomes `input[name=name]` with the label "Your name";
  - the join button is `button[name=create]` "Create my account", with the hint "Your device saves a passkey. No
    password, no email.";
  - `signin`'s passkey and create both fire `passkeySignedIn` → `done`;
  - `done` reads "Taking you back to <town>…" when the page came with a `client_id`, otherwise "Taking you to your
    account…" (the adapter is already navigating; the page sets no timer);
  - the email-code screens stay in the HTML and the flow, unreachable;
  - social buttons are `cfg.signIn.social` ∩ `['google']`, each `button[name=<provider>]`;
  - `queryError()` text shows in `#card-error` on load;
  - "Back to <town>" links to `cfg.homeUrl`.

- [ ] **Step 1: Write the failing tests.** `test/town-auth.test.ts` uses a stub client and the stub unlocks from
  `site.test.ts`:
  - `signInWithPasskey` calls `signIn.passkey` once with `withPrf`, saves the unlock for `(personId, credentialId)`
    with the PRF zeroed afterwards, and goes to `/account`;
  - `signUpWithPasskey('Alice')` passes `context: 'Alice', createSession: true`;
  - a result with no PRF (Review Focus 2): no `save`, still goes to `/account`;
  - `signIn.passkey` resolving `{ error: { message: 'The operation was cancelled.' } }` (Review Focus 1): rejects with
    that message and doesn't `save`;
  - `signInWithSocial('google')` calls `signIn.social` with the exact args in Global Constraints.
  
  `test/town-page.test.ts` loads `sign-in.html` into happy-dom, uses `createFetchLoader` over a fetch that reads
  `public/`, and uses a stub `TownAuth` of `mock`s:
  - `?client_id=eyam-community` → `#town-name-head` is "Eyam";
  - `?client_id=nobody` and `''` (Review Focus 3) → "Millbrook", and `#fatal` hidden;
  - `?town=nowhere` → `#fatal` visible;
  - `[name=passkey]` click → `signInWithPasskey` called once and the `done` screen shown;
  - fill `[name=name]` with "Alice", click `[name=create]` → `signUpWithPasskey('Alice')`;
  - a stub rejecting `new Error('The operation was cancelled.')` (Review Focus 1) → `#card-error` has that text and
    the button is not disabled;
  - the default town (google, apple, facebook) (Review Focus 4) → `#socials button` count 1, `[name=google]`;
  - `?return_to=https://evil.example` (Review Focus 5) → no `a[href*="evil"]` in the document;
  - `?demo=1` → `#demo-banner` visible;
  - the Eyam December/July overlay and the moving-sky switch: the pack's `page.test.mjs` cases, ported.
- [ ] **Step 2:** Run `cd packages/web && bun test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement: `keep.ts` (moved out of `Page`, `Page` delegating), `auth.ts`, `loader.ts`, the page
  modules, `sign-in.html`, `main.ts`, the Vite input and dev rewrite, and the `/sign-up` redirect. Delete the lit
  sign-in and sign-up pages.
- [ ] **Step 4:** Run `bun test`, root `bunx tsc --noEmit` and `bun run build`. Expected: all pass, and
  `dist/sign-in.html` exists.
- [ ] **Step 5:** Commit: `feat(web): the town sign-in page, one passkey tap signs in or joins and unlocks`.

### Task 4: `make dev`, and the docs

**Files:**
- Create: root `Makefile`, `packages/web/README.md`.
- Modify:
  - `packages/web/vite.config.ts`: `server: { port: WEB_PORT, strictPort: true, proxy: { '/api': { target:
    'http://localhost:' + API_PORT } } }`, with ports from `process.env.WEB_PORT ?? 5396` and
    `process.env.API_PORT ?? 5393`; the proxy keeps the Host header (no `changeOrigin`);
  - `AGENTS.md` and `packages/auth/README.md` (packages, ports, `make dev`).
- Delete: `packages/auth/Makefile`. The root Makefile replaces it, and its `.dev.vars` first-run rule moves there.

**Interfaces:**
- Root Makefile targets, with `WEB_PORT ?= 5396` and `API_PORT ?= 5393`:
  - `dev`:
    - refuses with "port N is in use" when either port answers;
    - writes `packages/auth/.dev.vars` on the first run, as today;
    - migrates the local D1;
    - starts `wrangler dev --port $(API_PORT) --var BETTER_AUTH_URL:http://localhost:$(WEB_PORT)` in its own
      process group, in the background, with its PID and log under `packages/auth/.wrangler/dev/`;
    - waits for `/api/auth/ok`;
    - then runs Vite in the foreground.
  - `dev-stop`: stops that process group only (today's pattern).
  - `dev-status`: today's `dev-services-status`.

- [ ] **Step 1:** Write the Makefile, the Vite server block and the docs.
- [ ] **Step 2: Verify through Vite on spare ports**, so the user's 5396 is untouched:
  - run `make dev WEB_PORT=5386 API_PORT=5383` in the background;
  - `curl -s localhost:5386/sign-in` → HTML containing `id="page"`;
  - `curl -s -o /dev/null -w '%{http_code}' localhost:5386/api/auth/ok` → `200`;
  - `curl -s localhost:5386/towns/index.json` → the index;
  - a throwaway Playwright script (in `$TMPDIR`, not committed) with the virtual authenticator (`hasPrf: true`):
    5386/sign-in → name "Alice" → `[name=create]` → lands on `/account`; then `/keys` shows `[name=new-ed25519]`
    (unlocked, no second prompt);
  - `make dev-stop`.
  
  A failure through the proxy may be fixed by a dev-only change in `packages/auth`. Say which in the report.
- [ ] **Step 3:** Commit: `feat: make dev — Vite on 5396 in front of the identity on 5393`.

### Task 5: The e2e follows the card

**Files:**
- Modify: `e2e/auth.e2e.ts`, `e2e/keys.e2e.ts`.

**Interfaces:**
- Consumes: the card control names in Global Constraints; `/sign-up` redirects to `/sign-in`.

- [ ] **Step 1: Update the e2e.**
  - Sign-up steps: fill `input[name=name]`, then click `[name=create]` (not `[name=passkey]`) on `/sign-in`.
  - Any `/sign-up` visit expects the URL `/sign-in`.
  - Drop the "Create one" link.
  - Add one assertion to the first sign-up: `#town-name-head` shows "Millbrook".
  - Keep every other step and assertion.
- [ ] **Step 2: Run both.** First check port 5396 with `curl -s -o /dev/null -w '%{http_code}' localhost:5396`; if it
  answers, stop and report BLOCKED (5396 busy). Never stop the user's server. Otherwise run `bunx playwright test`
  at the welive.here root. Expected: both files pass. Fix failures at their root cause.
- [ ] **Step 3:** Commit: `test(e2e): sign-up and sign-in through the town card`.
