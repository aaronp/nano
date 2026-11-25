# The Sign page, plain first

Board: t-09. Follows `2026-11-24-sign-in-and-keys-design.md` (keys-web: the sign-in hub and the Keys page). The design
reference is the Sign screen of the user's mockup `nano-keys/design/Main.dc.html` (lines ~75-240 for the markup; its
`PRESETS()`, `PROVIDERS()` and stage builder ~435-700 for the copy). Replicate its inline values in our own lit
components; don't copy its runtime.

## Intent
The next page of the mockup over the real providers. You pick a flow and one of your signed-in keys, see each step
the flow takes with its real output (no fake hashes), and sign with that key's provider. "Sign with" on the Keys page
leads here. The Verify page is next, and takes this page's signature.

**Goals:** the mockup's Sign page for four flows (EIP-191, EIP-712, SIWE, JWS) over every signed-in provider's keys;
real stage outputs from keys-core; a signature that `verifySigned` accepts; a real Chrome run.
**Non-goals (this round):** the Custom pipeline (user: option 1, a disabled "later" card); the Verify page (next
round); the nano lift; kerits.
**Anti-goals:** a private key, PRF output or Privy code in state, the DOM, a log or storage in the clear; a signing
prompt the user didn't click Sign for; a stage showing a value other than what is actually signed.

## Approaches
- **Custom pipeline** (user: 1): left for later; (rejected) a cut-down one limited to what signers accept (unlike the
  mockup); (rejected) widening `Payload`'s digest algorithms to BLAKE3/SHA-512/none (a public type change).
- **Plain module plus lit element** (*my call*, the only sensible way): `flows.ts` (plain TS over keys-core) builds a
  flow's stages and payload; `<keys-sign>` renders them and signs through the chosen key's `KeyStore`; (rejected)
  reusing keys-app's workbench view, which is the nano layer.

## The page: `<keys-sign>` at `#/sign` (user approved the name)
In `packages/keys-web`, with the property `sessions: Sessions` (as `<keys-list>`) and the header tabs Keys / Sign /
Verify (Verify disabled "next").

- **Left (aside):** "Flow": a card per flow with the mockup's names, descriptions and curve labels: EIP-191 ·
  personal_sign, EIP-712 · typed data, SIWE · EIP-4361, JWS / JWT, and Custom pipeline disabled "Later". "Signing
  key": every signed-in session's keys (provider dot, name as in the Keys table, provider sub-line), each enabled only
  if it can sign the chosen flow, otherwise greyed with the reason:
  - EIP-191 and SIWE: scheme `secp256k1/eip191` (a `message` payload)
  - EIP-712: `secp256k1/eip712` (a `typed` payload)
  - JWS: `ed25519` (EdDSA), `secp256k1` (ES256K), `p256` (ES256): `jwsAlg(scheme)`, signing
    `bytesPayload(utf8(signingInput))`

  "＋ Create new key…" opens the Keys page's New key form here.
