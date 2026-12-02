# The template on `Nano`: a micro-service and its micro-frontend

Status: proposed. Date: 2026-12-02. Builds on `2026-12-02-nano-dsl-spike-design.md`.

## Intent

People write their own micro-services and micro-frontends: a `calculator` whose logic is a `Nano` chain and whose UI
is a web component, published from their own repository. A nano host installs it from a URL and the installer wires
its sources and sinks. The path already exists (`templates/nano-template`, Learn 16–18: build → `dist/index.js` +
`nano.json` → Pages → File › Open… → Connections); what is missing is `Nano` on it. Make that path intuitive.

## Goals, non-goals

- Goal: the template's logic written with `Nano`, the same pods, coordinates, `nano.json`, pipe and view behaviour,
  so the host import is unchanged; run end to end in the real host (build, serve, Open…, wire).
- Goal: a **friction list** (`docs/superpowers/specs/2026-12-02-nano-template-friction.md`): each place the path is
  unintuitive, what a person has to know or write, and what would remove it. It is the input for deciding B
  (`Nano.module(root)` → `{ provider, deployment }`, the build writing `nano.json`).
- Non-goal: any new public API now (no `.config`, no `Nano.module`, no `.view`). Gaps go on the list.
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
- Docs that quote the template's regions (Learn 16, the listening-view recipe, others found by `check-regions`) are
  updated to the new regions; At a glance gains a short "Package it" section pointing at the template.
- Verified by the template's tests, `make template-check`, and a manual run in the host (`make ui` +
  `/examples/template/nano.json`, Trusted and Sandboxed).

## Constraints

- The exported template (`aaronp/nano-template`) installs `@pritzlaff/nano-core ^0.5.0` from npm: it needs a
  nano-core release that has `Nano` before the export on `master` (on the list; release is the user's call).
- Files under 150 lines; no new export.

## Left to the builder

Region names; wording of the docs; the order of the friction list.
