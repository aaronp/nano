# The signing library: plain TypeScript first, nano last

Board: t-09. Revises the order and packages of `2026-11-23-signing-contract-design.md` (the contract): the signing, verifying and
content logic is built and proven as an ordinary TypeScript library first; the nano interfaces are lifted over it
afterwards.

## Intent
The Workbench mockups (Keys, Sign with flows: custom, EIP-191, EIP-712, SIWE, JWS; Verify with tamper) show flows that
differ per technology. Before any of them become nano pods and subscriptions, the pieces they're made of should exist
as small, strongly typed, tested TypeScript (user: "typical Typescript interfaces … and TypeBox declarative types";
"we then 'lift' those into our nano design … after they're tested/proven working").

**Goals:** small single-responsibility interfaces and functions that compose into each mocked flow; a verifier that
stays simple and honest; every flow provable by a test with no nano in it.
**Non-goals:** nano interfaces, pods, views or subscriptions (later, the lift); wallet providers (Privy, MetaMask,
Fireblocks, kerits: later, each a `KeyStore`); a UI.
**Anti-goals:** private keys or seeds leaving a `KeyStore`; a verdict that claims more than "this key signed these
bytes"; a step abstraction (`Transform`, `Flow` objects) before something needs one.

## Approaches
- **Where integrity lives** (user): the verified result covers only the signed data, the public key or address, and the
  signature. Whether edited upstream data (the JSON, the text) still gives the signed data is a concern above signing
  and verifying: rerun the functions, compare bytes.
- **Content steps** (user): plain typed map functions (text → JSON, JSON → canonical JSON, text → bytes, bytes → hash,
  …); (rejected) a `Transform` interface with one implementation per algorithm, as over-engineered.
- **Nano last** (user): later, each function can become a nano interface and a flow a set of subscriptions in a
  runtime; a UI can make those subscriptions behind the scenes as steps are turned on and off.
- **The packages** (user): `nano-keys` is the core library, with no nano dependency; each provider is its own package
  (`nano-keys-privy`, `nano-keys-fireblocks`, …); `nano-keys-app` depends on the providers it offers, so it can show a
  picker for creating keys, and holds the nano layer.

## The packages
| Package | npm | Depends on | Holds |
|---|---|---|---|
| `packages/keys-core` | `@pritzlaff/nano-keys` | `@noble/curves`, `@noble/hashes`, `typebox`, `canonicalize` (RFC 8785, user: "a small JCS library"); never `@pritzlaff/nano-*` | the data, Signer/KeyStore/KeyGenerator/Verifier, the signers and verifiers, `LocalKeyStore`, the content functions |
| `packages/keys-<provider>` (later) | `@pritzlaff/nano-keys-privy`, `-fireblocks`, `-kerits`, `-metamask` | `@pritzlaff/nano-keys`, the vendor's SDK | that provider's `KeyStore` (and `KeyGenerator` where it can); its setup is its constructor config |
| `packages/keys-app` | `@pritzlaff/nano-keys-app` (private) | `@pritzlaff/nano-keys`, the provider packages, `@pritzlaff/nano-*` | the nano lift: today's `signing.keys` interfaces, Verifier and Workbench pods, views, `nano.json`; the key-creation picker over the providers it depends on |

keys-core's nano files today (`interfaces.ts`, `provider.ts`, `workbench.ts`, `workbench-view.ts`, `view.ts`,
`payload-builder.ts`, the `Schema.define` wrappers) move to keys-app, which keeps the `signing.keys` and
`signing.keys.local` namespaces and pods; the local signer pod there delegates to `LocalKeyStore`. `LocalKeyStore`
stays in core (*my call*): it is the reference provider every test uses and has no vendor dependency.

**The data** (plain TypeBox types, `Type.*`, no `Schema.define`): `Scheme`, `PayloadKind`, `Payload`, `KeyInfo`,
`Signature`, `Signed`, `Verdict`, with the shapes the contract already has (bytes base64url in the data types).
keys-app wraps these with `Schema.define`.

**Keys:**
```ts
interface Signer       { readonly key: KeyInfo; readonly kinds: readonly PayloadKind[]; sign(p: Payload): Promise<Signature> }
interface KeyStore     { keys(): Promise<KeyInfo[]>; signer(key: string): Promise<Signer> }   // one per provider
interface KeyGenerator { generate(scheme: Scheme, label?: string): Promise<KeyInfo> }        // only where it can
```
- Signers: `Ed25519Signer` (bytes, digest), `Secp256k1Signer` (bytes, sha256 first; digest), `Eip191Signer` (message),
  `Eip712Signer` (typed), `P256Signer` (bytes, digest). Each holds its key privately; `sign` refuses a kind it
  doesn't list (`invalid-input`-style error) before signing.
