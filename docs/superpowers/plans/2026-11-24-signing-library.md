# The Signing Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** make `@pritzlaff/nano-keys` (packages/keys-core) a plain TypeScript signing library with no nano dependency —
data types, signers, a local key store, per-scheme verifiers, content functions — proven by a test per mocked flow;
move the nano layer to keys-app unchanged in behaviour.

**Architecture:** keys-core: TypeBox types + TS interfaces + classes + pure functions. keys-app: the `signing.keys`
nano contract (`Schema.define` over core's types), the verifier/workbench/local-signer pods delegating to core, views,
`nano.json`. Provider packages come later.

**Tech Stack:** Bun workspace, TypeScript, typebox 1.x, @noble/curves 2.4.0, @noble/hashes 2.4.0, canonicalize 5.1.0.

**Spec:** `docs/superpowers/specs/2026-11-24-signing-library-design.md` (nano repo); the earlier contract
`docs/superpowers/specs/2026-11-23-signing-contract-design.md` stands where not revised.

Repo: `/Users/aaron/dev/sandbox/nano/nano-keys`, branch `main`. Commit there; never push. Git writes need the sandbox
disabled. Tests: `cd packages/<pkg> && bun test`; types: `bunx tsc --noEmit` at the nano-keys root; e2e: `bunx
playwright test` at the root (sandbox disabled). Never a bare `bun test` at a repo root.

## Global Constraints
- keys-core's `package.json` dependencies: exactly `@noble/curves` `2.4.0`, `@noble/hashes` `2.4.0`, `typebox` `^1.4.0`, `canonicalize` `5.1.0`. No `@pritzlaff/nano-*`, no `lit`.
- Source files ≤ 150 lines; exported interfaces/object types ≤ 10 members.
- No private key or seed in any returned value, error reason, log, or in `JSON.stringify` / `Object.keys` of a signer or store (private `#` fields).
- Errors: `Object.assign(new Error(reason), { fail: { type, reason } })`, `type` `'invalid-input'` or `'not-found'`.
- `verify` answers an invalid signature `{ valid: false, reason }`; throws only on malformed input.
- A signature carries `scheme` and `payloadKind`.
- Namespaces `signing.keys`, `signing.keys.local`, pod names, the `key-management` runtime and `nano.json` stay as they are.
- New public names are only those this plan lists (the spec's); any other export is a finding.
- `secp256k1` signs `bytes` (ECDSA over sha256(bytes)) and `digest` (the 32 bytes as given) (user).

## Review Focus
1. Non-JSON values to `canonicalJson` (`undefined`, `NaN`, `Infinity`, a BigInt, a cycle) → `invalid-input`, never the string `"undefined"` or an uncaught TypeError. (Task 4)
2. A signer asked for a kind it doesn't list (`Ed25519Signer` with `message`) → `invalid-input` before any signing. (Task 3)
3. A secret visible through `JSON.stringify(signer)`, `JSON.stringify(store)`, `Object.keys`, or `KeyInfo` → none. (Task 3)
4. A malformed JWS (not 3 parts, bad base64url, header not JSON, `alg` not matching the key's scheme) → `invalid-input`. (Task 5)
5. EIP-191 over non-ASCII text: the length in the prefix is the UTF-8 byte length (`'é'` → `\n2`). (Task 4)

---

### Task 1: Split the nano layer out of keys-core (no behaviour change)

**Files:**
- Create: `packages/keys-core/src/data.ts` (plain TypeBox), `packages/keys-app/src/contract/schemas.ts` (the `Schema.define` wrappers)
- Move (`git mv`) from `packages/keys-core/src/` to `packages/keys-app/src/contract/`: `interfaces.ts`, `workbench.ts`, `workbench-view.ts`, `view.ts`, `payload-builder.ts`, `provider.ts` → `contract/core.ts`
- Create: `packages/keys-app/src/contract/verifier.ts` (the `signing.keys/verifier` pod, out of `verify.ts`)
- Modify: `packages/keys-core/src/{encoding,verify,index}.ts`, `packages/keys-core/package.json`, `packages/keys-core/scripts/build.ts`, `packages/keys-app/{package.json,scripts/build.ts,src/local-signer.ts}`, `packages/keys-app/test/*.ts`, `.github/workflows/pages.yml` (unchanged steps unless a path moved), `README.md`, `AGENTS.md`
- Move: `packages/keys-core/test/contract.test.ts` → `packages/keys-app/test/contract.test.ts`

**Interfaces:**
- Produces (keys-core, `src/data.ts`, exported from `src/index.ts`): plain `Type.*` schemas `Base64url`, `Scheme`, `PayloadKind`, `KeyInfo`, `Payload`, `Signature`, `Signed`, `Verdict` (same shapes as today's `schemas.ts`) and their types `type X = Static<typeof X>` under the same names. `encoding.ts` exports `invalid`, `notFound(reason)`, `fromBase64url`, `toBase64url(b)`, `fromHex`, `quote`, with its own `type FailType = 'invalid-input' | 'not-found'` (no nano import). keys-core still exports `verifySigned`, `signedBytes`.
- Produces (keys-app, `src/contract/schemas.ts`): `Schema.define(core.X, 'X')` for each core type, plus today's `SignRequest`, `Supports`, `GenerateRequest`, `SignerEntry`, `WorkbenchSign`, `WorkbenchGenerate` built from core's plain schemas. The nano interfaces, `verifier`, `workbench`, views, as today.

- [ ] **Step 1:** `git mv` the files above; move the contract test; point every import at its new home (keys-app imports core's types from `@pritzlaff/nano-keys`).
- [ ] **Step 2:** Write `data.ts` from today's `schemas.ts` without `Schema.define`; keep the "at least one of publicKey or address" union. The t-25 workaround comment moves to keys-app's `schemas.ts` with the wrappers.
- [ ] **Step 3:** keys-core `package.json`: drop `@pritzlaff/nano-core`, `-elements`, `-ui`, `lit`, the `./provider` export; description "Signing, verifying and content hashing: plain TypeScript, no nano.". `scripts/build.ts`: `dist/lib` only, `typebox` external.
- [ ] **Step 4:** keys-app `package.json`: add `@pritzlaff/nano-elements`, `@pritzlaff/nano-ui`, `lit` to dependencies. `scripts/build.ts`: build `src/contract/core.ts` → `dist/core.js` itself (same externals and `built` footer as `index.js`) instead of copying keys-core's module; stop running keys-core's build.
- [ ] **Step 5: Verify**
  Run: `cd packages/keys-core && bun test` → the eip712, hostile, verify, verify-edges tests pass; `cd packages/keys-app && bun test` → contract, local-signer, workbench, workbench-view pass; `bunx tsc --noEmit` clean; `cd packages/keys-app && bun run build` lists index.js, core.js, nano.json; `bunx playwright test` → 1 passed; `grep -r "@pritzlaff/nano-\|from 'lit'" packages/keys-core/src` → nothing.
- [ ] **Step 6:** README and AGENTS.md: the package table from the spec (core: plain library; providers later; app: nano layer + picker later).
- [ ] **Step 7: Commit** `refactor: keys-core is the plain library; the signing.keys nano layer moves to keys-app`

### Task 2: One Verifier per scheme; secp256k1 signs bytes

**Files:**
- Create: `packages/keys-core/src/interfaces.ts` (TS interfaces), `src/verify/{ed25519,secp256k1,p256,index}.ts` (split from `verify.ts`; delete `verify.ts`)
- Test: `packages/keys-core/test/verify.test.ts`, `verify-edges.test.ts` (imports updated), `test/verifiers.test.ts` (new)

**Interfaces:**
- Produces: `interface Verifier { readonly schemes: readonly Scheme[]; verify(s: Signed): Verdict }`; classes `Ed25519Verifier`, `Secp256k1Verifier` (scheme `secp256k1`), `Eip191Verifier`, `Eip712Verifier`, `P256Verifier`, each `implements Verifier`; `verifySigned(s)` dispatches by `s.signature.scheme` over one instance of each (unknown scheme → `{ valid: false, reason: 'scheme not supported' }`, as today). `signedBytes` unchanged. `interfaces.ts` also declares `Signer`, `KeyStore`, `KeyGenerator` exactly as the spec's "Keys" block.

- [ ] **Step 1: Failing tests** in `verifiers.test.ts`: `new Ed25519Verifier().schemes` is `['ed25519']` (likewise each); each verifier answers `{ valid: false, reason: 'scheme not supported' }`-style for another scheme's signature; secp256k1 `bytes`: a signature by `secp256k1.sign(sha256(data), sk, { prehash: false })` over `{ kind: 'bytes', data }` is valid; the same signature over `{ kind: 'digest', alg: 'sha256', hash: data }` (data 32 bytes) is `valid: false`. Change `verify-edges.test.ts:50` (secp256k1 "doesn't sign bytes") to expect a verdict over bytes instead.
- [ ] **Step 2:** Run `cd packages/keys-core && bun test` → the new tests fail.
- [ ] **Step 3:** Split `verify.ts` by scheme keeping every current rule (lengths, low-s, v bits, address recovery, strict and `unsigned fields:` reason in `Eip712Verifier`); `signs.secp256k1 = ['bytes', 'digest']`, hashing `bytes` with sha256 before `verifyK1`. Update the header comment's per-scheme rules.
- [ ] **Step 4:** keys-core and keys-app tests pass; tsc clean.
- [ ] **Step 5: Commit** `feat(keys-core): a Verifier per scheme; secp256k1 verifies bytes over sha256 (user)`

### Task 3: Signers and LocalKeyStore; the local pod delegates

**Files:**
- Create: `packages/keys-core/src/signers.ts`, `src/local-key-store.ts`, `test/signers.test.ts`, `test/local-key-store.test.ts`
- Modify: `packages/keys-app/src/local-signer.ts` (a thin pod over `LocalKeyStore`), `packages/keys-app/test/local-signer.test.ts`

**Interfaces:**
- Consumes: Task 2's `Signer`, `KeyStore`, `KeyGenerator`, `signedBytes`, `verifySigned`.
- Produces: `Ed25519Signer` (kinds `bytes`, `digest`), `Secp256k1Signer` (`bytes` → sha256 then sign, `digest`; 64-byte r‖s), `Eip191Signer` (`message`), `Eip712Signer` (`typed`; 65-byte r‖s‖v, v 27/28, `native` 0x hex), `P256Signer` (`bytes` with sha256 prehash, `digest`; 64-byte r‖s), each `constructor(key: KeyInfo, secret: Uint8Array)` holding `#secret`. `LocalKeyStore implements KeyStore, KeyGenerator`: `constructor(config?: { seedKeys?: Scheme[] })` (default `['ed25519', 'secp256k1/eip191']`), ids `local:<scheme>:<n>`, `n` = keys so far + 1, EIP-55 `address` for `secp256k1/*`; `signer(key)` unknown → `not-found`.

- [ ] **Step 1: Failing tests:** for every scheme, `LocalKeyStore` generate → `signer` → `sign` each listed kind → `verifySigned` valid; each signer refuses an unlisted kind with `invalid-input` (Review Focus 2); `JSON.stringify(store)`, `JSON.stringify(signer)`, `Object.keys(signer)` contain no secret hex/base64url and `KeyInfo` has only `key, scheme, publicKey, address?, label?` (Review Focus 3); seeds and ids: a default store's `keys()` is `local:ed25519:1`, `local:secp256k1/eip191:2`; `generate('p256')` works.
- [ ] **Step 2:** Run → fail.
- [ ] **Step 3:** Implement, moving signing out of keys-app's `local-signer.ts`.
- [ ] **Step 4:** keys-app's pod: config `seedKeys` now any `Scheme`; `keys` / `sign` / `generate` delegate to one `LocalKeyStore` per build (keep the WeakMap-per-context sharing and its t-26 comment); `supports` from each scheme's signer kinds; `purpose` ≤ 2048-byte check stays in the pod. Update `local-signer.test.ts` where it asserted p256 rejected.
- [ ] **Step 5:** both packages' tests, tsc, `bunx playwright test` pass.
- [ ] **Step 6: Commit** `feat(keys-core): Signers and LocalKeyStore; the local pod delegates to them`

### Task 4: Content functions

**Files:**
- Create: `packages/keys-core/src/content.ts`, `test/content.test.ts`
- Modify: `packages/keys-core/package.json` (`canonicalize` `5.1.0`), `src/index.ts`

**Interfaces:**
- Produces: `type Json = null | boolean | number | string | Json[] | { [k: string]: Json }`; `parseJson(text: string): Json`; `canonicalJson(j: Json): string`; `prettyJson(j: Json): string` (2-space); `utf8(text: string): Uint8Array`; `fromUtf8(b: Uint8Array): string` (fatal decoding → `invalid-input`); `toHex(b): string` (0x), `fromHex`, `toBase64url`, `fromBase64url` (re-exported from encoding); `sha256`, `sha512`, `keccak256`, `blake3` (`Uint8Array → Uint8Array`, 32/64/32/32 bytes); `equalBytes(a, b): boolean`; `eip191Bytes(text): Uint8Array`; `eip191Digest(text): Uint8Array`; `bytesPayload(b)`, `digestPayload(alg: 'sha256' | 'keccak256', hash)`, `messagePayload(text)`, `typedPayload(t: Typed)` → `Payload`. Also export `typedDigest`, `domainSeparator`, `hashStruct`, `type Typed` from `eip712.ts`.

- [ ] **Step 1: Failing tests:** `sha256(utf8('abc'))` = `0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`; `keccak256(utf8(''))` = `0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470`; `blake3(utf8(''))` = `0xaf1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262`; `canonicalJson(parseJson('{"b":1,"a":[1e2,"x"]}'))` = `{"a":[100,"x"],"b":1}`; RFC 8785 §3.2.2's example input gives its §3.2.3 output; `canonicalJson` of `undefined`, `NaN`, `Infinity`, `1n`, a cycle → `invalid-input` (Review Focus 1); `parseJson('{')` → `invalid-input`; `eip191Bytes('é')` starts with `\x19Ethereum Signed Message:\n2` (Review Focus 5); `eip191Digest(text)` equals `signedBytes(messagePayload(text), true)`; `digestPayload('sha256', 31 bytes)` → `invalid-input`.
- [ ] **Step 2:** Run → fail.
- [ ] **Step 3:** Implement; `canonicalJson` wraps `canonicalize`, turning its `undefined` result or throw into `invalid-input`.
- [ ] **Step 4:** tests, tsc pass. **Step 5: Commit** `feat(keys-core): content functions: JSON, canonical JSON, bytes, hashes, EIP-191, payloads`

### Task 5: SIWE and JWS

**Files:**
- Create: `packages/keys-core/src/siwe.ts`, `src/jws.ts`, `test/siwe.test.ts`, `test/jws.test.ts`

**Interfaces:**
- Produces: `type SiweFields = { domain, address, statement?, uri, chainId: number, nonce, issuedAt, expirationTime?, resources?: string[] }` (Version is always `1`); `siweMessage(f: SiweFields): string` (EIP-4361 text layout). `jwsSigningInput(header: Json, claims: Json): string` (`b64url(utf8(JSON.stringify(header))) + '.' + b64url(utf8(JSON.stringify(claims)))`, not canonicalized: RFC 7515 signs the bytes as encoded); `jwsCompact(signingInput: string, signature: Uint8Array): string`; `parseJws(token: string): { header: Json, claims: Json, signingInput: string, signature: Uint8Array }`; `jwsAlg(scheme: Scheme): 'EdDSA' | 'ES256K' | 'ES256'` (`invalid-input` for the EVM schemes).

- [ ] **Step 1: Failing tests:** `siweMessage` of EIP-4361's example fields (domain `service.invalid`, address `0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2`, statement `I accept the ServiceOrg Terms of Service: https://service.invalid/tos`, uri `https://service.invalid/login`, chainId 1, nonce `32891756`, issuedAt `2021-09-30T16:25:24Z`, resources `ipfs://bafybeiemxf5abjwjbikoz4mc3a3dla6ual3jsgpdr4cjr3oz3evfyavhwq/`, `https://example.com/my-web2-claim.json`) equals the spec's example message (check against https://eips.ethereum.org/EIPS/eip-4361); a message without statement omits that paragraph as the EIP says. RFC 8037 A.4: with header `{"alg":"EdDSA"}` and payload text `Example of Ed25519 signing` (a JWS payload of raw bytes: test `jwsCompact` with the RFC's signing input), the RFC's key A.1 verifies the RFC's signature via `Ed25519Verifier` over `bytesPayload(utf8(signingInput))`. `parseJws` of: 2 parts, 4 parts, bad base64url, header `not json`, → `invalid-input` (Review Focus 4).
- [ ] **Step 2:** Run → fail. **Step 3:** Implement. **Step 4:** tests, tsc pass.
- [ ] **Step 5: Commit** `feat(keys-core): SIWE (EIP-4361) messages and JWS (RFC 7515) compact tokens`

### Task 6: One test per mocked flow; docs

**Files:**
- Create: `packages/keys-core/test/flows.test.ts`
- Modify: `README.md` (a "Flows" section: each flow as its one-line composition), `docs/platforms.md` (secp256k1 `bytes` in "What each provider would declare": kerits `secp256k1: [bytes, digest]`)

**Interfaces:**
- Consumes: Tasks 2–5. Produces nothing new.

- [ ] **Step 1: Write the tests,** one `describe` per flow, each with a `LocalKeyStore` key of the flow's scheme: sign, `verifySigned` valid; then tamper:
  - **custom** (ed25519 and secp256k1): `digestPayload('sha256', sha256(utf8(canonicalJson(parseJson(text)))))`; reformatting the JSON (whitespace, key order) gives `equalBytes` true; changing a value gives false; blake3 instead of sha256 gives a different digest; a flipped signature byte or another key's `publicKey` → `valid: false`.
  - **EIP-191:** `messagePayload(text)`; editing the text → `valid: false`; `eip191Digest(text)` equals `signedBytes(payload, true)`.
  - **EIP-712:** `typedPayload` of the mockup's `Approval` (`release` string, `nonce` uint256; domain name, version, chainId 1); changing `nonce` → `valid: false`; an extra unlisted message field → `invalid-input` (strict).
  - **SIWE:** `messagePayload(siweMessage({ …, address: key.address }))`; changing the nonce → `valid: false`.
  - **JWS EdDSA and ES256K:** `bytesPayload(utf8(jwsSigningInput(header, claims)))`, `jwsCompact`, `parseJws` round-trip, verify valid; editing a claim in the token → `valid: false`.
- [ ] **Step 2:** Run → pass (if not, the defect is in Tasks 2–5: fix it there, with a unit test).
- [ ] **Step 3:** Docs as above. **Step 4:** all tests, tsc, build, e2e pass.
- [ ] **Step 5: Commit** `test(keys-core): one test per mocked flow: custom, EIP-191, EIP-712, SIWE, JWS`
