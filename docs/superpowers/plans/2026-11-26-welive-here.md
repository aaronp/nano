# welive.here Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new repo `nano/welive.here` with nano-auth's identity service, keys-core and keys-passkey copied in, where
one passkey tap signs a person in and unlocks Ed25519/secp256k1 keys sealed under the passkey's PRF secret.

**Architecture:** A Bun workspace of three copied packages. `UnlockProvider` (keys-core) is what unlocks a person's
keys; keys-passkey's `PasskeyKeyStore` seals keys in `localStorage` under one. The identity site asks Better Auth's
passkey ceremonies for the PRF result, derives the non-extractable AES-GCM key, keeps it in IndexedDB until sign-out,
and shows a minimal `/keys` page.

**Tech Stack:** Bun, TypeScript, Better Auth 1.7.28 (`@better-auth/passkey`, `@better-auth/oauth-provider`), Cloudflare
Worker + D1 (wrangler 4), lit, @noble/curves 2.4.0, Playwright with Chrome's virtual authenticator (`hasPrf: true`).

**Spec:** `docs/superpowers/specs/2026-11-26-welive-here-design.md` (nano repo).

## Global Constraints

- Repo: `/Users/aaron/dev/sandbox/nano/welive.here`, its own git repo (branch `main`), git-ignored by nano. Never push.
- Copy source: nano-keys `main` at `0b1dac4`; named in welive.here's first commit message. Never modify nano-keys.
- npm names: `@welive.here/keys` (packages/keys-core), `@welive.here/keys-passkey` (packages/keys-passkey),
  `@welive.here/auth` (packages/auth).
- Files ≤ 150 lines; exported types ≤ 10 members.
- No private key, seed, PRF output or derived key in the clear in any message, log, trace or storage.
- PRF salt `welive.here/passkey/prf/v1`; HKDF info `welive.here/passkey/aes-gcm/v1`.
- Key list storage item `welive.keys.<personId>.<credentialId>`; key ids `passkey:<scheme>:<n>`.
- Production `BETTER_AUTH_URL` `https://welive.here` (passkey rp id `welive.here`); local `http://localhost:5396`.
- Local ports as nano-keys: identity 5396, fake Google 5397, test apps 5398 and 5399.
- Never `bun test` at the repo root; `cd packages/<pkg> && bun test`; `bunx tsc --noEmit` at the root.
- Never read or print `.env` or `.dev.vars`. Commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Git writes, `bun install`, Playwright and wrangler run outside the sandbox.

**New public names in this plan (agreed with the plan):** keys-core `UnlockProvider`; keys-passkey exports
`PasskeyKeyStore`, `passkeyUnlock`, `sessionKey`, `getCredential`, `prfExtension`.

## Review Focus

1. A sign-in that continues an app's authorize navigates away inside the Better Auth client: the unlock must already be
   stored, or `/keys` later shows "locked" (Task 6 e2e step).
2. An authenticator that gives no PRF on create (only on get), or none at all: sign-up still succeeds (Task 4 tests).
3. A stored unlock belonging to another person (Google sign-in as Bob after Alice): `/keys` must not unlock Alice's
   keys for Bob, and forgets hers (Task 4 test).
