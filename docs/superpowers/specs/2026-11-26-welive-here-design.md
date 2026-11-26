# welive.here: sign-in and passkey-sealed keys

## Intent

`welive.here` is the sign-in home other sites send people to. A person signs in there (passkey or Google today, more
methods later) and gets one stable `personId`. On welive.here they can generate Ed25519 and secp256k1 keys, sealed
under their passkey's WebAuthn PRF secret, so the keys are usable only after that passkey unlocks them.

The user is building the landing page and UI separately. This project supplies what sits behind it: the identity
service, the key interfaces and the passkey unlock, well tested, plus a minimal page that proves them end to end.

Later (not this round): a general `sign(bytes, purpose)` that a signed-in person uses to approve on-chain
transactions, from welive.here and for other sites. Nothing here builds it; nothing here may block it.

## Goals

- A new sub-project `nano/welive.here`, its own git repo (git-ignored by nano, as `nano-keys` is), a Bun workspace.
- Sign-in as nano-auth does it today: passkey-first sign-up, passkey sign-in, Google (optional), explicit linking,
  the OIDC provider (authorization code + PKCE) for other sites, `user.id` as `personId` and the ID token's `sub`.
- Key generation for a signed-in person: `ed25519` and `secp256k1` (the copied store keeps the schemes it already
  supports), each key's secret sealed (AES-GCM) under a key derived from the passkey's PRF secret.
