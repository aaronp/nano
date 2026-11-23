# The signing contract: one small nano API, many providers

Board: t-09. Follows the nano dev kit (`2026-11-23-nano-dev-kit-design.md`): the contract's project is built from the
template with `test-nano`, by a fresh agent, as a test of the shipped docs.

## Intent
nano exists partly to break monoliths into small libraries. kerits (distributed identity) has a mature key-management
system (KeyStore, KeyGenerator, KeyGrant, Vault, plugins for algorithms, encryption and unlocking). The experiment:
carve out the **minimal** nano interface a signing API needs, and satisfy it with existing libraries — kerits first,
then MetaMask, Privy, Fireblocks — each a provider behind the same interfaces. Not everything kerits has becomes a
nano interface; only what the contract needs.

**Goals:** a contract small enough to read in a minute; rich enough that each provider's nuances (schemes, what and how
it signs) are described, not hidden; any signature checkable without the provider that made it; a provider
implementing only what it can.
**Non-goals:** transactions, encryption, key deletion or rotation, grants and unlock, persistence (all stay inside the
providers that have them, until a second provider needs one); a nano API change (`Op` stays `action`/`event`).
**Anti-goals:** private keys or seeds in any message; a verifier that trusts the signer's word; one interface that
forces every provider to fake operations it cannot do.

## Approaches
- **Which Key\* concepts become nano interfaces** (user): the minimal set a signing API needs, satisfied by kerits'
  internals; (rejected) mirroring kerits' KeyStore/KeyGenerator/KeyGrant/Vault as interfaces, which external wallets
  could never implement.
- **Generation** (user): its own interface, implemented by the providers that can (not every provider satisfies every
  interface).
- **Op shorthand** (user: left for now): `Op.action(Null, …)` stays; `Op.query`/`Op.command` sugar considered and set
  aside.
- **Who designs, who builds** (user): the contract is settled here; a fresh agent builds the project from it.

## The contract (namespace `pritzlaff.keys`)
```ts
Signer       = ns.interface('Signer',       { keys: Op.action(Null, KeyInfo[]), supports: Op.action(Null, Supports), sign: Op.action(SignRequest, Signature) })
KeyGenerator = ns.interface('KeyGenerator', { generate: Op.action(GenerateRequest, KeyInfo) })
Verifier     = ns.interface('Verifier',     { verify: Op.action(Signed, Verdict) })
```
Every provider implements `Signer`; `KeyGenerator` only where it can make keys (kerits, a local store, Privy; not
MetaMask); `Verifier` is pure computation, one implementation covering every scheme, able to run sandboxed.

**The data** (TypeBox schemas, each a `Schema.define` value):
- Bytes are base64url strings everywhere in the contract.
- `Scheme`: `'ed25519' | 'secp256k1' | 'secp256k1/eip191' | 'secp256k1/eip712' | 'p256'` — an open list: a new
  scheme is a new value, not a new interface.
- `KeyInfo`: `{ key, scheme, publicKey?, address?, label? }` — `key` the provider's opaque reference; at least one of
  `publicKey` (base64url) or `address` (EVM, EIP-55 checksummed).
- `Payload`, by `kind`: `{ kind: 'bytes', data }` · `{ kind: 'message', text }` (EIP-191 personal_sign style) ·
  `{ kind: 'typed', domain, types, primaryType, message }` (EIP-712) · `{ kind: 'digest', alg: 'sha256' | 'keccak256', hash }`.
- `SignRequest`: `{ key, payload, purpose?, purposeText? }` — `purpose` `{ type: string, … }` (≤ 2048 bytes of JSON),
  `purposeText` ≤ 200 characters: why the key is wanted, which a provider may use to decide whether to ask the user.
- `Signature`: `{ scheme, key, publicKey?, address?, payloadKind, value, native? }` — `value` base64url; `native` the
  provider's own form (0x hex, CESR) for display and passing on.
- `Signed`: `{ payload, signature }` — all a verifier needs.
- `Verdict`: `{ valid: boolean, reason? }` (e.g. "address mismatch", "scheme not supported").
- `Supports`: per scheme the payload kinds it signs, and `prompts: boolean` (asks the user per signature).
- `GenerateRequest`: `{ scheme, label? }`.

**Failures** use nano's types: `invalid-input` (an unsupported payload kind or scheme, or a malformed request),
`not-found` (unknown key), `denied` (the user or a policy declined), `timeout` (the wallet didn't answer).

**Rules every implementation keeps:**
1. No private key or seed in any message.
2. `sign` refuses a payload its key's scheme doesn't support (`invalid-input`) before any prompt.
3. A signature carries its `payloadKind` and `scheme`; a verifier never guesses.
4. `verify` answers an invalid signature as `{ valid: false, reason }`; it fails only on malformed input.

## Sequencing (each its own step)
1. **The contract project**, built by a fresh agent from the nano template with only the shipped guides, this
   contract and pointers to kerits' code: the interfaces and schemas, a `Verifier` (ed25519, secp256k1, EIP-191,
   EIP-712), a local reference provider (`Signer` + `KeyGenerator`, in-memory, ed25519 and secp256k1) and a test view
   (choose a signer, sign a payload, verify it, see the verdict). Its gaps in our docs are findings.
2. **kerits as a provider**: kerits' key management implementing `Signer` and `KeyGenerator` (kerits' own
   `kerits-nano` package predates nano 0.4 and is replaced or rebased).
3. **MetaMask** (host isolation: the page's `window.ethereum`), then **Privy** and **Fireblocks** through installers that
   take the provider's settings and deploy a configured signer pod (Fireblocks' secret on a backend, settled then).

## Left open (for the plan or the user)
Where the contract project lives (its own repo from the template, as a micro-front-end, is the expectation); the exact
TypeBox shapes of `typed` (EIP-712's `types` record); which crypto libraries the Verifier uses (small, audited,
browser-ready, e.g. `@noble/curves` and `@noble/hashes`).