4. Signed out elsewhere (session expired): `/keys` finds no session, forgets the unlock (Task 5 test).
5. A tampered or foreign record in `localStorage` (another id's list copied in): signing fails `invalid-input`, never
   throws a raw crypto error (Task 2 test).

---

### Task 1: The repo, a plain copy, every copied test passing

**Files:**
- Create: `welive.here/` with `package.json`, `tsconfig.json`, `playwright.config.ts`, `.gitignore`, `AGENTS.md`,
  `CLAUDE.md` (`@AGENTS.md`), `bunfig.toml` (if nano-keys' root one is needed), `e2e/auth.e2e.ts`
- Create (copied): `packages/keys-core/`, `packages/keys-passkey/`, `packages/auth/` (from `nano-auth/`), excluding
  `node_modules`, `dist`, `.wrangler`, `.dev.vars`, `.claude`
- Modify: nano repo `.gitignore` (add `welive.here/` beside `nano-keys/`)

- [ ] **Step 1:** `git init -b main` in `welive.here`; copy the three package directories (rsync with the excludes
  above). Root `package.json`: `name: "welive.here"`, `private`, `type: module`, `workspaces: ["packages/*"]`,
  devDependencies `@playwright/test`, `@types/bun`, `typescript` at nano-keys' versions; no `postinstall`.
- [ ] **Step 2:** Rename package names and every import: `@pritzlaff/nano-keys` → `@welive.here/keys`,
  `@pritzlaff/nano-keys-passkey` → `@welive.here/keys-passkey`, `@pritzlaff/nano-auth` → `@welive.here/auth`
  (package.json `name`s, dependencies `workspace:*`, source, tests, READMEs). `grep -rn pritzlaff packages` must print
  nothing.
- [ ] **Step 3:** Root `tsconfig.json` as nano-keys'. `playwright.config.ts` keeps only the four nano-auth servers
  (cwd `packages/auth`) and `use: { channel: 'chrome', trace: 'retain-on-failure' }`. `.gitignore`: `node_modules`,
  `dist`, `.DS_Store`, `test-results`, `.env`, `.dev.vars`, `dist/`, `.wrangler/`, `.superpowers/`. `AGENTS.md`: the
  three packages, the commands and the rules (nano-keys' AGENTS.md trimmed to them).
- [ ] **Step 4:** `bun install`; then `cd packages/<p> && bun test` for each of the three; `bunx tsc --noEmit`.
  Expected: every test passes, tsc clean. Then `bunx playwright test e2e/auth.e2e.ts`. Expected: PASS.
- [ ] **Step 5:** Commit (welive.here): `chore: copy keys-core, keys-passkey and nano-auth from nano-keys 0b1dac4`.
  Commit (nano): `.gitignore` with `chore: ignore welive.here (its own repo)`.

### Task 2: UnlockProvider and the store over it

**Files:**
- Modify: `packages/keys-core/src/interfaces.ts`, `packages/keys-core/src/index.ts`
- Modify: `packages/keys-passkey/src/passkey-key-store.ts`, `passkey-provider.ts`, `prf.ts`, `seal.ts`, `index.ts`
- Create: `packages/keys-passkey/src/unlock.ts`; Test: `packages/keys-passkey/test/unlock.test.ts`

**Interfaces:**
- Produces (keys-core): `interface UnlockProvider { readonly id: string; key(): CryptoKey | undefined; lock(): void }`
  with the spec's doc comments.
- Produces (keys-passkey): `passkeyUnlock(id: string, key: CryptoKey): UnlockProvider`;
  `new PasskeyKeyStore(unlock: UnlockProvider, storage: Storage)` (item `welive.keys.<unlock.id>`);
  `sessionKey(prf: Uint8Array, credentialId: string): Promise<CryptoKey>` (zeroes `prf`, as now);
  `getCredential(credentials, credentialId?)` (as now); `prfExtension` (`{ prf: { eval: { first: utf8(salt) } } }`).

- [ ] **Step 1: Write the failing tests** in `test/unlock.test.ts`:
  - `a store over an unlock keeps its list under welive.keys.<id>`: `generate('ed25519')` → `storage.getItem('welive.keys.p1.c1')` parses to one record with `ciphertext` and no field holding the 32 secret bytes (hex or base64url).
  - `locked, signing and generating fail denied`: after `unlock.lock()`, `generate` and `sign` reject with `.fail === 'denied'`.
  - `two ids never see each other's keys`: stores over `p1.c1` and `p2.c2` on one storage; each `keys()` lists only its own.
  - `a foreign record fails invalid-input`: copy `welive.keys.p1.c1`'s value into `welive.keys.p2.c2`; p2's signer `sign` rejects `.fail === 'invalid-input'`.
  - `ed25519 and secp256k1 sign bytes that verify`: `verifySigned` valid for both.
  - `the PRF salt and HKDF info are welive.here's`: `prfExtension.prf.eval.first` decodes to `welive.here/passkey/prf/v1`; `sessionKey` of a fixed prf/credential differs from one derived with nano-keys' info string.
- [ ] **Step 2:** Run `cd packages/keys-passkey && bun test test/unlock.test.ts`. Expected: FAIL (no `passkeyUnlock`).
- [ ] **Step 3:** Add `UnlockProvider` to keys-core and export it. In keys-passkey: `unlock.ts` holds `passkeyUnlock`
  (the key held in a closure; `lock()` drops it); `PasskeyKeyStore` takes `(unlock, storage)` and reads `unlock.key()`;
  salt and info strings changed; `PasskeyProvider` builds its store via `passkeyUnlock(credentialId, key)` (its tests'
  storage item expectations move to `welive.keys.<credentialId>`); export the five names.
- [ ] **Step 4:** Run `bun test` in keys-passkey and keys-core, `bunx tsc --noEmit`. Expected: all PASS.
- [ ] **Step 5:** Commit: `feat(keys): UnlockProvider; the passkey store seals under one`.

### Task 3: The domain and loopback app redirects

**Files:** Modify `packages/auth/wrangler.toml`, `packages/auth/src/auth.ts`, `packages/auth/README.md`; Test
`packages/auth/test/oidc.test.ts`

- [ ] **Step 1: Write the failing test** `a deployed identity accepts loopback app redirects and refuses other http`:
  with `BETTER_AUTH_URL: 'https://welive.here'`, `adminCreateOAuthClient` with redirect URI
  `http://127.0.0.1:5398/` succeeds, `http://localhost:6001/callback` succeeds, `http://example.com/cb` is refused.
- [ ] **Step 2:** Run `cd packages/auth && bun test test/oidc.test.ts`. Expected: FAIL on the first assertion.
- [ ] **Step 3:** `allowInsecureRedirectUri: (url) => loopback(url.href)` (comment: RFC 8252 loopback redirects;
  only `register-app` registers apps). `[env.production.vars] BETTER_AUTH_URL = "https://welive.here"`. README: the
  deployed origin, issuer `https://welive.here/api/auth`, Google redirect URI
  `https://welive.here/api/auth/callback/google`, and that local sites may use loopback redirect URIs.
- [ ] **Step 4:** `bun test` in packages/auth. Expected: all PASS.
- [ ] **Step 5:** Commit: `feat(auth): welive.here origin; loopback app redirects when deployed`.

### Task 4: One tap: PRF from the passkey ceremonies, kept until sign-out

**Files:**
- Create: `packages/auth/site/unlocks.ts` (the unlock kept for the browser), `packages/auth/site/shelf.ts` (IndexedDB)
- Modify: `site/page.ts` (an `unlocks` property beside `auth`), `site/main.ts`, `site/sign-up.ts`, `site/sign-in.ts`,
  `site/account.ts`, `site/client.ts`, `packages/auth/package.json` (dependency `@welive.here/keys-passkey: workspace:*`)
- Test: `packages/auth/test/unlocks.test.ts`, `packages/auth/test/site.test.ts`

**Interfaces:**
- Produces (site-internal, not package exports):
  `type Shelf = { get(): Promise<{ id: string, key: CryptoKey } | undefined>, put(v: { id: string, key: CryptoKey }): Promise<void>, clear(): Promise<void> }`;
  `idbShelf(): Shelf` (database `welive.here`, store `unlock`, one record `current`);
  `type Unlocks = { save(personId: string, credentialId: string, prf: Uint8Array): Promise<void>, current(personId: string): Promise<UnlockProvider | undefined>, forget(): Promise<void>, prfFor(credentialId: string): Promise<Uint8Array | undefined> }`;
  `makeUnlocks(shelf: Shelf, credentials = navigator.credentials): Unlocks` (`prfFor` is `getCredential(credentials, id)`'s
  prf, undefined when it fails `invalid-input`); `prfOf(result): { credentialId: string, prf: Uint8Array } | undefined`
  (reads `webauthn.response.id` and `webauthn.clientExtensionResults.prf.results.first`, ArrayBuffer or base64url).
- `save` stores `{ id: '<personId>.<credentialId>', key: await sessionKey(prf, credentialId) }`, replacing any record
  (one unlocked person per browser). `current` returns `passkeyUnlock(id, key)` when the record's id starts with
  `<personId>.`, else clears the shelf and returns undefined.

- [ ] **Step 1: Write the failing tests**:
  - unlocks.test.ts (a memory Shelf): `save then current gives an unlock with id p1.c1`; `current for another person is undefined and clears the shelf`; `forget clears`; `save zeroes the prf bytes`; `prfOf reads an ArrayBuffer and a base64url string, undefined without prf`.
  - site.test.ts: `sign-up asks for PRF and saves the unlock before leaving` (addPasskey called with `extensions` equal to `prfExtension` and `returnWebAuthnResponse: true`; the stub returns `{ data: { user: { id: 'p1' } }, webauthn: {…prf…} }`; `unlocks.save` called with `'p1'`, the credential id, the prf); `sign-up without PRF on create gets it with the same credential` (`unlocks.prfFor` stub called with that id); `sign-up with no PRF at all still signs in, saves nothing`; `sign-in with a passkey saves the unlock`; `adding a passkey on /account saves its unlock`; `sign out forgets the unlock`.
- [ ] **Step 2:** Run `cd packages/auth && bun test test/unlocks.test.ts test/site.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. The person id comes from the verify response (`data.user.id`), else `getSession()`.
  The no-PRF-on-create fallback is `unlocks.prfFor(credentialId)` (tests stub `unlocks`; none touch `navigator.credentials`).
  `main.ts` sets `unlocks = makeUnlocks(idbShelf())` on every page.
- [ ] **Step 4:** `bun test` in packages/auth; `bunx tsc --noEmit`. Expected: all PASS.
- [ ] **Step 5:** Commit: `feat(auth): one passkey tap signs in and unlocks; the key kept until sign-out`.

### Task 5: The minimal keys page

**Files:** Create `packages/auth/site/keys.ts`; Modify `site/main.ts` (`/keys` → `auth-keys`), `site/account.ts`
(a "Your keys" link); Test `packages/auth/test/site.test.ts`

- [ ] **Step 1: Write the failing tests** (`<auth-keys>`, stubbed `auth` and `unlocks`, memory `localStorage`):
  - `signed out goes to /sign-in and forgets the unlock`.
  - `no unlock and no passkey says "Add a passkey to make keys"`; `no unlock with a passkey says "Sign in with your passkey to unlock your keys"`.
  - `unlocked lists keys and New Ed25519 key / New secp256k1 key add one each` (rows show scheme, label, public key; secp256k1 also its address).
  - `the page never renders secret material` (rendered text contains no stored ciphertext and no 64-hex run).
- [ ] **Step 2:** Run the site tests. Expected: FAIL.
- [ ] **Step 3:** Implement `<auth-keys>` over `new PasskeyKeyStore(await unlocks.current(personId), localStorage)`;
  generate `ed25519` and `secp256k1`. Minimal layout in the existing styles.
- [ ] **Step 4:** `bun test` in packages/auth; tsc. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(auth): the keys page, a proving surface`.

### Task 6: Acceptance in Chrome

**Files:** Create `e2e/keys.e2e.ts`; Modify `packages/auth/README.md`, `AGENTS.md`

- [ ] **Step 1: Write the test**, virtual authenticator with `hasPrf: true`, one context per person:
  1. Alice signs up with a passkey (one `credentials.create`), opens `/keys`, adds an Ed25519 and a secp256k1 key; two rows.
  2. Reload: still two rows and unlocked.
  3. Sign out, sign in with the passkey: the same two keys, unlocked.
  4. In the page: every `welive.keys.*` record has a `ciphertext`; the IndexedDB key's `crypto.subtle.exportKey('raw', key)` rejects.
  5. Bob, same context, signs up with his own passkey: `/keys` lists none of Alice's keys.
  6. Carol, Google only (fake Google): `/keys` says add a passkey; after "Add a passkey" on `/account`, she adds a key.
  7. Alice signs in through test app 1's authorize (`127.0.0.1:5398`), lands back at the app, then opens `/keys`: unlocked.
- [ ] **Step 2:** `bunx playwright test` (both e2e files). Expected: PASS.
- [ ] **Step 3:** README and AGENTS.md: the keys page, the unlock and where it is kept, the e2e.
- [ ] **Step 4:** Commit: `test(e2e): one tap signs in and unlocks; keys stay sealed and per person`.
