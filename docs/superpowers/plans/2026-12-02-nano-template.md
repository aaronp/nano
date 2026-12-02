# The template on Nano: components over a contract — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The template's calculator written with `Nano`, offering two web components over the one contract (a basic form and a graphing calculator), each usable on its own page, in a host, and in a test, plus a friction list for deciding `Nano.module`.

**Architecture:** An implementation's `views` entry may be a list of tags (first is default), so the host's per-pod View picker offers both. Components take typed clients as properties (`calc`, `history`) and know only the contract; one template-local adapter maps a host's `target` onto those properties. `nano.json`, coordinates and the pipe are unchanged.

**Tech Stack:** TypeScript, Bun tests (happy-dom for views), Lit, TypeBox, `@pritzlaff/nano-core` (`Nano`), `@pritzlaff/nano-elements` (`base`, `kit`, `t`), VitePress docs.

**Spec:** `docs/superpowers/specs/2026-12-02-nano-template-design.md`

## Global Constraints

- No source file over 150 lines; no exported object type over 10 members (`packages/nano/test/structure.test.ts`); the baseline may not grow.
- No new exported name in any package. The views list widens `ViewMap`'s type only.
- A single-tag `views` entry stays valid: every existing module still works.
- `templates/nano-template/nano.json` is unchanged; implementation coords stay `acme.template/calculator`, `acme.template/history`; interfaces `acme.template.Calculator`, `acme.template.History`.
- The `precision` config is dropped from the template (spec: the user's-call note); it is the first friction-list entry.
- Tests: `cd packages/ui && bun test --isolate`; `cd packages/ui-workspace && bun test --isolate`; `cd packages/host-react && bun test --isolate`; `cd templates/nano-template && bun test`; `cd examples && bun test --isolate`; `bunx tsc --noEmit` at the root; `cd docs-site && bun scripts/check-regions.ts && bunx vitepress build`; `make template-check`.

## Review Focus

1. An existing module whose `views` entry is a single string still loads, probes, and shows that view (Task 1 test).
2. A list whose first tag is not defined on the page: the pod gets the first *defined* tag in the list, else `nano-pod-view` (Task 1 test).
3. `<nano-calculator>` given only `calc` (no `history`, as on a page with no history pod): renders, history list empty, no throw (Task 3 test).
4. `<nano-graph-calculator>` with `/` and `b = 0`: every point fails; it shows the reason in an alert and draws no line, no `NaN` in the SVG (Task 3 test).
5. A component removed from the page, or given a new `calc`, stops iterating the old `calculated()` (the iterator's `return` is called) (Task 3 test).

---

### Task 1: An implementation may offer several views

**Files:**
- Modify: `packages/ui/src/views/view.ts` (`ViewMap`, `viewFor`)
- Modify: `packages/ui-workspace/src/dock/page-pods.ts:31-32` (`viewTags`)
- Modify: `packages/ui-workspace/src/described.ts:44-47` (the `ok` filter)
- Modify: `packages/ui-workspace/src/sandbox/protocol.ts:50,54,108` (`Described.views`, `describeProvider`, the `described` check)
- Modify: `packages/host-react/src/catalog.ts:10` (`tag`: the first)
- Modify: `design.md` (Views and layout: "A pod has at most one view…")
- Test: `packages/ui/test/views.test.ts`, `packages/ui-workspace/test/sandbox-protocol.test.ts`, `packages/ui-workspace/test/views-controls.test.ts` (or the test that covers `viewTags`; find it with `grep -rln viewTags packages/ui-workspace/test`), `packages/host-react/test/host.test.ts`

**Interfaces:**
- Produces: `type ViewMap = Record<string, string | readonly string[]>` (implementation coord → a tag, or tags with the first the default). `viewFor(pod, deployment, defaults, overrides?)` unchanged in signature: the override if defined, else the first *defined* tag of the implementation's entry, else `'nano-pod-view'`. No new export: readers flatten with `[entry ?? []].flat()`.

- [ ] **Step 1: Write the failing tests**

```ts
// packages/ui/test/views.test.ts
test('a views list: the first defined tag is the default', () => {
  customElements.define('x-second', class extends HTMLElement {})
  const d = { pods: { p: { implementation: 'acme/x', eager: false } }, runtimes: {} }
  expect(viewFor('p', d, { 'acme/x': ['x-undefined', 'x-second'] })).toBe('x-second')
  expect(viewFor('p', d, { 'acme/x': [] })).toBe('nano-pod-view')
  expect(viewFor('p', d, { 'acme/x': 'x-second' })).toBe('x-second')   // a single tag still works
})
// sandbox-protocol.test.ts: describeProvider(p, { 'acme/x': ['x-a', 'x-b'] }) round-trips through the check; a list
//   holding a non-string is refused with the existing message.
// described: a list keeps only valid tags of its own implementations: { 'acme/x': ['x-a', 'Bad'] } → { 'acme/x': ['x-a'] }.
// viewTags: for an implementation with ['x-a', 'x-b'] the options are ['x-a', 'x-b', 'nano-pod-view'] (plus
//   'nano-sandboxed' first for a sandboxed pod, as now).
// host-react catalog: views { 'acme/x': ['x-a', 'x-b'] } → entry.tag === 'x-a'.
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd packages/ui && bun test --isolate test/views.test.ts` (and the other three files in their packages). Expected: FAIL (a list is not a tag).

- [ ] **Step 3: Implement**

`viewFor` takes the first defined tag of `[defaults[impl] ?? []].flat()`. `viewTags` spreads the flattened list. `described`'s filter maps each entry to its valid tags (a string stays a string if valid; a list keeps its valid tags; an entry left empty is dropped). The protocol's `Described.views` becomes `Record<string, string | string[]>` and its check accepts a string or an array of strings. `catalog` takes `[views[i] ?? []].flat()[0]`. `design.md`: "An implementation offers one or more views (`views`: a tag, or tags with the first the default); a pod shows one at a time: the host's override (`host.views`), else its implementation's first, else `nano-pod-view`." Sandboxed pods still render their implementation's first view in their frame (unchanged; goes on the friction list).

- [ ] **Step 4: Run the four packages' tests and `bunx tsc --noEmit`; all pass**

- [ ] **Step 5: Commit** `feat(ui): an implementation may offer several views (first is default)`

---

### Task 2: The template's logic on Nano

**Files:**
- Create: `templates/nano-template/src/schemas.ts` (`Sum`, `Calculated`, moved from `interfaces.ts` with their `#region schemas`)
- Modify: `templates/nano-template/src/calculator.ts`, `src/history.ts` (Nano chains)
- Modify: `templates/nano-template/src/index.ts` (provider)
- Delete: `templates/nano-template/src/interfaces.ts`
- Modify: `templates/nano-template/test/pods.test.ts`, `test/app.ts` (no `config` parameter)

**Interfaces:**
- Consumes: `Nano` from `@pritzlaff/nano-core`.
- Produces: `calculator` = `Nano.interface('acme.template.Calculator').emit('calculated', Calculated, async function* () {}).action('calculate', Sum, Calculated, …)` (publishes `calculated` via `ctx.publish(calculator.interface.ops.calculated, entry)`; `/` by `0` throws an Error carrying `{ fail: { type: 'invalid-input', reason: 'division by zero' } }`, as now). `history` = `Nano.interface('acme.template.History').state(…)` with `save(Calculated) → null` and `load(null) → Calculated[]`, localStorage key `acme.template:history`, memory where there is none (as now). `index.ts` default export `Provider.define('acme.template', [calculator.implementation, history.implementation])`. Keep regions `#region calculator` and `#region history`; add `#region calculator-interface` around the calculator chain's `.emit`/`.action` declaration lines.

- [ ] **Step 1: Write the failing test** (in `pods.test.ts`, replacing the precision tests)

```ts
test('nano.json is what the chains make', async () => {
  const f = await Bun.file(new URL('../nano.json', import.meta.url)).json()
  expect(f.pods.calculator.implementation).toBe(String(calculator.implementation.coord))
  expect(f.pods.history.implementation).toBe(String(history.implementation.coord))
  const pipe = f.runtimes.main.subscriptions[0]
  expect(pipe.source).toBe(port(calculator.interface, calculator.interface.ops.calculated))
  expect(pipe.target).toBe(port(history.interface, history.interface.ops.save))
})
```
Other tests switch `Calculator`/`History` to `calculator.interface`/`history.interface`; "each op" keeps the four results (7, 3, 10, 2.5) without precision; the config tests go.

- [ ] **Step 2: Run** `cd templates/nano-template && bun test test/pods.test.ts`. Expected: FAIL (no `calculator.interface` yet).
- [ ] **Step 3: Implement** the chains, `schemas.ts` and `index.ts` (views untouched until Task 3).
- [ ] **Step 4: Run** `bun test` in the template; pods tests pass (view tests may fail until Task 3 only if they import `interfaces.ts`; update their imports to `calculator.interface` now).
- [ ] **Step 5: Commit** `feat(template): the calculator and history as Nano chains`

---

### Task 3: Two components over the contract, and the host adapter

**Files:**
- Create: `templates/nano-template/src/basic-calculator.ts` (`BasicCalculator`, `<nano-calculator>`'s face)
- Create: `templates/nano-template/src/graph-calculator.ts` (`GraphCalculator`)
- Create: `templates/nano-template/src/hosted.ts` (`hosted`)
- Delete: `templates/nano-template/src/view.ts`, `src/calculator-view.ts`
- Modify: `templates/nano-template/src/index.ts` (`views`, `customElements.define`)
- Test: `templates/nano-template/test/views.test.ts`

**Interfaces:**
- Consumes: `calculator`, `history` (Task 2); `base`, `kit`, `t` from `@pritzlaff/nano-elements`; `ViewTarget` from `@pritzlaff/nano-ui`; `Interface` (type) from nano-core.
- Produces:
  - `type CalcClient = Interface.Type<typeof calculator.interface>`, `type HistoryClient = Interface.Type<typeof history.interface>` (exported from `basic-calculator.ts`).
  - `class BasicCalculator extends LitElement`: properties `calc?: CalcClient`, `history?: HistoryClient`; same aria labels as today (`a`, `operator`, `b`, `equals`, `result`, `history`, `role="alert"`); on `calc` set, iterates `calc.calculated()` and reloads `history?.load()` on each (none → empty list); ends the iteration (`return()`) on disconnect or a new `calc`. Region `#region calculator-view` (its `render`) and `#region calculator-listen` (the iteration).
  - `class GraphCalculator extends LitElement`: properties `calc?`; inputs `operator` (select) and `b` (number, default `1`), aria labels as named; plots `y = x op b` for `x = -10…10` step 1 (21 calls to `calc.calculate({ a: x, op, b })`) when `calc`, `op` or `b` changes; an SVG (`aria-label="graph"`) with axes in `t('border')` and one `<polyline>` in `t('accent')` over the successful points; failed points are skipped; if every point fails, an alert with the first failure's message and no polyline.
  - `hosted<T extends CustomElementConstructor>(Base: T): T`: a subclass with a `target` property (`attribute: false`); setting it sets `calc = target.app.runtime(target.runtime).get(calculator.interface, { pod: target.pod })` and `history` = `get(history.interface)` in that runtime, or `undefined` when there is none (catch). It is the only place that knows a host's shape.
  - `index.ts`: `export const views = { 'acme.template/calculator': ['nano-calculator', 'nano-graph-calculator'] }`; defines `nano-calculator` as `hosted(BasicCalculator)` and `nano-graph-calculator` as `hosted(GraphCalculator)` (each only if not yet defined). Keep `#region views`.

- [ ] **Step 1: Write the failing tests** (`views.test.ts`; keep the two existing `target` tests, now through `hosted`)

```ts
test('<nano-calculator> over a plain object: no app, no history', async () => {
  const calls: unknown[] = []
  const calc = { async calculate(x: any) { calls.push(x); return { ...x, result: 5 } }, calculated: async function* () {} }
  const el = await mountWith('nano-calculator', { calc })
  type(el, 'a', '2'); type(el, 'operator', '+'); type(el, 'b', '3'); click(el, 'equals'); await settle(el)
  expect(el.shadowRoot!.querySelector('output')!.textContent).toBe('5')
  expect(el.shadowRoot!.querySelectorAll('li').length).toBe(0)
  expect(calls).toEqual([{ a: 2, op: '+', b: 3 }])
})
test('<nano-calculator> on its own page: calc from calculator.deploy()', async () => {
  const app = await calculator.deploy()
  const el = await mountWith('nano-calculator', { calc: app })
  // 6 * 7 → '42'
  await app.app.close()
})
test('<nano-graph-calculator>: 21 points of y = x * 2', async () => {
  // plain calc recording inputs; op '*', b '2' → 21 calls, a = -10…10; polyline has 21 points, first '…,' for (-10, -20)
})
test('<nano-graph-calculator>: / 0 fails everywhere → alert, no polyline, no NaN', async () => {})
test('a removed component stops listening', async () => {
  // calc.calculated returns an iterator whose return() sets a flag; remove el → flag true
})
test('the module offers both views for the calculator', async () => {
  const { views } = await import('../src/index.ts')
  expect(views['acme.template/calculator']).toEqual(['nano-calculator', 'nano-graph-calculator'])
})
```
`mountWith(tag, props)` assigns `props` to a new element, appends it, awaits `updateComplete`.

- [ ] **Step 2: Run** `cd templates/nano-template && bun test test/views.test.ts`. Expected: FAIL (no `nano-graph-calculator`, no `calc` property).
- [ ] **Step 3: Implement** the three files and `index.ts`; delete `view.ts` and `calculator-view.ts`.
- [ ] **Step 4: Run** the template's `bun test`, `bunx tsc --noEmit` at the root, and `cd examples && bun test --isolate` (the examples build copies the template); all pass.
- [ ] **Step 5: Commit** `feat(template): a basic and a graphing calculator over one contract`

---

### Task 4: Docs

**Files:**
- Modify: `docs-site/learn/16-view.md` (a component over a contract: `BasicCalculator`'s `calc`/`history`, `hosted`, the views list; regions `#calculator-view`, `#views`, and a new `hosted.ts#hosted`; drop `view.ts#view`)
- Modify: `docs-site/recipes/listening-view.md` (regions now in `basic-calculator.ts#calculator-listen`, `calculator.ts#calculator-interface`)
- Create: `docs-site/recipes/component-over-contract.md` ("A component over a contract": the three ways in, own page / host / test, each a region from the template's tests or `hosted.ts`; the graph as the second view, picked in the app bar's View)
- Modify: `docs-site/.vitepress/config.ts` (`recipes` gains `'component-over-contract'`)
- Modify: `docs-site/at-a-glance.md` (a short "Package it" section: the template, `Provider.define` from `.implementation`s, a component over `calculator.interface`, link to the recipe)
- Modify: `templates/nano-template/README.md`, `AGENTS.md` (Nano chains instead of `interfaces.ts`; components with `calc` and `hosted`; the views list; no precision)

- [ ] **Step 1: Run** `cd docs-site && bun scripts/check-regions.ts`. Expected: FAIL on the regions Tasks 2–3 removed.
- [ ] **Step 2: Update the pages and template docs**; every `<<<` names an existing region.
- [ ] **Step 3: Run** `bun scripts/check-regions.ts && bun test scripts && bunx vitepress build`; all pass.
- [ ] **Step 4: Commit** `docs: a component over a contract; the template on Nano`

---

### Task 5: Run it in the host; the friction list

**Files:**
- Create: `docs/superpowers/specs/2026-12-02-nano-template-friction.md`

- [ ] **Step 1: Run** `make template-check`. Expected: passes.
- [ ] **Step 2: Manual run.** `make ui`, File › Open… `/examples/template/nano.json`, Trusted: open the calculator's panel, compute `2 + 3`, see the history; in the app bar's View, choose `nano-graph-calculator`, see the line; Connections shows the `calculated → save` pipe. Repeat Sandboxed: note what the graph choice does (expected: the frame shows the first view only). Record what happened, step by step, in the friction file.
- [ ] **Step 3: Write the friction list.** Each entry: what a person had to know or write, where it bit, what would remove it, and whether `Nano.module(root)` (B) removes it. Start with these, then everything found in Tasks 2–5:
  1. No `.config` on a chain: `precision` was dropped.
  2. The provider is assembled by hand from `.implementation`s, one namespace per module.
  3. `nano.json` repeats pod names, implementation coords and port strings the chains already know.
  4. On your own page only the root's client comes back from `.deploy()`; reaching `history` means `app.app.runtime('main').get(history.interface)`.
  5. Publishing your own event: `ctx.publish(calculator.interface.ops.calculated, …)` plus an empty `async function* () {}` source.
  6. Sandboxed pods show only their implementation's first view.
  7. `views` is keyed by implementation, not interface: another team's `Calculator` gets neither component.
  8. The exported template installs nano-core `^0.5.0` from npm, which has no `Nano` until a release.
- [ ] **Step 4: Commit** `docs: the template on Nano — friction list`