- **Right:** the pipeline strip (the flow's step names); card 1 the input, with the mockup's sample values (EIP-191
  message text; EIP-712 typed-data JSON; SIWE domain, URI, statement, nonce, issued-at, with "Address and chain ID
  come from the signing key"; JWS claims JSON); then the numbered stages, each with its title, sub-line, "Set by …"
  pill and output, computed by keys-core:
  - EIP-191: Prefix (`eip191Bytes`), Hash (`eip191Digest`)
  - SIWE: Compose message (`siweMessage`, address from the key, chain id 1), then EIP-191's two
  - EIP-712: Parse & validate, hashStruct (`domainSeparator`, `hashStruct`), Digest (`typedDigest`); invalid JSON or
    typed data → the error on that stage, later stages blocked, Sign disabled
  - JWS: Protected header (`{ alg: jwsAlg(scheme), typ: 'JWT' }`), Encode (`jwsSigningInput`), Hash (EdDSA: none;
    ES256K/ES256: SHA-256 of the signing input, done by the signer)

  The Sign card: title, the provider's note and button label from the mockup's `PROVIDERS()` (Local "Sign locally",
  Privy "Request signature"; Passkey and MetaMask: ours, in the same style); disabled while no fitting key is chosen or
  a stage has an error. No fitting key → the mockup's red block with "Create a secp256k1 key" / "Create an ed25519
  key" opening New key. The result: the signature (hex for EVM keys, as `Signature.native`; base64url otherwise),
  r/s/v for EVM signatures, the compact token (`jwsCompact`) for JWS; "Open in verifier →" shown, disabled "next".
- **Kept for Verify:** the last `{ payload, signature }` stays in memory in the page (not storage) for the next round.
- **Keys page:** "Sign with" enabled; it opens `#/sign` with that key chosen and a flow it fits.
- **Errors:** a provider's failed `sign` (denied, signed out) shows its reason as text; nothing is kept.

## Proof
- **Quick suite** (happy-dom): `flows.ts` per flow, each stage output equal to keys-core's function on the sample
  input, and the payload signed by a `LocalKeyStore` key passes `verifySigned`; a JWS token passes `parseJws` and its
  signature verifies for each of EdDSA, ES256K, ES256; `<keys-sign>`: keys that don't fit a flow are disabled with the
  reason, bad EIP-712 JSON blocks Sign, a rejected `sign` shows text and no result, "Sign with" preselects the key.
- **Real run** (`e2e/web.e2e.ts`, extended): with a passkey key, sign EIP-191 and JWS (ed25519) and check them with
  keys-core's `verifySigned` in the page; with `.env`, also EIP-191 with Privy's EVM key. Screenshot the Sign page.

## Rules carried over
No secret in state, DOM, log or storage; files ≤ 150 lines; exported types ≤ 10 members; the only new public name is
`<keys-sign>` (user approved).

## Builder calls (*my calls*; correct any)
- SIWE's chain id is 1 (keys carry no chain); the address is the key's `address`.
- JWS header is `{ alg, typ: 'JWT' }`; claims are signed as typed, not canonicalized (RFC 7515).
- Passkey's Sign button "Sign with passkey", note "Unlocked with your passkey for this signature."; MetaMask's
  "Request signature", note "MetaMask asks you to confirm."

- **A key is chosen by provider and key id** (key ids are unique only within one store). The route carries the
  choice: `#/sign?provider=<id>&key=<encoded key id>`. `<keys-sign>` reads it, and "Sign with" links to it.
- **Tabs:**
  - The Keys / Sign / Verify tabs become one shared template of links (`#/keys`, `#/sign`; Verify disabled "next"). The
    Keys page and the Sign page both use it, and the Keys page's disabled Sign stub goes.
  - The header nav stays "Sign in / Keys", marked as current on both Keys and Sign.
  - `main.ts` routes `#/sign` as well.
- **New key from Sign:** the same `newKeyForm` template, with its own state on `<keys-sign>`. The scheme is
  preselected to what the flow needs (`secp256k1/eip191`, `secp256k1/eip712` or `ed25519`), and the new key is chosen
  once created. The block's button names that scheme ("Create a secp256k1/eip191 key").
- **Matching keys to flows:**
  - Privy and MetaMask list each EVM account as an `#eip191` and an `#eip712` key. Local and Passkey can generate
    either.
  - The default chosen key is the first one that fits; a greyed key is the expected case, not an error.
- **What is signed:** the flow's real payload (`messagePayload`, `typedPayload`, or `bytesPayload` of the JWS signing
  input). The signer and `verifySigned` compute the same prefix and hash the stages show.
  - Any edit to the input, flow or key clears a shown result.
- **Samples and formats:**
  - The SIWE and other sample values are the mockup's fixed strings, not generated.
  - The address is shown as the key gives it.
  - r/s/v appear only for EVM signatures (65 bytes, r‖s‖v).
  - ES256K and ES256 values are raw r‖s, which is JWS's format, so `jwsCompact` takes `fromBase64url(value)` as is.
- **Real run:** it extends the existing `e2e/web.e2e.ts`, which already sets up the virtual authenticator. It checks
  each signature by calling keys-core's `verifySigned` from the test (keys-core imported into the Playwright test,
  as the passkey test page does), on the payload and signature read from the page.

## Left open
Nothing.
