# Privy: a provider over the user's Privy app, plain TypeScript first

Board: t-09. Follows `2026-11-24-provider-packages-design.md` (kerits, MetaMask) and the library's `KeyStore` / `Signer`.

## Intent
Sign with keys held by Privy (embedded wallets), as a provider beside kerits and MetaMask. First as plain TypeScript
(user: "we don't need to use nano though -- we can write typical typescript functions, and then 'lift' them behind
nano interfaces later"): a `PrivyProvider` which, given an app id and client id, gives a `PrivyAccount`, which gives
the key interfaces (user).

**Goals:** `nano-keys-privy`; Privy's Ethereum wallet signs EIP-191 and EIP-712, its Solana wallet signs ed25519
(user: "add an ed25519 key, yes"); every signature verifies with the library's `verifySigned`; a real login in
automated tests, with Privy's test account (user: "if we can use 'real' Privy accounts ... for our testing, let's do it").
**Non-goals (this round):** the nano lift — later a `privy` installer pod whose view takes the ids and, through nano.ui's
`HostDeploy`, deploys a configured Privy signer pod and a runtime wiring `workbench` to it (user agreed the shape;
built later); the picker; server wallets (the app secret needs a backend); login methods other than email.
**Anti-goals:** a private key outside Privy's iframe; the app secret anywhere in this code; test credentials in a
commit or a trace.

## Approaches
- **Plain first** (user): no nano in this round; the lift above comes after it's proven.
- **The EIP-1193 signing** (user: option 2): `MetaMaskKeyStore`'s list-and-sign over any EIP-1193 wallet moves to
  keys-core as `Eip1193KeyStore` (user: "the name is fine"), used by MetaMask and Privy; (rejected) keys-privy reusing
  `MetaMaskKeyStore` under its MetaMask name.
- **Testing** (user): fakes for the quick suite, and a real run against Privy with its test account.

## keys-core: `Eip1193KeyStore`
`Eip1193` (the type) and today's `MetaMaskKeyStore` body, as is, move to `packages/keys-core/src/eip1193-key-store.ts`:
`new Eip1193KeyStore({ provider })`, `keys()` by `eth_accounts`, two keys per account (`#eip191`, `#eip712`), the
signers, `withDomain`, 4001 → `denied`. keys-core gains the exports `Eip1193KeyStore` and `Eip1193`.
`MetaMaskKeyStore extends Eip1193KeyStore` and adds only `connect()`; keys-metamask still exports `Eip1193` (re-exported,
its public name kept). Its tests stand unchanged; the moved signing's tests move with it.

## keys-privy: `@pritzlaff/nano-keys-privy` (private), over `@privy-io/js-sdk-core`
```ts
class PrivyProvider {
  constructor(cfg: { appId: string, clientId: string })
  sendCode(email: string): Promise<void>                     // Privy emails a one-time code
  login(email: string, code: string): Promise<PrivyAccount>  // makes the embedded wallets on first login
  current(): Promise<PrivyAccount | undefined>               // the session already logged in, after a reload
}
interface PrivyAccount {
  readonly address: `0x${string}`   // the Ethereum wallet, EIP-55
  keyStore(): KeyStore
  logout(): Promise<void>
}
```
- **Setup** (Privy's vanilla-JS recipe): one Privy client with `LocalStorage`; its hidden iframe (`embeddedWallet.getURL()`,
  `setMessagePoster`, messages from that iframe only to `embeddedWallet.onMessage`); `initialize()` before any call. Made
  on first use, once per `PrivyProvider`; `logout` removes the iframe and its listener.
- **Wallets:** on login, the Ethereum wallet (`embeddedWallet.create` when the user has none) and the Solana wallet
  (`createSolana` when none); their providers by `getEthereumProvider` / `getSolanaProvider`.
- **`keyStore()`:** the Ethereum keys from `Eip1193KeyStore` over Privy's Ethereum provider, plus
  `<solana address>#ed25519` (`scheme: 'ed25519'`, `publicKey` the address's 32 bytes, base64url; a Solana address is
  the base58 public key). Its signer: kinds `bytes` and `digest` (the 32 hash bytes signed as bytes, as kerits does),
  through the Solana provider's `signMessage`; `value` the 64-byte signature, `native` its base58.
- **Errors:** `current()` with no session → `undefined`; a signer asked before login can't exist; a wrong code →
  `invalid-input` with Privy's message (never the code); other Privy failures pass through.

## Proof
- **Quick suite** (offline): `Eip1193KeyStore` with MetaMask's fake wallet; `PrivyProvider` over a fake Privy client
  (login, `current`, logout, first login creating both wallets, a returning user creating none); the ed25519 signer over
  a fake Solana provider backed by a noble key: signatures verify, a tampered message doesn't.
- **Real run** (`e2e/privy.e2e.ts`, Chrome): a small test page of keys-privy served at `http://127.0.0.1:5393`; logs in
  with the test account, lists the three keys, signs with each, `verifySigned` valid, an edited payload invalid; then
  `current()` after a reload finds the session, and `logout`. Skipped when the `PRIVY_*` values are absent.
- **Values:** `nano-keys/.env` (git-ignored): `PRIVY_APP_ID`, `PRIVY_CLIENT_ID`, `PRIVY_TEST_EMAIL`, `PRIVY_TEST_CODE`;
  the Playwright config loads it (`process.loadEnvFile`). The Privy client must allow the origin `http://127.0.0.1:5393`.

## Rules carried over
No private key in any message, error or log; files ≤ 150 lines; exported types ≤ 10 members; new public names only
as listed here (`Eip1193KeyStore`, `Eip1193` in core; `PrivyProvider`, `PrivyAccount`).

## Builder calls (*my calls*; correct any)
- **First step proves the unknowns** in the real run before the rest is built: that Privy's Ethereum provider answers
  `eth_accounts` (else `PrivyAccount` lists its one address itself) and `eth_signTypedData_v4`; and what the Solana
  `signMessage` takes and returns in this SDK, and that it signs the bytes as given (plain ed25519). If the Solana
  signature isn't plain ed25519 over the bytes, the ed25519 key comes back to the user.
- **`PrivyProvider` is a class** (one public name, not a factory beside a type); its Privy client is made inside, and
  tests pass a fake through a module-internal seam (not exported).
- **Base58:** a few-line decoder/encoder in keys-privy, no new dependency.
- **Traces:** the real run keeps no trace (`trace: 'off'`), so the test code never lands in `test-results`.

## Left open
Nothing.
