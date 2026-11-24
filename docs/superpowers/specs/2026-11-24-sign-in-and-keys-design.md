# Sign-in hub and the Keys page, plain first

Board: t-09. Follows `2026-11-24-privy-design.md` and `2026-11-24-passkey-design.md`. The design reference is the
user's mockup `nano-keys/design/Main.dc.html` (its README: replicate the inline values — colours, sizes, spacing,
radii — in our own components, don't copy its runtime).

## Intent
User: an initial "sign in" page — "sign in with Privy", "sign in with Passkey", later Fireblocks, MetaMask — "that would
then get you to the pages shown here, where we could list keys", and the Privy sign-in is what makes Privy an option
for creating keys. Sign-in is a **hub** (user): several providers signed in at once; the Keys page lists all their keys
together, as the mockup's mixed table does.

**Goals:** a sign-in page with a card per provider; the mockup's Keys page over the real providers; New key in a
signed-in provider that generates; a real Chrome test through both pages.
**Non-goals (this round):** the Sign and Verify pages (next rounds); the nano lift; Fireblocks; kerits (its link and
0.6 MB bundle; it joins with the nano lift or when kerits publishes); a "Created" column (`KeyInfo` has no time; not
added without the user).
**Anti-goals:** a private key, PRF output or Privy code in the page's state, the DOM, a log or storage in the clear; a
wallet or passkey prompt the user didn't click for.

## Approaches
- **Hub, not gate** (user).
- **Plain first** (*my call*, the user's rule for this work: "typical Typescript ... then 'lift' those into our nano
  design"): a plain web page over the provider packages, no nano; (rejected for now) building straight into keys-app's
  nano views.
- **lit custom elements** (*my call*): keys-app's views are lit, so the components move into nano views with little
  change; (rejected) the mockup's own React runtime, or hand-written DOM.

## The package: `packages/keys-web` (`@pritzlaff/nano-keys-web`, private)
Depends on `@pritzlaff/nano-keys`, `-privy`, `-passkey`, `-metamask`, `lit`. A static page built with `Bun.build`
(target browser) and served on `http://localhost:5395` (WebAuthn needs a hostname; Privy's client allows the origin —
the user adds it in the dashboard).

- **Sessions** (`sessions.ts`, plain TS, the one piece of state): the providers you're signed in to, each
  `{ provider: 'local' | 'privy' | 'passkey' | 'metamask', account label, store: KeyStore, generates: Scheme[] }`;
  `signIn`/`signOut` per provider; `keys()` is every session's keys tagged with its provider. Local is always signed in
  (a `LocalKeyStore`, keys gone on reload, labelled so). On load: Privy's `current()` restores its session without a
  prompt; MetaMask lists only if `eth_accounts` already has accounts; Passkey stays signed out until clicked (its
  session key isn't kept across reloads, by design).
- **`<keys-sign-in>`:** one card per provider, in the mockup's card style. Privy: email → Send code → code → Sign in
  (errors shown as text; the code never kept after the call). Passkey: Create passkey / Sign in with passkey. MetaMask:
  Connect (disabled "no wallet in this browser" without `window.ethereum`). Fireblocks: a disabled "later" card. Each
  signed-in card shows its account (Privy email-less: its address; Passkey: its credential id shortened; MetaMask: the
  address) and Sign out. "Continue to keys" once any provider beyond Local is signed in.
- **`<keys-list>`:** the mockup's Keys page: header with Keys / Sign / Verify tabs (Sign and Verify disabled "next"),
  the table with Name (the label, else the key id; the sub-line the provider's detail), Provider (coloured dot, the
  mockup's colours; Passkey a new one), Curve (the scheme's curve name, as the mockup writes them), Public key
  (shortened hex, `—` when none), Identifier ("EVM address" or "Solana address" with the shortened value, else `—`).
  "Sign with" stays for the Sign round (disabled). **New key:** provider (only signed-in ones that generate: Local,
  Passkey), scheme (that provider's), optional name → Create → the row appears.
- **App shell** (`main.ts`): the two pages by hash route (`#/sign-in`, `#/keys`), the mockup's header and page frame.

## Proof
- **Quick suite** (happy-dom, as keys-app's view tests): `sessions.ts` over fake stores (sign in/out, the union, tags,
  Local always present, a failed sign-in leaves no session); `<keys-list>` renders a fixed key list per the table rules
  above (dashes, shortened values, curve names, identifiers); New key offers only generating sessions and adds the row.
- **Real run** (`e2e/web.e2e.ts`, Chrome): the page on 5395 with the CDP virtual authenticator: sign in with a passkey,
  continue to keys, create an ed25519 key with a name, the row shows it; with `.env` present also sign in with Privy's
  test account and its three keys appear (skipped without `.env`); reload: Privy restored, Passkey signed out.
- A screenshot of each page in the report, compared by eye to the mockup.

## Rules carried over
No secret in any state, DOM, log or storage in the clear; files ≤ 150 lines; exported types ≤ 10 members; new public
names only as listed here (the package, `<keys-sign-in>`, `<keys-list>`).

## Builder calls (*my calls*; correct any)
- Passkey's provider colour: the mockup has none; a teal from its palette.
- Privy's "account" is shown by its Ethereum address (we don't keep the email).
- Local's keys are seeded as `LocalKeyStore` does (`ed25519`, `secp256k1/eip191`) so the table isn't empty.

## Left open
Nothing.
