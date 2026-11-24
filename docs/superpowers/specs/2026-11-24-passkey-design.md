# Passkey: keys encrypted under a WebAuthn PRF secret, plain TypeScript

Board: t-09. Follows `2026-11-24-privy-design.md`. First of the sign-in work (user: an initial "sign in" page — "sign in
with Privy", "sign in with Passkey", later Fireblocks, MetaMask — leading to the Keys, Sign and Verify pages of
`nano-keys/design/Main.dc.html`); this round is only the passkey provider.

## Intent
"Sign in with Passkey" (user): "using WebAuthn to create a PRF which is able to encrypt an ED25519 (or SECP256K1) like
kerits does with the Passkey UnlockProvider". The passkey never signs; its PRF output unlocks a store of keys that lives
in the browser encrypted, so the keys survive a reload and are usable only after the passkey is presented.

**Goals:** `nano-keys-passkey`: create a passkey or sign in with one, generate keys under it, list and sign with them;
keys persisted encrypted in browser storage; a real browser test with Chrome's virtual authenticator.
**Non-goals (this round):** the sign-in page and the mockup's pages (next rounds: sign-in + Keys, then Sign, then
Verify); the nano lift; several passkeys sharing one store; key import/export; syncing between browsers.
**Anti-goals:** a private key or the PRF output in storage, a message, an error or a log; a key decrypted longer than
one signature; reusing kerits' code (user: option 2, our own).

## Approaches
- **Own package** (user: 2): WebAuthn PRF → HKDF → AES-GCM over our own keys, no kerits dependency; (rejected) kerits'
  `passkeyUnlockProvider` + `Vaults.withPersistence` behind a second local link.
- **Shape** (*my call*, as Privy's so the sign-in page treats providers alike): a provider that signs you in and gives
  an account; the account gives the key store.

## The package: `@pritzlaff/nano-keys-passkey` (private), no dependency beyond `@pritzlaff/nano-keys`
```ts
class PasskeyProvider {
  constructor(opts?: { name?: string, storage?: Storage, credentials?: CredentialsContainer })
  create(): Promise<PasskeyAccount>   // a new passkey (prompts), PRF-capable, then signed in
  signIn(): Promise<PasskeyAccount>   // pick an existing passkey (prompts; discoverable credential)
}
interface PasskeyAccount {
  readonly credentialId: string       // base64url
  keyStore(): KeyStore & KeyGenerator
  signOut(): void                     // drops the session key
}
```
- **WebAuthn:** `rp.id` the page's hostname, `residentKey: 'required'`, `userVerification: 'required'`, algs -7 and
  -257; the PRF extension evaluated with the fixed salt `utf8('nano-keys/passkey/prf/v1')`. If `create` returns no PRF
  result, one `get` for that credential (as kerits does). No PRF either way → `invalid-input` "this passkey can't
  derive a secret (no PRF)". The user cancelling (`NotAllowedError`) → `denied`.
- **Session key:** HKDF-SHA256 over the 32-byte PRF output (salt the credential id bytes, info
  `nano-keys/passkey/aes-gcm/v1`) → a non-extractable AES-GCM-256 `CryptoKey` (WebCrypto); the PRF bytes zeroed once
  derived. The account holds that key until `signOut`.
- **Keys:** `generate(scheme, label?)` for every scheme `LocalKeyStore` generates; the secret encrypted with a fresh
  12-byte IV and additional data `<key id>|<publicKey or address>`, so a record can't be swapped onto another key. Key id
  `passkey:<scheme>:<n>`. `signer(key)` decrypts per `sign`, signs with keys-core's signer for the scheme, zeroes the
  secret. A record that won't decrypt (another passkey's, tampered) → `invalid-input` "this key won't decrypt with this
  passkey".
- **Storage:** `localStorage` unless given; one item per credential, `nano-keys.passkey.<credentialId>`: a JSON list of
  `{ key, scheme, publicKey?, address?, label?, iv, ciphertext }`; public material only in the clear.

## Proof
- **Quick suite:** a fake `CredentialsContainer` giving a fixed PRF per credential and a `Map`-backed `Storage`:
  create → generate each scheme → sign → `verifySigned` valid; a new `PasskeyProvider` over the same storage →
  `signIn` → the same keys list and sign (a reload); another passkey's `signIn` → its own empty list, and the first
  passkey's records don't decrypt under it; a tampered ciphertext → `invalid-input`; storage never holds the secret
  (no stored string contains it, in hex or base64url); cancel → `denied`; no PRF → `invalid-input`.
- **Real run** (`e2e/passkey.e2e.ts`, Chrome): a test page served on `http://localhost:5394` (WebAuthn refuses an IP
  as the RP id); a CDP virtual authenticator (`WebAuthn.addVirtualAuthenticator`, `ctap2`, `internal`,
  `hasResidentKey`, `hasUserVerification`, `isUserVerified`, `hasPrf`); create, generate ed25519 and secp256k1, sign,
  verify; reload, `signIn`, the keys are there and sign.

## Rules carried over
No private key, seed or PRF output in any message, error, log or storage in the clear; files ≤ 150 lines; exported
types ≤ 10 members; new public names (the user's call): `PasskeyProvider`, `PasskeyAccount`, and the options `name`,
`storage`, `credentials`.

## Builder calls (*my calls*; correct any)
- **First step proves** the virtual authenticator gives a PRF result in this Chrome; if it doesn't, the real run comes
  back to the user (the quick suite stands).
- **Session key held**, not the PRF re-asked per signature: one passkey prompt per sign-in, as a sign-in page implies.
- **`credentials` option** exists for tests and other hosts; default `navigator.credentials`.

## Left open
Nothing.
