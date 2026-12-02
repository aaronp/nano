# The template on `Nano`: a micro-service and its micro-frontends

Status: approved (user, 2026-12-02; components take a typed client; an implementation may offer several views). Date: 2026-12-02. Builds on `2026-12-02-nano-dsl-spike-design.md`.

## Intent

People write their own micro-services and micro-frontends: a `calculator` whose logic is a `Nano` chain and whose UI
is a web component, published from their own repository. A nano host installs it from a URL and the installer wires
its sources and sinks. The path already exists (`templates/nano-template`, Learn 16–18: build → `dist/index.js` +
`nano.json` → Pages → File › Open… → Connections); what is missing is `Nano` on it. Make that path intuitive.

The end in view is the authoring experience: types and logic declared with `Nano`, then any number of web components
over that contract, built with `@pritzlaff/nano-elements` (`base`, `kit`, the `--nano-*` tokens, so a host's theme
reaches them), from a plain `lhs op rhs = result` form to a graphing calculator. The template is the vehicle.

## How a component reaches its calculator (user: A)

A component takes the **typed client as a property** and knows only the contract:

```ts
class BasicCalculator extends LitElement {
  static styles = [base, kit]
  declare calc?: Interface.Type<typeof calculator.interface>
}
```

Three ways in, one component: **own page** `el.calc = await calculator.deploy()`; **host** a small template-local base
turns the host's `target` (`{ app, runtime, pod }`) into the same client,
`app.runtime(runtime).get(calculator.interface, { pod })`; **test** a plain object. No new export. (Rejected B: keep
`target` as the component's input: every component tied to the host's shape, own pages faking one.)

## Goals, non-goals

- Goal: the template's logic written with `Nano`, the same pods, coordinates, `nano.json`, pipe and view behaviour,
  so the host import is unchanged; run end to end in the real host (build, serve, Open…, wire).
- Goal: two components over the one `Calculator` contract: `<nano-calculator>` (three fields and a result, the
  template's view today, rewritten to the client property) and `<nano-graph-calculator>` (plots `y = x op b` over a
  range by calling `calculate` per point, drawn in SVG with the tokens). Each shown working on its own page, in the
  host, and in a test with a plain object. The module offers both for the calculator:
  `views = { [calculator.implementation.coord]: ['nano-calculator', 'nano-graph-calculator'] }`.
- Goal (user, 2026-12-02): **an implementation may offer several views.** A `ViewMap` entry is a tag or a list of
  tags, the first its default; a single tag stays valid, so every existing module still works. Changes: `ViewMap`'s
  type (nano-ui), `viewFor` and the host's `defaults()` take the first, the workspace's per-pod View picker
  (`viewTags`, `dock/page-pods.ts`) lists them all, the import probe's filter (`described.ts`) keeps lists; the React
  host's slot reads the same. A pod still shows one view at a time (`host.views[pod]` saves the choice), and two
  displays at once are still two pods. `design.md`'s Views section says so.
- Deferred (on the friction list): `views` keyed by *interface*, so a component over a contract is offered for every
  implementation of it, another team's included.
- Goal: a **friction list** (`docs/superpowers/specs/2026-12-02-nano-template-friction.md`): each place the path is
  unintuitive, what a person has to know or write, and what would remove it. It is the input for deciding B
  (`Nano.module(root)` → `{ provider, deployment }`, the build writing `nano.json`).
- Non-goal: any new public API now beyond the views list (no `.config`, no `Nano.module`, no `.view`). Gaps go on the list.
- Anti-goal: a template that teaches two ways at once, or a `nano.json` that no longer matches what the chain makes.

## Approaches

- **A (picked): the template on `Nano`, no new API**; the module exports
  `Provider.define('acme.template', [calculator.implementation, history.implementation])`, the view uses
  `calculator.interface`, `nano.json` stays hand-written.
- B: A plus `Nano.module(root)` → `{ provider, deployment }`, the build writing `nano.json`. Deferred: decided from the
  friction list. (On `Nano` itself, not the chain: the chain's type is at the 10-member limit.)
- C: a `.view(tag)` step. Rejected: mixes UI into the logic builder; nano-core can't import lit.

## The how, as decided

- `interfaces.ts` goes; `calculator.ts` and `history.ts` are `Nano` chains; `interfaces`' schemas (`Sum`,
  `Calculated`) stay as shared schemas. `history` keeps localStorage (in `.state`).
- The calculator's `precision` config has no `Nano` equivalent: **my call**, drop it from the template (and its test)
  and put it first on the friction list, rather than keep a non-`Nano` calculator beside a `Nano` one.
- Publishing its own event from a handler: `ctx.publish(<its interface>.ops.calculated, …)`; how that reads goes on
  the list.
- The template's `View` base becomes the host adapter: it reads `target` and sets the component's client.
- Docs that quote the template's regions (Learn 16, the listening-view recipe, others found by `check-regions`) are
  updated to the new regions; At a glance gains a short "Package it" section pointing at the template.
- A recipe, "A component over a contract", shows the three ways in; At a glance links to it.
- Verified by the template's tests, `make template-check`, and a manual run in the host (`make ui` +
  `/examples/template/nano.json`, Trusted and Sandboxed).

## Constraints

- The exported template (`aaronp/nano-template`) installs `@pritzlaff/nano-core ^0.5.0` from npm: it needs a
  nano-core release that has `Nano` before the export on `master` (on the list; release is the user's call).
- Files under 150 lines; no new export (the views list widens an existing type).

## Left to the builder

Region names; wording of the docs; the order of the friction list.
