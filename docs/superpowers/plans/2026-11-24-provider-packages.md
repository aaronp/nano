# Provider Packages and the Key-Creation Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `nano-keys-kerits` and `nano-keys-metamask` as plain provider packages, lifted into keys-app pods by one
helper, and a picker in `<keys-workbench>` that creates (kerits, local) or connects (MetaMask) a key.

**Architecture:** each provider package implements keys-core's `KeyStore` (and `KeyGenerator` / `connect` where it
can). keys-app's `storePod` turns a store into a `Signer` pod, adding `KeyGenerator` and the new `Connector` as
declared. The Workbench gains `connect`; its view gains the picker.

**Tech Stack:** Bun workspace, TypeScript, typebox 1.x, @noble/curves 2.4.0, @kerits/core 0.5.40 (local `file:`),
lit, nano 0.5.1.

**Spec:** `docs/superpowers/specs/2026-11-24-provider-packages-design.md` (nano repo); builds on
`2026-11-24-signing-library-design.md`.

Repo: `/Users/aaron/dev/sandbox/nano/nano-keys`, branch `main`. Commit there; never push. Git writes, `bun install`
with new dependencies and `bunx playwright test` need the sandbox disabled. Tests: `cd packages/<pkg> && bun test`;
types: `bunx tsc --noEmit` at the root (rebuild `packages/keys-core` dist first after changing its exports). Never a
bare `bun test` at a repo root.

## Global Constraints
- `@kerits/core` is `file:../../../../kerits/kv4-fml/packages/core` (from `packages/keys-kerits`); no copying of kerits code into nano-keys.
- keys-kerits and keys-metamask: `private: true`; depend on `@pritzlaff/nano-keys` (`workspace:*`) and (kerits) `@kerits/core` only; no `@pritzlaff/nano-*` besides that, no `lit`.
- Source files ≤ 150 lines; exported interfaces/object types ≤ 10 members.
- No private key or seed in any returned value, error reason, log, or `JSON.stringify` / `Object.keys` of a store or signer.
- Errors: `Object.assign(new Error(reason), { fail: { type, reason } })`, `type` `'invalid-input' | 'not-found' | 'denied'`.
- Listing keys never prompts a wallet (`eth_accounts`, never `eth_requestAccounts`, in `keys()`).
- New public names only: `KeritsKeyStore`; `MetaMaskKeyStore`, `Eip1193`, `MetaMaskKeyStore.connect`; `signing.keys.Connector`, Workbench `connect`, `SignerEntry.connects`; namespaces `signing.keys.kerits`, `signing.keys.metamask`; pods `kerits`, `metamask`. Any other export is a finding.
- Existing namespaces, pods, the `key-management` runtime and the local pod's behaviour stay as they are.

## Review Focus
1. A signature from kerits or the fake wallet that our verifier rejects (wrong prehash, r‖s‖v order, v 0/1 vs 27/28) → each scheme × kind verified by `verifySigned`. (Tasks 1, 2)
2. A wallet rejection (EIP-1193 `{ code: 4001 }`) surfacing as a generic error → `denied` with the wallet's message cut to 64 characters. (Task 2)
3. No wallet in the page (`globalThis.ethereum` undefined) → the metamask pod lists no keys, `connect` fails `not-found` "no wallet in this browser", the Workbench's signer list still loads. (Task 3)
4. A kerits error carrying key material in its text → reasons use kerits' `kind` only. (Task 1)
5. The picker offering a scheme the chosen provider can't generate → schemes come from that pod's `supports`; a generate failure shows its reason and leaves the form. (Task 4)

---

### Task 1: keys-kerits (proving the link first)

**Files:**
- Create: `packages/keys-kerits/{package.json,tsconfig.json,bunfig.toml}`, `src/index.ts`, `src/kerits-key-store.ts`, `test/kerits-key-store.test.ts`
- Modify: root `tsconfig.json` only if needed to include the package (it globs `packages/*`)

