# Provider packages and the key-creation picker

Board: t-09. Follows `2026-11-24-signing-library-design.md` (the library): its `KeyStore` / `KeyGenerator` / `Signer`
interfaces, and keys-app as the nano layer that depends on the providers it offers.

## Intent
Choose a provider, then create a key with it (user: "choose a (1) provider to then (2) create a key"), in the
Workbench, over real providers rather than only the local one. Each provider is its own package, plain TypeScript
over `@pritzlaff/nano-keys`; keys-app lifts each into a nano pod.

**Goals:** `nano-keys-kerits` and `nano-keys-metamask`; a picker in the Workbench that creates (or, for a wallet,
connects) a key with any provider pod in reach; one way to lift any provider's `KeyStore` into a pod.
**Non-goals (this round):** Privy and Fireblocks (no accounts yet; each gets its settings page or `.env` when we come
to it, user); kerits' vault, unlock, persistence and pre-rotation; the mockups' full Keys/Sign/Verify pages.
**Anti-goals:** private keys outside a provider; a pod changing the deployment; a wallet prompt the user didn't ask
for (listing keys never prompts).

## Approaches
- **Order** (user): kerits, then MetaMask; Privy and Fireblocks later, once accounts exist.
- **kerits dependency** (user: C): link the local checkout `~/dev/sandbox/kerits/kv4-fml/packages/core`
  (`@kerits/core` 0.5.40) by `file:`; switch to the published package when kerits publishes. Until then the
  package builds only on this machine: CI and the Pages build of keys-app break, accepted.
- **How the picker adds providers** (user: A): one pod per provider, deployed up front in keys-app's `nano.json`;
  the picker chooses among them; a provider's settings are its pod's config. (Rejected: the picker deploying pods at
  runtime — a pod can't `apply`; that would be a new nano capability.)

## The packages
| Package | npm | Depends on | Holds |
|---|---|---|---|
| `packages/keys-kerits` | `@pritzlaff/nano-keys-kerits` | `@pritzlaff/nano-keys` (workspace), `@kerits/core` (`file:../../../../kerits/kv4-fml/packages/core`) | `KeritsKeyStore` |
| `packages/keys-metamask` | `@pritzlaff/nano-keys-metamask` | `@pritzlaff/nano-keys` (workspace) | `MetaMaskKeyStore`, `Eip1193` |

Neither depends on `@pritzlaff/nano-*` besides `nano-keys`. Both are `private: true` until kerits publishes (*my
call*: a `file:` dependency can't be published).

**`KeritsKeyStore implements KeyStore, KeyGenerator`** — over kerits' `InMemoryKeyStores.create()`:
- `generate('ed25519' | 'secp256k1', label?)`; any other scheme → `invalid-input`. Key id: `kerits:<scheme>:<n>`
  (as `LocalKeyStore`'s ids, *my call*). `KeyInfo.publicKey`: raw base64url (32 bytes ed25519, 33 compressed
  secp256k1).
- Signers: ed25519 kinds `bytes`, `digest` (kerits `signBytes` over the bytes or the 32 hash bytes); secp256k1 kinds
  `bytes` (kerits `signBytes`, noble's sha256 prehash — the library's `secp256k1` bytes rule) and `digest` (kerits
  `signDigest`). `Signature.value`: the raw signature bytes; `native`: kerits' CESR qb64 signature.
- Each sign resolves the key through kerits' `resolve(publicKey, purpose)` → `withSigner`. kerits requires a
  `SignPurpose`; the library's `Signer.sign(p)` has none, so the store passes a fixed `{ purpose: { type:
  'nano-keys/sign' }, purposeText: 'Sign with nano-keys' }` (*my call*; the pod's `purpose` reaching kerits is a
  later change to the library's `Signer`).
- kerits' `Result` errors become the library's errors: key not found → `not-found`, anything else → `invalid-input`
  with kerits' `kind` as the reason (never a secret).
- Proof: every scheme × kind signed by kerits verifies with the library's `verifySigned`.

**`MetaMaskKeyStore implements KeyStore`** (not `KeyGenerator`: a wallet doesn't make keys for us):
- `type Eip1193 = { request(args: { method: string, params?: unknown[] }): Promise<unknown> }`;
  `constructor({ provider }: { provider: Eip1193 })` — keys-app passes `window.ethereum`.
- `keys()`: `eth_accounts` (never prompts) → per account two keys, `<address>#eip191` (`secp256k1/eip191`) and
  `<address>#eip712` (`secp256k1/eip712`), each with the EIP-55 `address`, no `publicKey`.