- `LocalKeyStore` implements `KeyStore` and `KeyGenerator`, in memory (today's keys-app local signer, moved).
- A provider's setup step is its constructor's config (later e.g. `new PrivyKeyStore({ appId })`).

**Verifying** — signed data + public key or address + signature → `Verdict`, nothing more:
```ts
interface Verifier { readonly schemes: readonly Scheme[]; verify(s: Signed): Verdict }
```
- `Ed25519Verifier`, `Secp256k1Verifier`, `Eip191Verifier` (recovers the address), `Eip712Verifier` (keeps `strict`),
  `P256Verifier`: today's `verify.ts` split by scheme, each keeping its current rules (low-s, v bits, lengths). A
  `verify(s)` that dispatches by `s.signature.scheme` over all of them is what keys-app's nano Verifier delegates to.

**Content functions** (pure, typed, each a few lines; noble's hashes underneath):

| From → to | Functions |
|---|---|
| text → JSON | `parseJson(text): Json` (fails on bad JSON) |
| JSON → text | `canonicalJson(j): string` (RFC 8785 JCS), `prettyJson(j): string` |
| text ↔ bytes | `utf8(text): Uint8Array`, `fromUtf8(b): string`, base64url / hex both ways |
| bytes → hash | `sha256`, `sha512`, `keccak256`, `blake3` (each `Uint8Array → Uint8Array`) |
| EIP-191 | `eip191Bytes(text)` (the prefixed bytes), `eip191Digest(text)` |
| EIP-712 | `domainSeparator`, `hashStruct`, `typedDigest` (today's `eip712.ts`, moved) |
| SIWE (EIP-4361) | `siweMessage(fields): string` |
| JWS (RFC 7515) | `jwsSigningInput(header, claims): string`, `jwsCompact(input, sig): string`, `parseJws(token)` |
| hash → payload | `bytesPayload(b)`, `digestPayload(alg, hash)`, `messagePayload(text)`, `typedPayload(t)` |

A flow is a composition of these, ending in a `Payload` for a `Signer`, e.g. custom:
`digestPayload('sha256', sha256(utf8(canonicalJson(parseJson(text)))))`. EIP-191 and EIP-712 flows end in
`messagePayload` / `typedPayload`, because a wallet prefixes and hashes itself; `eip191Digest` and `typedDigest` exist
to show those steps, not to replace them.

**Tamper, as the mockups show it:** recompute with the same functions from the edited input; compare to the signed
data (`equalBytes`); separately `verify` with an edited signature or key. Each link is a function call; no API.

## Proof
- Unit tests per function and per signer/verifier, with known vectors (RFC 8032, RFC 8785, EIP-191/712's examples,
  EIP-4361's example message, RFC 7515 / 8037 EdDSA JWS).
- One test per mocked flow (custom, EIP-191, EIP-712, SIWE, JWS EdDSA and ES256K): build, sign with `LocalKeyStore`,
  verify valid; tamper the input, the signature, the key: each detected at its link.
- keys-core's and keys-app's existing tests keep passing, moved with the code they test (the nano tests to keys-app).

**secp256k1 over bytes** (user, 2026-11-24): the `secp256k1` scheme signs `bytes` as ECDSA over sha256(bytes), as
kerits' `signBytes`, KERI events and JWS ES256K do, as well as `digest` (the 32 bytes as given). The same key's `bytes`
and `digest` signatures cover different inputs; the payload kind says which.

## Rules carried over
No private key or seed in any value the library returns or logs; a signature carries its `scheme` and `payloadKind`;
`verify` answers an invalid signature with `{ valid: false, reason }` and fails only on malformed input; files ≤ 150
lines; exported types ≤ 10 members; every new public name is the user's call.

## Builder calls (*my calls*, from the builder check; correct any)
- **Errors:** the library throws today's duck-typed shape, `Object.assign(new Error(reason), { fail: { type, reason } })`
  with `type` `invalid-input` or `not-found`, so the nano layer passes them through unchanged and its tests stand.
- **What moves:** the library has `Signer.sign(Payload)`; signers set `native` (0x hex for EVM) as today. `SignRequest`'s
  `purpose`/`purposeText` and their limits, `Supports` (built from each signer's `kinds`) and `GenerateRequest` stay in
  keys-app: they're the nano contract's, not the library's.
- **`LocalKeyStore`:** keeps today's `seedKeys` config, default seeds (`ed25519`, `secp256k1/eip191`) and key ids
  (`local:<scheme>:<n>`); now generates every scheme, `p256` included, so keys-app's `seedKeys` accepts it.
- **Types:** interfaces use `Static<typeof T>` of the plain TypeBox types; keys-app's `Schema.define` wraps the same
  schema objects, so a value of one is a value of the other.
- **Picker:** each provider package exports its constructor and its config's TypeBox type; keys-app's picker lists the
  providers it depends on, renders a provider's config as its setup step, then calls `generate`. No registry type
  until a second app needs one.
- **Build:** keys-core (`@pritzlaff/nano-keys`) keeps its `src` + `dist/lib` exports and `prepublishOnly` build, minus
  its `./provider` nano module export, which moves to keys-app.

## Left open (for the plan or the user)
Nothing.