**Interfaces:**
- Consumes: keys-core `KeyStore`, `KeyGenerator`, `Signer`, `KeyInfo`, `Payload`, `Signature`, `Scheme`, `PayloadKind`, `signedBytes`, `verifySigned`, `toBase64url`, errors (`invalid`, `notFound` from `encoding.ts` — if not exported, construct the same shape locally; don't add keys-core exports).
- Produces: `class KeritsKeyStore implements KeyStore, KeyGenerator` — `constructor(config?: { seedKeys?: ('ed25519' | 'secp256k1')[] })` (default `['ed25519']`), ids `kerits:<scheme>:<n>`, `KeyInfo.publicKey` raw base64url; signers: ed25519 kinds `['bytes', 'digest']`, secp256k1 `['bytes', 'digest']`; `native` = kerits' qb64 for `bytes` signatures, omitted for secp256k1 `digest`.

- [ ] **Step 1: Prove the link.** Create the package with `@kerits/core` as above; `bun install` (network). Then: a scratch import of `InMemoryKeyStores` runs under `bun`; `bun build src/index.ts --target browser` succeeds; `bunx tsc --noEmit` at the root is clean. **If any fails, stop: report BLOCKED with the exact error.** Do not vendor or patch kerits.
- [ ] **Step 2: Failing tests:** `generate('ed25519')` and `generate('secp256k1')` → `KeyInfo`s with ids `kerits:ed25519:1`… and 32 / 33-byte public keys; `generate('p256')` → `invalid-input`; default store lists one ed25519 key; for each scheme × kind: `sign` → `verifySigned` `{ valid: true }`; an unlisted kind (`message`) → `invalid-input`; `signer('nope')` → `not-found`; `JSON.stringify(store)` and `Object.keys(signer)` reveal no secret; ed25519 `bytes` `native` is a qb64 string starting with `0B` (kerits' ed25519 sig code — check `cesr/sigs.ts`; assert the code you find there).
- [ ] **Step 3:** Run → fail. **Step 4:** Implement; sign through kerits' `resolve(rawPublicKey, { purpose: { type: 'nano-keys/sign' }, purposeText: 'Sign with nano-keys' })` → `withSigner`; ed25519 `digest` and `bytes` both `signBytes(signedBytes(p, true))`; secp256k1 `bytes` → `signBytes(data)` (noble prehash), `digest` → `signDigest(hash)` (cast via kerits' `isSecp256k1Signer`); CESR → raw with kerits' `decodeSig`. kerits `Result` errors → `not-found` for a missing key, else `invalid-input` reason `kerits: <kind>`.
- [ ] **Step 5:** tests, tsc pass. **Step 6: Commit** `feat(keys-kerits): KeritsKeyStore over @kerits/core's in-memory store`

### Task 2: keys-metamask

**Files:**
- Create: `packages/keys-metamask/{package.json,tsconfig.json}`, `src/index.ts`, `src/metamask-key-store.ts`, `test/fake-wallet.ts`, `test/metamask-key-store.test.ts`
- Modify: `packages/keys-core/src/encoding.ts` (`FailType` gains `'denied'`; a `denied(reason)` helper beside `notFound`, not exported from index unless the brief's Consumes needs it — prefer constructing the shape in the store)

**Interfaces:**
- Produces: `type Eip1193 = { request(args: { method: string, params?: unknown[] }): Promise<unknown> }`; `class MetaMaskKeyStore implements KeyStore` — `constructor({ provider }: { provider: Eip1193 })`, `keys()` (`eth_accounts`), `connect(): Promise<KeyInfo[]>` (`eth_requestAccounts`), `signer(key)`; keys `<address>#eip191` (`secp256k1/eip191`, kinds `['message']`) and `<address>#eip712` (`secp256k1/eip712`, kinds `['typed']`), `address` EIP-55, no `publicKey`.
- `test/fake-wallet.ts`: `fakeWallet(opts?: { reject?: boolean })` → an `Eip1193` over one noble secp256k1 key that records `requests: { method, params }[]` and answers `eth_accounts` (`[]` until `eth_requestAccounts` was called), `eth_requestAccounts`, `personal_sign` (EIP-191 over the hex-decoded bytes), `eth_signTypedData_v4` (keys-core `typedDigest` of the parsed JSON), returning 0x r‖s‖v, v 27/28; `reject` → throws `{ code: 4001, message: 'User rejected the request.' }`.

- [ ] **Step 1: Failing tests:** `keys()` before connect → `[]` and only `eth_accounts` requested; `connect()` → two keys for the account, EIP-55 address; `#eip191` signs `message` → params `[0x hex of UTF-8 text, address]`, verifies; `#eip712` signs `typed` → params `[address, JSON]` whose `types.EIP712Domain` is present even when the payload's `types` lacks it (derived from the domain's fields in EIP-712 order name, version, chainId, verifyingContract, salt), verifies; rejection → `denied`; `signer('0xabc#eip191')` for an unknown account → `not-found`; an unlisted kind → `invalid-input`.
- [ ] **Step 2:** Run → fail. **Step 3:** Implement. **Step 4:** tests (keys-core's too), tsc pass.
- [ ] **Step 5: Commit** `feat(keys-metamask): MetaMaskKeyStore over EIP-1193 (personal_sign, eth_signTypedData_v4)`

### Task 3: keys-app: storePod, Connector, the kerits and metamask pods

**Files:**
- Create: `packages/keys-app/src/store-pod.ts`, `src/providers/kerits.ts`, `src/providers/metamask.ts`, `test/providers.test.ts`
- Modify: `src/local-signer.ts` (over `storePod`), `src/contract/{interfaces,schemas,workbench}.ts`, `nano.json`, `scripts/build.ts`, `package.json` (deps on the two packages), `test/contract.test.ts`, `test/workbench.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `Connector = ns.interface('Connector', { connect: Op.action(Type.Null(), Type.Array(KeyInfo)) })`; Workbench op `connect: Op.action(WorkbenchConnect, Type.Array(KeyInfo))` with `WorkbenchConnect = { pod: string }`; `SignerEntry.connects: boolean`. `storePod(ns, config: TSchema, create: (config) => KeyStore & Partial<KeyGenerator> & { connect?(): Promise<KeyInfo[]> }, kinds: Partial<Record<Scheme, PayloadKind[]>>, prompts: boolean)` → a `Signer` impl (keys, supports from `kinds`/`prompts`, sign with the ≤2048-byte purpose check) sharing one store per build (keep the WeakMap and its t-26 comment); each provider file adds `.satisfies(KeyGenerator, …)` / `.satisfies(Connector, …)` itself. Pods: `kerits` (`signing.keys.kerits/signer`, config `{ seedKeys }`), `metamask` (`signing.keys.metamask/signer`, no config; store over `globalThis.ethereum`, or one whose `keys()` is `[]` and whose `connect`/`sign` fail `not-found` "no wallet in this browser").

- [ ] **Step 1: Failing tests:** contract: `Connector.ops.connect` and the Workbench `connect` op schemas; workbench over local + kerits + metamask (fake wallet injected as `globalThis.ethereum` in the test) in one runtime: `signers()` has three entries with `generates` true/true/false and `connects` false/false/true; `connect({ pod: 'metamask' })` → two keys, then `signers()` lists them; generate on kerits → signs → verifies through the Workbench; `connect({ pod: 'kerits' })` → `invalid-input` "pod kerits does not connect"; without `globalThis.ethereum` the metamask entry has no keys and no `error`, and `connect` fails `not-found`.
- [ ] **Step 2:** Run → fail. **Step 3:** Implement; local pod rewritten over `storePod` (its tests unchanged and passing; `kinds` written out, replacing the throwaway store).
- [ ] **Step 4:** `nano.json`: pods `kerits` (`seedKeys: ['ed25519']`) and `metamask` in `key-management`, call edges `workbench → kerits`, `workbench → metamask`, modules `signing.keys.kerits: ./kerits.js`, `signing.keys.metamask: ./metamask.js`; `scripts/build.ts` builds those two entries like `index.js`. e2e: the runtime check now also expects `kerits` and `metamask`.
- [ ] **Step 5:** keys-app tests, tsc, build (lists the four modules + nano.json), `bunx playwright test` pass.
- [ ] **Step 6: Commit** `feat(keys-app): storePod, the Connector interface, kerits and metamask pods`

### Task 4: The picker

**Files:**
- Create: `packages/keys-app/src/contract/new-key.ts` (the picker's state and render, used by the view)
- Modify: `src/contract/workbench-view.ts`, `test/workbench-view.test.ts`, `e2e/workbench.e2e.ts`, `README.md`, `AGENTS.md`

**Interfaces:**
- Consumes: Task 3's Workbench `signers` (with `generates`, `connects`, `supports`), `generate`, `connect`.

- [ ] **Step 1: Failing view tests:** "New key" opens the picker listing only pods with `generates` or `connects` (label = pod name); choosing a generator shows a scheme select with exactly that pod's `supports` schemes and a label input, and Create calls `generate({ pod, request: { scheme, label } })`, then the signer list reloads with the new key selected; choosing a connector shows Connect, which calls `connect({ pod })`; a failure shows its reason inside the picker and keeps it open; Cancel closes it.
- [ ] **Step 2:** Run → fail. **Step 3:** Implement (the existing Generate control is replaced by the picker; `workbench-view.ts` stays ≤150 lines).
- [ ] **Step 4:** e2e: open the workbench, New key → `kerits` → `ed25519` → Create, the new `kerits:ed25519:2` key is chosen; sign and verify valid.
- [ ] **Step 5:** README "Run it"/packages table and AGENTS.md list keys-kerits and keys-metamask, the `file:` kerits link (builds only on this machine until kerits publishes), and that a real MetaMask run needs the extension.
- [ ] **Step 6:** all tests, tsc, build, e2e pass. **Step 7: Commit** `feat(keys-app): the key-creation picker: create with a generator, connect a wallet`