- `connect(): Promise<KeyInfo[]>`: `eth_requestAccounts` (prompts) → the same keys. (user, 2026-11-24: added.)
- Signers: `#eip191` signs `message` via `personal_sign` with params `[0x hex of the UTF-8 text, address]`; `#eip712`
  signs `typed` via `eth_signTypedData_v4` with `[address, JSON of { types (with EIP712Domain derived from the domain
  when absent), domain, primaryType, message }]`. The 65-byte r‖s‖v result → `value` base64url, `native` its 0x hex.
- A user rejection (EIP-1193 error code 4001) → `denied`; the library's error types gain `'denied'` (*my call*: the
  nano contract already lists it).
- Proof: a fake EIP-1193 provider over a noble key, recording each request: the method names and params are as
  above, and every signature verifies with `verifySigned`. A real MetaMask run is manual (the extension).

## keys-app: lifting providers, the picker
- **One lift:** `storePod(namespace, config, create)` builds a `Signer` pod (and `KeyGenerator` where the store has
  `generate`, and `Connector` where it has `connect`) over any provider's store, one store per build. The local signer
  pod is rewritten with it; behaviour unchanged.
- **Pods** in `nano.json`'s `key-management` runtime, call edges from `workbench`: `kerits` (`signing.keys.kerits/signer`)
  and `metamask` (`signing.keys.metamask/signer`), beside `signer`. Modules `kerits.js` and `metamask.js` built like
  `index.js`. Without `window.ethereum`, the metamask pod lists no keys and `connect` fails `not-found` with
  "no wallet in this browser".
- **`Connector`** (a new nano interface; user, 2026-11-24: added): `signing.keys.Connector { connect: Op.action(Null,
  KeyInfo[]) }`; the Workbench gains `connect({ pod })`, and `SignerEntry` gains `connects: boolean`.
- **The picker** in `<keys-workbench>`: "New key" → the provider pods that generate or connect → for a generator, a
  scheme (from its `supports`) and an optional label → Create; for a connector, Connect → the signer list refreshes
  and the new key is chosen.
- **Proof:** the Workbench tests over the kerits pod and a metamask pod with the fake provider; the e2e creates a kerits
  key in the picker, signs and verifies in Chrome.

## Rules carried over
No private key in any message, error or log; files ≤ 150 lines; exported types ≤ 10 members; new public names only
as listed here; namespaces `signing.keys.<provider>`; the `key-management` runtime.

## Builder calls (*my calls*, from the builder check; correct any)
- **The kerits link is proven first:** the plan's first step installs `@kerits/core` by `file:` (its `cesr-ts` GitHub
  dependency and libsodium `postinstall` need the network), bundles `InMemoryKeyStores` for the browser, and runs
  `bunx tsc --noEmit` over it. If any of that fails, the work stops and comes back to the user: no vendoring of
  kerits' code (that defeats wrapping the existing library). Bundle size and a second noble copy are accepted.
- **`window.ethereum`:** the metamask pod runs with nano's default `isolation: 'host'` (in the page), so it reads
  `globalThis.ethereum` at build; under any sandboxed isolation it finds none and says so.
- **`storePod`:** each provider's pod is declared statically: the caller says which of `KeyGenerator` / `Connector` it
  satisfies (as the local pod's `.satisfies(KeyGenerator, …)` does today); no runtime interface selection.
- **kerits `native`:** the CESR qb64 signature for `bytes` (from `signBytes`); omitted for secp256k1 `digest`
  (`signDigest` returns raw bytes).
- **kerits seed keys:** the kerits pod takes `seedKeys` config like the local pod (default `['ed25519']`), so its list
  isn't empty on load; keys live in memory and vanish on reload, as the local pod's do.
- **`denied`:** keys-core's `encoding.ts` `FailType` gains `'denied'` (its one definition); nano's `Fail` already has it.

## Left open
Nothing.
