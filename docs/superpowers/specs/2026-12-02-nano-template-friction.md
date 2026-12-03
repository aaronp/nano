# The template on Nano: friction list

Date: 2026-12-03. From building `docs/superpowers/plans/2026-12-02-nano-template.md` and running it in the host (unit
tests, `make template-check`, the template's e2e, and a browser run picking the graph view). Input for deciding B
(`Nano.module(root)` → `{ provider, deployment }`, the build writing `nano.json`) and what else would make the path
intuitive. Each entry: what a person has to know or write → what would remove it → does B remove it.

## The service (logic)

1. **No `.config` on a chain.** The calculator's `precision` was dropped; AGENTS.md now says "use
   `iface.impl(coord).config(...)`" — a second way to write a pod. → `.config(schema)` on the chain, handlers getting
   `config` beside `state`. B: no. (The chain's type is at the 10-member limit: it needs a member traded, e.g. `uses`
   moved off the public type.)
2. **Publishing your own event takes two pieces.** `.emit('calculated', Calculated, async function* () {})` (an empty
   source) plus `ctx.publish(calculator.interface.ops.calculated, …)` inside a handler, naming the chain from inside its
   own initializer (it compiles; it reads oddly). → `.event(name, schema)` for a published-only event, and
   `ctx.publish('calculated', data)` typed by the chain's own ops. B: no.
3. **The provider is assembled by hand**: `Provider.define('acme.template', [calculator.implementation,
   history.implementation])`. The namespace is restated, every chain must share it, and forgetting one only fails at
   load. → B: yes (`Nano.module(calculator)` reaches `history` through `.use`/listing, one provider per namespace).
4. **`nano.json` repeats what the chains know**: pod names, implementation coords, port strings
   (`acme.template.Calculator/calculated`). The template now has a test pinning them together; a person without it
   finds out in the host. → B: yes (the build writes `nano.json` from `Nano.module(...).deployment`). Pipes are not in
   any chain (`.use` makes call edges only), so B also needs a way to state a pipe, or keeps it hand-written.

## The component (UI)

5. **A component has no side-effect-free op to call.** The graph calls `calculate` 21 times per redraw; each publishes
   `calculated`, and the pipe saves all 21 to the history (seen in the host run). Nothing in the contract says
   `calculate` has effects downstream. → a pure op (`evaluate`) beside the publishing one, or the component batching
   one call (`plot(op, b, xs)`); a contract-level note of which ops publish. B: no. **Fixed in the template** (final
   review): `evaluate`, `calculate` without the publish; the graph calls it. Still true in general: a contract doesn't
   say which ops publish.
6. **`runtime.get(iface)` throws when no pod provides it**, while a got client's calls fail per call. `hosted` first
   assumed the latter, so a runtime without History (a sandboxed frame; a calculator picked into `main`) threw in the
   `target` setter and the view never appeared (caught by `e2e/cross-origin.e2e.ts`, fixed with a test). → document it
   on `RuntimeView.get`, or a `get` that answers a client whose calls fail. B: no.
7. **The host adapter is per template.** `hosted` knows `calculator` and `history` by name; every author writes their
   own. → a generic `hosted(Component, { calc: [iface, 'pod'], history: iface })` in nano-ui (a new export: the user's
   call). B: no.
8. **Your own page gets only the root's client.** `calculator.deploy()` gives `calc`; giving the view `history` means
   `app.app.runtime('main').get(history.interface)`, knowing the runtime name `main`. → `.deploy()` handing every
   used builder's client (`app.clients.history`), or a typed `app.get(history)`. B: no.

## Views in a host

9. **Sandboxed pods show only their first view.** The picker lists `nano-graph-calculator` for a sandboxed calculator,
   but the panel stays `nano-sandboxed` (the frame renders the implementation's first tag; the choice isn't sent).
   → pass the chosen tag in the frame's `render`. B: no.
10. **`views` is keyed by implementation.** Another team's `Calculator` gets neither component, though both only need
    the contract. → `views` keyed by interface as well (deferred, spec). B: no.

## Shipping

11. **The exported template installs nano-core `^0.5.0` from npm, which has no `Nano`.** It needs a release before
    `template-export` on `master`. (Release is the user's call.) B: no.
12. **Docs regions over a chain end mid-expression** (`#calculator-interface` stops at the `.action(` line). Small,
    but every chain-based snippet that wants "the contract without the body" hits it. → B's `Nano.module` doesn't help;
    a separate `const Calculator = calculator.interface` line or a contract-only chain would.

## What B would and wouldn't fix

B removes 3 and 4 (the hand-made provider and `nano.json`), the two places where a person restates what the chains
already know and finds mistakes only in the host. The rest are smaller additions to the chain (1, 2), to `.deploy()`
(8), or outside `Nano` (5, 6, 7, 9, 10). Most intuitive next steps, in order: B (3, 4); `.config` and a published-only
event (1, 2); the template's pure op (5).
