# Docs: Nano first — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learn teaches `Nano` first (9 pages); the model's values move to an Underneath section (10 pages), each starting from chains.

**Architecture:** One numbering for tutorial files, `examples/tutorial/NN-<slug>.ts` + `NN-<slug>.test.ts` (the playground globs `[0-9][0-9]-*.ts`; each file self-contained, exporting `main(log)`); docs pages at `docs-site/learn/NN-<slug>.md` (01–09) and `docs-site/underneath/NN-<slug>.md` (10–19), `playground: NN-<slug>` in the frontmatter of each page that has a tutorial file. Sidebar groups in `docs-site/.vitepress/config.ts`: At a glance, Learn, Underneath, Recipes.

**Tech Stack:** VitePress, bun test, TypeBox, `@pritzlaff/nano-core`.

**Spec:** `docs/superpowers/specs/2026-12-03-docs-nano-first-design.md` (its **Amendment** table is the page map)

## Global Constraints

- No change to `packages/*/src` (docs and examples only). If a page reads badly for want of an API, list it in the ledger; don't add it.
- Each tutorial file imports only `@pritzlaff/nano-core`, `typebox`, `typebox/value` (the playground frame maps only these) and is self-contained; ≤ 150 lines (structure test covers `examples`).
- Each page's "What it prints" block equals its test's expected lines, verbatim.
- Pages stay short (today's are 22–44 lines), in the existing voice: a sentence, a region, bullets of what's new, "What it prints", "Next, …" link. Underneath pages start from `Nano` chains wherever the chain can express it; the builder only where it can't (Underneath 10, a second History in 12).
- The calculator is `a op b` (`Sum` → `Calculated`, division by zero `invalid-input`), as today.
- Old tutorial files and pages replaced by new ones are deleted (`git rm` / `git mv`), not kept beside.
- Checks: `cd examples && bun test --isolate tutorial glance`; `cd docs-site && bun test scripts && bun scripts/check-regions.ts`; `bunx tsc --noEmit` at the root; at the end `cd docs-site && bun run build` (after `cd packages/ui-workspace && bun scripts/build.ts`, for the shared modules and Open in nano checks).

## Review Focus

- A page linking to an old URL (`/learn/09-pipe`, `/learn/16-view`, …): every internal link resolves (`grep -rn "](/learn/\|](/underneath/" docs-site --include='*.md'` against the files that exist).
- A playground that throws in the browser frame (an import outside the three mapped ones, a Node API).
- "What it prints" drifting from the test after an edit.
- Recipes and At a glance still naming `Nano.interface`, `.use(x)` or a deleted region.
- The sidebar listing a page that doesn't exist, or missing one that does.

---

### Task 1: Learn 01–06 and the sidebar

**Files:**
- Keep: `examples/tutorial/01-plain.ts`, `docs-site/learn/01-plain.md` (its "Next" link → `/learn/02-chain`)
- Create (each `.ts` + `.test.ts` + `docs-site/learn/NN-*.md`): `02-chain`, `03-failures`, `04-events`, `05-dependencies`, `06-connections`
- Modify: `docs-site/.vitepress/config.ts` (`learn` list: `01-plain` Plain TypeScript, `02-chain` A chain, `03-failures` Failures, `04-events` Events, `05-dependencies` Dependencies, state and config, `06-connections` Connections, `07-view` A view, `08-host` In the host, `09-packaging` Packaging; an `underneath` list, filled in Tasks 3–4, rendered as a group `Underneath` with links `/underneath/<page>`)

**What each teaches** (regions named here; the test pins the printed lines):
- `02-chain`: `#chain` `Nano.create('acme.calc.Calculator').action('calculate', Sum, Calculated, …)` and `.deploy()`; `#call` the typed client; `#checked` an input that doesn't fit throws `invalid-input` before the handler. Bullets: the schema is the check and the type; `.interface` / `.implementation` are values (one line, linking `/underneath/10-contract`).
- `03-failures`: `#failures` a throw is `threw`; an `Error` carrying `fail` is that failure (`invalid-input`, division by zero); the client throws `err.fail`. Links `/underneath/11-deploy` for result values (`app.call`).
- `04-events`: `#emit` `.emit('calculated', Calculated)` (no source) and `publish('calculated', c)` in `calculate`; `#listen` the client's `calculated()`; `#source` an `.emit` with an `async function*` source (a clock).
- `05-dependencies`: `#history` a History chain with `.state`; `#use` the calculator `.use({ history })` saving each result; `#config` `.config(Precision, { precision: 2 })` rounding. Bullets: a restart starts from `init()`; `deps.history` is typed by History.
- `06-connections`: `#app` `Nano.app('acme.calc').use({ calculator, history }).subscribe(calculator.events.calculated.andThen(history.actions.save))` (the calculator no longer `.use`s history); `#mapper` `calculator.actions.calculate.andThen(c => `${c.a} ${c.op} ${c.b} = ${c.result}`).andThen(log.actions.write)`; `#deploy` `const { calculator, history, app } = await theApp.deploy()`. One paragraph: compiled mapper vs nano-ui's dynamic `map`; `.provider` and `.deployment` are what [packaging](/learn/09-packaging) ships.

- [ ] **Step 1:** Write the five tests (RED: modules missing), each `expect(lines).toEqual([...])` with the output the example prints.
- [ ] **Step 2:** Run `cd examples && bun test --isolate tutorial` — Expected: FAIL for 02–06.
- [ ] **Step 3:** Write the five examples and pages; update `config.ts`.
- [ ] **Step 4:** Run the checks (Global Constraints) — Expected: PASS (check-regions may fail only on pages Tasks 2–4 still move; fix them there).
- [ ] **Step 5:** Commit `docs: Learn 01–06, Nano first`.

### Task 2: Learn 07–09 (view, host, packaging)

**Files:** `git mv docs-site/learn/16-view.md 07-view.md`, `17-host.md 08-host.md`, `18-packaging.md 09-packaging.md`; fix their "Next" links and any `/learn/1x` links in them.

- [ ] **Step 1:** Move and relink; `08-host`'s text unchanged except links. `09-packaging` already embeds `src/app.ts#app`.
- [ ] **Step 2:** Run check-regions — Expected: PASS for these three.
- [ ] **Step 3:** Commit `docs: Learn 07–09 renumbered`.

### Task 3: Underneath 10–11 (the values under a chain)

**Files:**
- Create: `examples/tutorial/10-contract.{ts,test.ts}`, `11-deploy.{ts,test.ts}`, `docs-site/underneath/10-contract.md`, `11-deploy.md`
- Delete: `examples/tutorial/02-contract.*`, `03-builder.*`, `04-registry.*`, `05-runtime.*`, `06-results.*`, `07-events.*`, `docs-site/learn/02-contract.md` … `07-events.md`

**What each teaches:**
- `10-contract`: opens with "A chain makes these values; here they are by hand." `Coord.namespace`, `Schema.define` (the hash), `ns.interface('Calculator', { calculate: Op.action(Sum, Calculated), calculated: Op.event(Calculated) })`; `Calculator.impl(ns.implementationId('calculator')).make(ctx => …)`; the raw `provide`/`success`/`failure` form (details block); one line: `Nano.create(...).interface` is the same kind of value (print `calculator.interface.coord` from a chain beside the hand-made one).
- `11-deploy`: what `.deploy()` does, by hand, from the chain's `.implementation`: `Registry.create()` + `registry.add(Provider.define('acme.calc', [calculator.implementation]))`; the deployment as data (`Pod.lazy`, runtime `main`); `AppDeployment.assemble`, `Application.create`; `runtime('main').get(...)` vs `app.call('main', 'calculator')` (result values, `{ ok, fail }`).

- [ ] **Step 1:** Tests (RED). **Step 2:** run — FAIL. **Step 3:** examples, pages, delete the replaced files, sidebar `underneath` list gets `10-contract` The contract and the builder, `11-deploy` What .deploy() does. **Step 4:** checks — PASS. **Step 5:** Commit `docs: Underneath 10–11`.

### Task 4: Underneath 12–19

**Files:** for each, `git mv` the old tutorial file and test to the new name, then rewrite to start from chains; `git mv` the old page from `learn/` to `underneath/`:
- `08-history` → `12-swap`: History and the calculator as chains (`.use({ history })`); a second History by `history.interface.impl(ns.implementationId('logged'))` (the builder: a chain's implementation is always `<ns>/<name>`); a hand-written deployment placing both, the call edge's `to` changed; "the calculator did not change; the edge did". The first half of the old page (needs/deps) is gone (Learn 05 has it).
- `09-pipe` → `13-pipe`: chains; the pipe as data in a hand-written deployment (`{ kind: 'pipe', from, source: port(...), to, target }`), "this is what `.andThen(handle)` writes"; the refused pipe (`calculated` into `load`) kept.
- `10-context` → `14-context`: the calculator as a chain whose handler uses `ctx.self`, `ctx.one(History)`, `ctx.addOnCloseListener` (handlers get the context); keep the bullets; drop what Learn already showed (`deps`, `publish`).
- `11-pods` → `15-pods`: one chain with `.config(Precision, …)` placed twice by hand (`Pod.eager(calculator.implementation, { config })`, `Pod.lazy(…)`); the refused config kept.
- `12-isolation` → `16-isolation`, `13-policies` → `17-policies`, `14-application` → `18-application`, `15-gateway` → `19-gateway`: implementations from chains (`chain.implementation`) instead of the builder; text otherwise kept; links updated.

- [ ] **Step 1:** Update each moved test's expected lines to the rewritten example's output (RED until the example is rewritten). **Step 2:** run — FAIL where changed. **Step 3:** rewrite examples and pages; sidebar `underneath` list complete (`12-swap` Swapping by call edge, `13-pipe` A pipe, by hand, `14-context` NanoContext, `15-pods` Pods, `16-isolation` Isolation, `17-policies` Policies, `18-application` The Application, `19-gateway` An app gateway). **Step 4:** checks — PASS. **Step 5:** Commit `docs: Underneath 12–19, from chains`.

### Task 5: Links, recipes, index, build

**Files:** `docs-site/index.md`, `docs-site/at-a-glance.md`, `docs-site/recipes/*.md`, `design.md` (any `docs-site/learn/...` path it names), `docs-site/learn/01-plain.md`.

- [ ] **Step 1:** `grep -rn "](/learn/\|](/underneath/\|Nano.interface\|\.use([a-z]" docs-site --include='*.md' | grep -v node_modules`; fix every stale link or form (recipes: `deploying-pods`, `host-pods`, `pipeline` keep their content, links updated; `pipeline` points at Learn 06 for `.andThen`).
- [ ] **Step 2:** Run all checks, then `cd packages/ui-workspace && bun scripts/build.ts && cd ../../docs-site && bun run build` — Expected: build succeeds, no dead-link errors (VitePress fails the build on dead links).
- [ ] **Step 3:** Commit `docs: links, recipes and index on the new map`.
