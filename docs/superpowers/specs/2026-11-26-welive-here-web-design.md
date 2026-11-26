# welive.here web: the town sign-in page, wired to the identity

## Intent

The user designed welive.here's landing and sign-in page (`welive.here/design/welive-here`, the "pack"): one card
over a town skyline that follows the sun and moon. Each town plugs in its own colour, logo and skyline through a town
config and a Skyline SVG (the pack's `SPEC.md`). This round makes that page the real sign-in for welive.here. It
runs on Bun and Vite, `make dev` starts it, and it is wired to the Better Auth identity in `packages/auth`. A
passkey tap there still signs a person in and unlocks their keys, as the lit pages do today. It is the starter UI
the user will keep iterating on.

## Goals

- A new Vite + TypeScript package that is the identity's whole web front end, served by the auth Worker.
- The pack's page and logic, ported to TypeScript. Its behaviour, look, town configs, skylines, sky modes and the
  `?demo=1` click-through stay the same.
- Sign-in and join on the one card (the pack's design):
  - **Sign in with a passkey**: `signIn.passkey` with PRF, then keep the unlock. This is what `site/sign-in.ts`
    does today.
  - **Create my account** (approach A, the user's): passkey-first sign-up, `passkey.addPasskey({ context: name,
    createSession: true })` with PRF, then keep the unlock. The field above it asks for **your name**, not an email
    (no email is sent this round).
  - **Social**: only the providers this identity implements show (today `google`, and only when the town lists it).
- Town by app: an app's OIDC authorize lands on `/sign-in?client_id=…&…&sig=…`, and the page picks the town from
  `client_id` (`towns/index.json`). With no `client_id` it shows the default town.
- After sign-in: inside an app's authorize, the identity's redirect continues it (`call()` follows it, as now).
  Otherwise the person goes to `/account`. The pack's "done" screen shows while that navigation happens.
- `make dev` at the welive.here root starts the identity and the page. `make dev-stop` stops what it started.
- The pack's tests move to `bun test` (happy-dom, as `packages/auth` uses). The e2e files follow the new page's
  names.

## Non-goals (planned next, B)

- The email-code join (`emailOTP` plugin, an email sender, the pack's "confirm email" and "save a passkey" screens).
  The pack's screens and flow stay in the code. The card's join is the passkey this round, and the town config's
  `signIn.emailCode` is read but not acted on until B.
- Apple, Facebook and Microsoft sign-in, and the official provider marks (the pack's dashed placeholders stay).
- The Skyline studio (the editor). It isn't in the pack. Its contract is to export a town config and a Skyline SVG,
  which this page already reads.
- Restyling `/account`, `/keys` and `/consent`. They move over as they are (lit) and keep working.
- Towns from a database (the pack's loader interface allows it later), and checking uploads.

## Anti-goals

- A private key, seed or PRF output in the clear anywhere (the welive.here rule stands). The page never logs the
  WebAuthn result.
- The town picked by anything other than the client id (the pack's rule: nobody can dress the page up as another
  town).
- A second passkey prompt to unlock after signing in.
- `return_to` or any address the page sends people to that the server didn't validate. Apps return through their
  registered OIDC redirect; a direct visit returns to `/account`.

## Approaches

1. **A new `packages/web` package, built into the Worker's assets; in dev, Vite on 5396 forwards `/api/*` to
   wrangler** (chosen by the user). The browser only ever sees one origin, so cookies, the passkey origin
   and Google's callback are unchanged. The UI is separate from the service.
2. Fold the pack into `packages/auth/site`. One package fewer, but every change to the look touches the service's
   package.
3. A separate Vite origin calling 5396 cross-site. This needs cross-site cookies, more trusted origins and a
   different passkey origin. Ruled out.

## The how (decided)

### Package

- `packages/web` (*proposed* npm name `@welive.here/web`, private). It holds:
  - the ported pack, as `src/*.ts`, `index.html` and `styles.css`;
  - the lit identity site, moved from `packages/auth/site` together with its tests (`unlocks.ts`, `shelf.ts`,
    `client.ts`, the `/account`, `/keys` and `/consent` pages);
  - `public/towns/*.json` and `public/skylines/*.svg`;
  - `schema/` (the TypeBox town config, plus the generated JSON Schema for editors' `$schema`).
- `packages/auth` loses `site/` and `scripts/build-site.ts`. Its `wrangler.toml` `[assets] directory` points at
  `../web/dist`. Its `dev`/`deploy` scripts and the e2e identity (`test-apps/identity.ts`) build the web package
  first (`vite build`).
- Routes, in one Vite multi-page build:
  - `/sign-in` and `/` are the town page.
  - `/sign-up` sends to `/sign-in` and keeps the query, because `/sign-up` links already exist in the lit pages
    and the e2e.
  - `/account`, `/keys` and `/consent` are the lit site.
- One tap: `Page.keep` (the save-before-navigate logic, PRF zeroed on every path) becomes a function both front
  ends call. The town page calls it before `call(result)`, exactly as the lit pages do. It is a module export inside
  the package, not a package export.
- The pack's adapter (`auth.mjs`) shrinks to what A uses: `signInWithPasskey`, `signUpWithPasskey(name)` and
  `signInWithSocial(provider)`, over the existing `makeClient()`. Demo auth keeps the same shape.
- TypeScript throughout (the user's call), strict, checked by the root `bunx tsc --noEmit`. Files ≤150 lines, so
  `page.mjs` (313) and `skyline.mjs` (296) split by concern (e.g. sky colours / geometry / seasonal; branding / sky
  DOM / flow wiring).
- The town config check stays the pack's: the TypeBox schema, validated in the browser, with a visible error on a bad
  config.
- Dropped from the pack: `dist/` single-file builds and `build-standalone`. Vite's dev server and `?demo=1` replace
  them.

### Dev and ports

- `make dev` (welive.here root):
  - migrates the local D1 and starts `wrangler dev` on **5393**, in the background with a PID file, as the
    current `dev-services` does (`BETTER_AUTH_URL` stays `http://localhost:5396`);
  - runs Vite in the foreground on **5396** with `server.proxy` `/api` → `http://localhost:5393`, host kept, and
    `strictPort`;
  - Ctrl-C ends Vite; `make dev-stop` stops wrangler.
- 5396 must be free: the user's nano-keys identity also uses it. `make dev` says so and exits if 5396 or 5393 is
  taken.
- The e2e keeps its servers (identity 5396 built assets, fake Google 5397, apps 5398/5399).

## Acceptance

1. `make dev` → `http://localhost:5396/sign-in` shows the default town. `?client_id=<a registered app whose id is in
   towns/index.json>` shows that town.
2. Create my account (a name, one passkey prompt) → `/account`. `/keys` is unlocked without a second prompt.
3. Sign out, Sign in with a passkey (one prompt) → the same keys, unlocked.
4. From a test app: authorize → the town page → passkey → consent → back at the app with the same `personId`.
5. Google (fake) from the town page still signs in. Links from the lit pages to `/sign-up` land on the card.
6. `?demo=1` clicks through without the server. The pack's tests pass under `bun test`. Both e2e files pass.

### Calls made in writing this up (the user's to check)

- **Google button:** the town config is the gate, with no new endpoint. With Google's credentials unset (a passkeys-only
  dev setup), the button shows the server's error when clicked.
- **Unknown `client_id`:** shows the default town. An app without a town still signs in, and the e2e test apps get
  the default town, so no test data goes into `public/towns`.
- **The name:** `context: name` already becomes `user.name` through the server's `resolveUser` (capped at 64
  characters, "New person" when empty). No server change.
- **Lit `sign-in.ts` and `sign-up.ts`:** deleted with their tests, because the card replaces them.
- **Control names:** the card keeps the `name=` attributes the e2e uses: `passkey` (sign in), `google`, and
  `input[name=name]`. "Create my account" is `name=create`. The e2e is updated where the flow changed (no separate
  sign-up page, no "Create one" link).
- **`/sign-up`:** sends to `/sign-in`, keeping the query, and lands on the card's default state.
- **The e2e:** serves the built `../web/dist` from the Worker and never runs Vite.
- **The dev proxy:** the builder proves early that sign-in, Google and an authorize round trip work through Vite
  (Host kept). A dev-only config change in `packages/auth` is allowed if one is needed.
- **The pack:** `design/welive-here` stays the user's untouched reference, copied from and never committed.

## Left to the builder

- How the two big files split, and the module names inside `packages/web`.
- How Vite maps `/sign-in` and the lit routes (multi-page inputs, a small dev rewrite).
- The Makefile's shape, reusing the current `dev-services` pattern.
- Whether the lit site keeps its own `index.html` or shares one entry.
