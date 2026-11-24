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

## The contract (namespace `signing.keys`; user, 2026-11-24: was `pritzlaff.keys`)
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
- `Signed`: `{ payload, signature, strict? }` — all a verifier needs. `strict` (user; default `true`): a `typed`
  payload's field that its type doesn't list — in the domain (`EIP712Domain`) or anywhere in the message, at every
  depth (user, 2026-11-24) — is refused (`invalid-input`, naming `Type.field`), so a reader never sees an unsigned
  field as signed: the input must be exactly what the hash covers, as a SAID's data must be. With `strict: false` the
  verifier checks only the listed fields, as wallets (MetaMask, viem) do, and a valid verdict's `reason` names the
  unsigned fields.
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

## The repo (user)
`aaronp/nano-keys`, its own repo, a Bun workspace; kerits integration later.
```
packages/
  keys-core/    @pritzlaff/nano-keys          the contract (interfaces + schemas), the Verifier (@noble/curves, @noble/hashes),
                                              and the general sign-and-verify view
  keys-app/     @pritzlaff/nano-keys-app      the independent app: a local in-memory Signer + KeyGenerator (dev only) and a
                                              nano.json placing it beside core's Verifier and view; published to Pages
  keys-kerits/  @pritzlaff/nano-keys-kerits   later: Signer + KeyGenerator over published @kerits/*, its own app
  keys-privy/   @pritzlaff/nano-keys-privy    later: an installer (app id → log in) deploying a configured signer, its own app
```
Each provider package is an app: its own `nano.json` places its signer beside core's Verifier and view, published to
its own Pages path, opened in nano by `?src=` or `test-nano`.

**The Workbench** (user's name): a nano view sits over one pod, so the general view is the view of a pod
`signing.keys/workbench` providing `signing.keys.Workbench`, which needs every `Signer` (role `signers`), the
`Verifier` and any `KeyGenerator` in its runtime and reaches them through `ctx.all` (each by its pod). Its ops name the
chosen signer pod: list the signers with their keys and supports, sign, verify, generate. Its view is
`<keys-workbench>`.

**The sign-and-verify view is general** (user: "a general way to call/test signing is important"): it works with
whichever `Signer` pods its runtime has — choose one, see its keys and what it supports, build a payload of a kind it
supports, sign, verify through the Verifier, see the verdict and the signature (and generate a key where the signer
also provides `KeyGenerator`). It never knows which provider it talks to.

## Sequencing (each its own step)
1. **`keys-core` and `keys-app`**, built by a fresh agent from the nano template with only the shipped guides, this
   contract and nothing of our conversation. Its gaps in our docs (a workspace of several packages is one the
   template doesn't describe) are findings.
2. **`keys-kerits`**, once kerits publishes a current `@kerits/*` (kerits' own `kerits-nano` package predates nano
   0.4 and is replaced or rebased onto `@pritzlaff/nano-keys`).
3. **`keys-privy`**; then MetaMask (host isolation, the page's `window.ethereum`) and Fireblocks (its secret on a
   backend, settled then).

## Left open (for the plan or the user)
The exact
TypeBox shapes of `typed` (EIP-712's `types` record); how the view lists the `Signer` pods of its runtime
(several pods provide one interface).
