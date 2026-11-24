# Sign-in Hub and Keys Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `packages/keys-web`: a plain lit page — a sign-in hub (Local, Privy, Passkey, MetaMask; Fireblocks "later") and the mockup's Keys page listing every signed-in provider's keys, with New key — proven in Chrome.

**Architecture:** One plain-TS state module (`sessions.ts`) holds the signed-in providers and their `KeyStore`s; `sign-ins.ts` turns each provider package's sign-in into a session; two lit elements render the pages; `main.ts` routes `#/sign-in` / `#/keys`. Built with `Bun.build` and served on `localhost:5395`.

**Tech Stack:** Bun, TypeScript, lit 3, happy-dom (unit), Playwright + CDP virtual authenticator (e2e).

**Spec:** `docs/superpowers/specs/2026-11-24-sign-in-and-keys-design.md` (nano repo). Code: `/Users/aaron/dev/sandbox/nano/nano-keys`, branch `main`. Design reference: `nano-keys/design/Main.dc.html` (the user's untracked folder: read it, never commit it).

## Global Constraints
- Commit on `main` in nano-keys; never branch, never push; stage files by name (never `design/`). Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Git writes, `bun install` with new deps and Playwright need the Bash sandbox disabled (`dangerouslyDisableSandbox: true`).
- No private key, PRF output or Privy code in component state after the call, the DOM, a log or storage in the clear. Never read or print `.env`.
- Source files ≤ 150 lines; exported types ≤ 10 members.
- New public names: the package `@pritzlaff/nano-keys-web` (private), elements `<keys-sign-in>`, `<keys-list>`. Module exports inside the package are internal (it's an app, not a library; nothing re-exported from an index).
- Styles: the mockup's values (fonts Inter / JetBrains Mono, page `#F6F7F9`, text `#14171C`, muted `#4A5160`, borders `#E3E6EB`; every other value, the primary button's blue included, read exactly from `design/Main.dc.html`), provider dot colours from its `PROVIDERS()` (Local, Privy, MetaMask if present; Passkey: a teal from its palette).
- Privy app id / client id reach the page at build time from `process.env.PRIVY_APP_ID` / `PRIVY_CLIENT_ID` (`Bun.build` `define`); absent → the Privy card says "Privy isn't configured" and is disabled.
- Tests: `cd packages/<pkg> && bun test`; `bunx tsc --noEmit` at the root; `bunx playwright test` at the root. Never a bare `bun test` at a root. Privy is rate-limited: one full Playwright run per task; on Privy's "couldn't connect", wait ~4 minutes, retry once.

## Review Focus
1. A sign-in that fails (wrong Privy code, passkey cancelled) → no session added, an error shown as text, the card still usable.
2. Two providers signed in, one signed out → only its keys leave the table.
3. A key with no public key (MetaMask/Privy EVM keys) or no address → `—` cells, not "undefined".
4. Reload → Privy restored without a prompt, Passkey signed out, Local's keys new (and labelled as in-memory).
5. New key with only Local signed in → offers Local only; Passkey after sign-in → offered, and its new key appears.

---

### Task 1: scaffold and `sessions.ts`

**Files:**
- Create: `packages/keys-web/{package.json,tsconfig.json,bunfig.toml}` (as keys-app's: deps `@pritzlaff/nano-keys`, `-privy`, `-passkey`, `-metamask` `workspace:*`, `lit` `^3.0.0`; dev `@happy-dom/global-registrator` as keys-app's; `test/dom.ts` preload)
- Create: `packages/keys-web/src/sessions.ts`, `packages/keys-web/test/sessions.test.ts`

**Interfaces (produced):**
```ts
type ProviderId = 'local' | 'privy' | 'passkey' | 'metamask'
type Session = { provider: ProviderId, account: string, store: KeyStore, generates: readonly Scheme[], signOut(): void | Promise<void> }
type Row = { provider: ProviderId, key: KeyInfo }
class Sessions {
  constructor(local?: LocalKeyStore)          // Local always present: account 'This browser (in memory)', generates every scheme LocalKeyStore does
  list(): readonly Session[]                   // local first, then sign-in order
  add(s: Session): void                        // replaces an existing session of that provider
  remove(p: ProviderId): Promise<void>         // calls its signOut; 'local' can't be removed (no-op)
  rows(): Promise<Row[]>                       // every session's keys, in list order
  listen(fn: () => void): () => void           // called after add/remove; returns unsubscribe
}
```

- [ ] **Step 1:** Tests over fake `KeyStore`s: Local present at start and not removable; `add` then `rows` has both providers' keys tagged; `add` of the same provider replaces; `remove` calls `signOut` and drops its rows; `listen` fires on add/remove and stops after unsubscribe; a store whose `keys()` rejects → `rows()` rejects with that error (the caller shows it).
- [ ] **Step 2:** Run `cd packages/keys-web && bun test`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `bunx tsc --noEmit`. Commit: `feat(keys-web): sessions — the signed-in providers and their keys`.

### Task 2: `<keys-list>` and New key

**Files:**
- Create: `packages/keys-web/src/{format.ts,keys-list.ts,new-key.ts,styles.ts}`, `packages/keys-web/test/keys-list.test.ts`

**Interfaces:** Consumes `Sessions`, `Row`. Produces `<keys-list>` with property `sessions: Sessions`; `format.ts`: `curveName(scheme)` (`ed25519` → `Ed25519`, `secp256k1*` → `secp256k1`, `p256` → `P-256`), `short(s)` (first 12 … last 8 when longer than 24), `hexOf(base64url)`, `identifier(key)` → `{ label: 'EVM address' | 'Solana address', value } | undefined` (Solana when the provider is Privy and the scheme `ed25519` — the key id's prefix before `#` is the address).

- [ ] **Step 1:** Tests (happy-dom; render, await `updateComplete`): a fixed set of rows renders one table row each with Name (label, else key id), Provider name, Curve, shortened public key hex or `—`, identifier label+value or `—`; tabs Sign/Verify disabled; New key's provider select lists only sessions with non-empty `generates`; choosing Local, `ed25519`, name "alice" and Create calls `generate('ed25519', 'alice')` and the new row shows "alice"; a `generate` rejection shows its reason as text and adds nothing.
- [ ] **Step 2:** FAIL (missing). **Step 3:** Implement, styled to the mockup's Keys page (`design/Main.dc.html` lines ~40-90, and the New key form ~330-400). **Step 4:** PASS; tsc.
- [ ] **Step 5:** Commit: `feat(keys-web): the Keys page and New key`.

### Task 3: `<keys-sign-in>` and the sign-ins

**Files:**
- Create: `packages/keys-web/src/{sign-ins.ts,keys-sign-in.ts}`, `packages/keys-web/test/keys-sign-in.test.ts`

**Interfaces:**
- `sign-ins.ts`: `privySession(account: PrivyAccount): Session` (account = its address; `generates: []`; signOut → `account.logout()`), `passkeySession(account: PasskeyAccount): Session` (account = `short(credentialId)`; generates every scheme; signOut → `account.signOut()`), `metamaskSession(store: MetaMaskKeyStore, address): Session` (`generates: []`; signOut drops the session only).
- `<keys-sign-in>` properties: `sessions: Sessions`, `privy?: PrivyProvider` (absent → "Privy isn't configured"), `passkey: PasskeyProvider`, `wallet?: Eip1193` (absent → "No wallet in this browser"). Cards: Privy (email → Send code → code → Sign in), Passkey (Create passkey / Sign in with passkey), MetaMask (Connect), Fireblocks (disabled, "Later"). A signed-in card shows its account and Sign out. "Continue to keys" (`href="#/keys"`) once any session besides Local exists. The code input is cleared after the login call, success or failure.

- [ ] **Step 1:** Tests with fakes (a fake `PrivyProvider`-shaped object, keys-passkey's `test/fake-credentials.ts` through a real `PasskeyProvider` over a `Map` storage, keys-core's `test/fake-wallet.ts`): Passkey Create → session added, card shows the account; Privy wrong code → error text, no session, code field empty; Privy good code → session; MetaMask without wallet → disabled with the text; Sign out → session removed; Continue appears only after a non-local sign-in.
- [ ] **Step 2:** FAIL. **Step 3:** Implement, styled to the mockup's cards. **Step 4:** PASS; tsc.
- [ ] **Step 5:** Commit: `feat(keys-web): the sign-in hub — Privy, Passkey, MetaMask; Fireblocks later`.

### Task 4: the page, the real run, docs

**Files:**
- Create: `packages/keys-web/{index.html,src/main.ts,scripts/serve.ts}` — `main.ts`: one `Sessions`; on load `privy?.current()` → restored session; MetaMask: `eth_accounts` non-empty → session; routes `#/sign-in` (default) and `#/keys` with the mockup's header; `serve.ts` builds with `define` for the Privy ids and serves on `localhost:5395`
- Modify: `playwright.config.ts` (a fourth `webServer`, `http://localhost:5395/`)
- Create: `e2e/web.e2e.ts`
- Modify: `AGENTS.md`, `README.md` (a keys-web line each)

- [ ] **Step 1:** `e2e/web.e2e.ts` (virtual authenticator with `hasPrf: true`, as `e2e/passkey.e2e.ts`): sign-in page shows four provider cards; Create passkey → its card shows Sign out; Continue → Keys page; New key: Passkey, `ed25519`, name "web-test" → the row "web-test" with Provider Passkey and a public key; if `PRIVY_TEST_EMAIL` is set: back, Privy email + code → its three keys appear in the table (`trace: 'off'` for this test); reload → Keys page still lists Privy's keys (restored), Passkey's card offers sign-in again. Save screenshots of both pages to `test-results/keys-web-*.png`.
- [ ] **Step 2:** Run `bunx playwright test`. Expected: all pass. Look at the screenshots against the mockup; fix obvious spacing/colour gaps.
- [ ] **Step 3:** Every package's `bun test`; `bunx tsc --noEmit`.
- [ ] **Step 4:** Commit: `test(keys-web): sign in with a passkey and Privy, list and create keys, in Chrome; docs`.