- `UnlockProvider` (the user's name): what unlocks a person's keys. The passkey is its first instance.
- One tap: the passkey prompt that signs a person in (or signs them up) also yields the PRF secret, so a second
  prompt is never needed to unlock.
- The keys' interfaces stay the tested ones: `KeyStore` (`keys()`, `signer(key)`), `KeyGenerator`
  (`generate(scheme, label?)`), `Signer`.

## Non-goals

- `sign(bytes, purpose)`, cross-site signing, transaction approval UI.
- Keys stored anywhere but the device (the user chose the device). Keys do not follow a person to a new device or
  browser, and clearing site data loses them.
- Recovery, backup, export of keys.
- Unlock methods other than the passkey; sign-in methods other than passkey and Google.
- The landing UI (the user's). The minimal keys page here is a proving surface, to be replaced.
- Publishing packages to npm.

## Anti-goals

- A private key, seed, PRF output or derived key in the clear in any message, log, trace, storage or server request.
- The server ever receiving key material (it never does: keys live only on the device).
- Accounts joined by email or display name (nano-auth's rule stands).

## Approaches

- **A. Copy keys-core, keys-passkey and nano-auth into welive.here** (chosen by the user): fully standalone, builds
  anywhere; the copies drift from nano-keys, and fixes don't flow between them.
- B. Move nano-auth in with its history and `file:`-link keys-core and keys-passkey from nano-keys: one copy of each,
  but welive.here builds only next to a nano-keys checkout until the packages are published.
- C. Link everything from nano-keys: the deployed service would live in another repo, defeating the split.

## Constraints

- Files ≤ 150 lines; exported types ≤ 10 members (nano-keys' rules carry over).
- New public names (exports, options, packages) are the user's call; the names below marked *proposed* need a yes.
- Never push; the user makes the remote and the PRs.
- Copies start from nano-keys `main` at `0b1dac4`, recorded in welive.here's first commit message.
- welive.here starts empty: nano-auth was never deployed, so there is no D1 data or passkey to carry over.

## The how (decided)

### Repo

`nano/welive.here/`, `git init`, added to nano's `.gitignore` beside `nano-keys/`. Root: `package.json`
(workspaces `packages/*`), `tsconfig.json`, `playwright.config.ts`, `e2e/`, `AGENTS.md`, `.gitignore` (`node_modules`,
`dist`, `.dev.vars`, `.wrangler/`, `test-results/`, `.env`).

Packages (directory names copied; npm scope `@welive.here`, the user's):

| Directory | From | npm name |
|---|---|---|
| `packages/keys-core` | nano-keys `keys-core`, whole, with its tests | `@welive.here/keys` |
| `packages/keys-passkey` | nano-keys `keys-passkey`, with its tests | `@welive.here/keys-passkey` |
| `packages/auth` | nano-keys `nano-auth`, whole (service, site, client, scripts, migrations, tests, Makefile) | `@welive.here/auth` |

The first commit is the plain copy with imports renamed and every copied test passing; changes come after it.

### Domain

- Production `BETTER_AUTH_URL` is `https://welive.here`; the passkey relying party id is `welive.here` (the apex,
  so later subdomains can use the same passkeys). Locally it stays `http://localhost:5396`.
- The issuer is `https://welive.here/api/auth`; Google's redirect URI `https://welive.here/api/auth/callback/google`.
- Apps may register `http://127.0.0.1:<port>/…` and `http://localhost:<port>/…` redirect URIs even when the identity is
  deployed on https (loopback redirects, RFC 8252), so the user's local sites can sign in against the real
  welive.here. Any other http redirect URI stays refused. Registration stays as nano-auth has it: only the operator's
  `register-app` command registers apps (the HTTP client-management routes are disabled), so no stranger can register a
  loopback redirect; codes are PKCE-bound in any case.

### UnlockProvider (proposed shape)

In `keys-core`, beside `KeyStore` and `KeyGenerator`:

```ts
export interface UnlockProvider {
  /** Names whose keys these are: the storage item and the sealing AD are scoped by it. */
  readonly id: string
  /** The sealing key while unlocked; undefined once locked. */
  key(): CryptoKey | undefined
  /** Forget the sealing key: signing and generating then fail `denied`. */
  lock(): void
}
```

- keys-passkey's existing store (`PasskeyKeyStore`, today built over a `() => CryptoKey | undefined` and a storage
  item name) is built over an `UnlockProvider` and `Storage` instead. Its sealing, record format, key ids
  (`passkey:<scheme>:<n>`) and tests stay.
- The passkey's `UnlockProvider` is made from a credential id and its PRF secret (the existing `sessionKey` HKDF to a
  non-extractable AES-GCM key; the PRF bytes are zeroed after). Its `id` is `<personId>.<credentialId>`, so two people
  on one browser never see each other's keys, and the storage item is `welive.keys.<id>`.
- The PRF salt and HKDF info strings become `welive.here/passkey/prf/v1` and `welive.here/passkey/aes-gcm/v1` (new
  domain, new credentials: nothing to stay compatible with).
- `PasskeyProvider`'s own `create()`/`signIn()` (its own WebAuthn prompts) are not used by welive.here; sign-in owns the
  prompt. Whether to keep them in the copy is the builder's call (keep if their tests still pass untouched).

### One tap

- Sign-up: the site's `addPasskey({ context, createSession: true })` also passes `extensions: { prf: { eval: { first:
  <salt> } } }` and `returnWebAuthnResponse: true` (both in `@better-auth/passkey` 1.7.28's client), and reads
  `clientExtensionResults.prf.results.first`. Some authenticators give PRF only on `get`; then the page asks for the
  same credential once more (`allowCredentials` = that id), as keys-passkey's `createCredential` already does.
- Sign-in: `signIn.passkey({ extensions, returnWebAuthnResponse: true })`, same read. The credential id is the
  returned `webauthn.response.id` (base64url): the passkey actually used is the one whose keys unlock. Checked in
  1.7.28's client: with `returnWebAuthnResponse` both calls return `{ webauthn: { response, clientExtensionResults } }`.
- No PRF result (the authenticator doesn't support it): sign-in still succeeds; the keys page says this passkey can't
  protect keys.
- Google-only people: signed in, but no keys until they add a passkey on `/account` (that add also returns PRF).
- Keys are sealed under one credential: a person's second passkey does not unlock keys made under the first (each
  passkey has its own key list). Known limit.

### Staying unlocked across the redirect

Sign-in and sign-up end in a page load (`/account`, or the app's authorize redirect), which loses an in-memory key.
**Proposed:** the non-extractable AES-GCM `CryptoKey` is kept in IndexedDB under the `UnlockProvider` id (a
`CryptoKey` stores as itself; its bytes can never be read out, only used by this origin). It is deleted on sign-out,
and when the page finds no session. Otherwise the keys page would need its own passkey tap after every sign-in.
The key is stored before the page leaves, including when sign-in continues an app's authorize redirect. A sign-in as
a different person deletes every stored `CryptoKey` that isn't theirs (one unlocked person per browser).

### The minimal keys page

`/keys` on the identity site (beside `/account`): signed out → to `/sign-in`; signed in without an unlock → "add a
passkey to make keys" or "sign in with your passkey to unlock"; unlocked → the key list (scheme, label, public key or
address) and "New Ed25519 key" / "New secp256k1 key". No signing UI (that's `sign(bytes, purpose)`, later).

## Acceptance (e2e, Chrome's virtual authenticator with PRF, as nano-keys' `e2e/passkey.e2e.ts` already runs)

1. Alice signs up with a passkey (one prompt), opens `/keys`, generates an Ed25519 and a secp256k1 key; both list.
2. Reload: still unlocked (the stored `CryptoKey`); a signer for each key signs bytes that keys-core's verifiers accept.
3. Sign out, sign in with the passkey (one prompt): the same two keys, unlocked.
4. Storage holds no secret in the clear: every record's secret is a ciphertext; the IndexedDB entry is a
   non-extractable `CryptoKey` (`exportKey` refuses).
5. Bob, on the same browser, signs up with his own passkey: he sees none of Alice's keys.
6. Carol signs in with Google only: `/keys` asks her to add a passkey; after adding one she can generate keys.
7. nano-auth's existing acceptance (same `personId` across two apps via Google; a second person apart) still passes.

## Left to the builder

- Which keys-core files to keep (keep everything unless a copy fails to build; trimming is not a goal).
- How the keys page is laid out (minimal; it is replaced by the user's UI).
- The IndexedDB layout under the proposed scheme.
- Ports for welive.here's local dev (reuse 5396–5399 if nano-keys' servers aren't needed alongside, else pick new).
