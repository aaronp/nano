# Nano app: connections between chains — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Nano.create`, named `.use({ … })`, op handles (`chain.actions.x` / `chain.events.x`), flows by `.andThen(handle | fn)`, and `Nano.app(namespace)` giving `.provider`, `.deployment` and `.deploy()`; the template built on it.

**Architecture:** `packages/nano/src/nano.ts` keeps the chain; pod naming and deployment move to `nano-deploy.ts`; handles, flows, mappers and `Nano.app` go in `nano-app.ts` (each file ≤ 150 lines). A mapper is itself a generated chain (`Nano.create(...).action('map', prevOut, nextIn, fn)`), so it needs no new machinery. The template gets `src/app.ts` (no DOM), imported by `src/index.ts` and by `scripts/build.ts`, which writes `dist/nano.json` from `app.deployment`.

**Tech Stack:** TypeScript, TypeBox, bun test.

**Spec:** `docs/superpowers/specs/2026-12-03-nano-app-connections-design.md`

## Global Constraints

- New public API only as the spec says: `Nano.create`, `Nano.app`, `.use({ … })`, `.actions`, `.events`, `.andThen`, `.subscribe`, `.provider`, `.deployment`; `Nano.interface` is removed (no alias).
- `Nano` chain type ≤ 10 members: `interface, implementation, actions, events, state, config, use, action, emit, deploy` (`coord`, `role` leave). Every exported type named in `design.md`; `packages/nano/structure-baseline.json` untouched; every source file ≤ 150 lines.
- Pod naming (spec): one pod per chain object; name = app's `.use` key, else the first `.use` key it is reached by (depth-first, `.use` order); a bare `chain.deploy()` root = its interface name uncapitalised; two different chains under one name → throw `two chains named <name>`.
- Only `app.provider` requires one namespace (throw naming the stray coordinates); both `.deploy()`s work across namespaces.
- A flow ends in a handle (types); consecutive functions fold into one mapper. Mapper interface `<appNs>.<SrcIface><SrcOp>To<TgtIface><TgtOp>` (op names capitalised), pod name the same uncapitalised; a second mapper with the same name → throw.
- Branch `docs`. Tests: `cd packages/nano && bun test --isolate`; `cd examples && bun test --isolate`; `cd templates/nano-template && bun test`; `bunx tsc --noEmit` at the root and in `templates/nano-template`.

## Review Focus

- A flow whose handle belongs to a chain the app does not reach: `.deployment` / `.deploy()` throw naming it (not a pipe to a missing pod).
- A pipe from a handle to a handle whose schemas differ only by label: assembly's `fits` decides (hash), types allow it.
- A mapper function that throws: the mapper pod's call fails (`threw`), the source's caller still gets its own success.
- The same chain `.use`d under two keys by two chains: one pod, call edges from both, `ctx.deps.<each key>` works.
- `app.deploy()` clients: a key whose chain has events gets its event methods (`calculator.calculated()`), typed.

---

### Task 1: `Nano.create`, `.use({ … })`, handles, pod naming

**Files:**
- Modify: `packages/nano/src/nano.ts`; Create: `packages/nano/src/nano-deploy.ts` (reach, naming, deployment, `deploy`)
- Modify callers: `packages/nano/test/nano.test.ts`, `examples/glance/glance.ts`, `templates/nano-template/src/{calculator,history}.ts`, `templates/nano-template/{AGENTS,README}.md`, `docs-site/at-a-glance.md`, `design.md` (`Nano` row)

**Interfaces:**
- Produces: `Nano.create<C extends string>(coord: C): Nano<C, {}, {}, undefined>`; `use<R extends Record<string, AnyNano>>(deps: R): Nano<…, D & { [K in keyof R]: R[K]['interface'] }, …>`; `actions: { [K in ActionNames<U>]: OpHandle<U[K]> }`, `events: { [K in EventNames<U>]: OpHandle<U[K]> }` where `OpHandle<O> = { readonly chain: AnyNano; readonly op: string }` (Task 2 adds `andThen`). Internal (not on the public type): `uses: Record<string, Inner>`, `cfg`, `name` (interface name uncapitalised). `nano-deploy.ts`: `place(roots: Record<string, Inner>): { pods: Map<Inner, string>; all: Inner[] }` and `deploymentOf(placed, extra?)`.

- [ ] **Step 1: Tests (RED)** in `nano.test.ts`: rename every `Nano.interface` to `Nano.create` and `.use(x)` to `.use({ x })`; add:

```ts
test('.use keys name roles; one chain reached twice is one pod', async () => {
  const front = Nano.create('acme.calc.Front').use({ calc: calculator, log: history })   // history also reached via calculator as `history`
    .action('run', AddRequest, Type.Number(), async (req, { deps }) => { await deps.calc.add(req); return (await deps.log.load()).length })
  const app = await front.deploy()
  expect(await app.run({ x: 1, y: 2 })).toBe(1)
  expect(Object.keys(app.app.deployment().pods).sort()).toEqual(['calc', 'front', 'history'])   // depth-first: reached first through calc's `history`
})
test('two different chains under one name are refused', async () => {
  const other = Nano.create('acme.other.History').action('load', Type.Null(), Type.Array(Type.Number()), () => [])
  await expect(Nano.create('acme.calc.X').use({ history }).use({ history: other as never }).deploy()).rejects.toThrow(/two chains named history/)
})
test('handles name a chain and an op', () => {
  expect(calculator.actions.add.op).toBe('add'); expect(calculator.events.tick.op).toBe('tick')
  // @ts-expect-error: tick is an event
  calculator.actions.tick
})
```
(Second test: if `.use` with an existing key should merge, it is the later key that clashes — keep the assertion on the thrown message.)

- [ ] **Step 2: Run** `cd packages/nano && bun test --isolate test/nano.test.ts` — Expected: FAIL (`Nano.create` is not a function).

- [ ] **Step 3: Implement** per Interfaces; `deploy` in `nano-deploy.ts` places the root under its own name, call edges `{ kind: 'call', from: <pod of user>, to: <pod of used> }` per `.use` key, `needs` keyed by the `.use` key. Update every caller listed in Files (glance regions keep their names; `design.md`'s `Nano` row: `Nano.create`, `.use({ role: chain })`, `.actions`/`.events`, pod naming).

- [ ] **Step 4: Run** all four test commands and both `tsc` — Expected: PASS; `structure.test.ts` green.

- [ ] **Step 5: Commit** `feat(nano-core): Nano.create, named .use, op handles`

### Task 2: Flows and `Nano.app`

**Files:**
- Create: `packages/nano/src/nano-app.ts`; Modify: `packages/nano/src/nano.ts` (handles get `andThen`; `Nano.app` on the `Nano` object), `packages/nano/src/index.ts` only if a type must be exported, `design.md` (a `Nano.app` row: flows, mappers, compiled vs nano-ui's dynamic `map`)
- Test: `packages/nano/test/nano-app.test.ts`

**Interfaces:**
- Consumes: `OpHandle`, `place`, `deploymentOf` from Task 1.
- Produces: `OpHandle<O>.andThen` → `Flow<Out>`; `Flow<T> = { andThen<H extends OpHandle<ActionOp<I, any>>>(h: H): Flow<output of H> (requires T extends Static<I>); andThen<R>(fn: (x: T) => R | Promise<R>): Pending<R> }`; `Pending<R>` has only `andThen` (fn folds; a handle ends it as a `Flow`). `Nano.app(ns: string): NanoApp<{}>` with `use<R>(deps: R): NanoApp<Clients & R>`, `subscribe(...flows: Flow<any>[]): NanoApp<…>`, `readonly provider: Provider`, `readonly deployment: AppDeployment`, `deploy(): Promise<{ [K in keyof R]: Interface.Type<R[K]['interface']> } & { readonly app: Application }>`.

- [ ] **Step 1: Tests (RED)** in `nano-app.test.ts` (chains defined in the file, namespace `acme.flow`):

```ts
test('a handle to a handle is a pipe', /* calculator.events.calculated.andThen(history.actions.save): after calculate, history.load() has it; deployment().runtimes.main.subscriptions has { kind: 'pipe', from: 'calculator', source: <port>, to: 'history', target: <port> } */)
test('a function between is a compiled mapper pod', /* calculator.actions.calculate.andThen(c => c.result * k).andThen(log.actions.append), k a captured const: log holds result*k; pods include 'calculatorCalculateToLogAppend'; the caller of calculate still gets its own result */)
test('two functions fold into one mapper', /* .andThen(f).andThen(g).andThen(h): exactly one mapper pod */)
test('a mapper that throws fails its own call, not the source caller', /* … */)
test('a flow ending in a function does not compile', () => { // @ts-expect-error
  Nano.app('acme.flow').subscribe(calculator.actions.calculate.andThen(c => c.result)) })
test('a handle whose chain the app does not reach is refused', /* .use({ calculator }) only, subscribe to history: .deployment throws /history/ */)
test('app.provider: one namespace, else it throws naming the stray chain', /* … */)
test('app.deploy() gives a client per key, and the Application', /* const { calculator, history, app } = await theApp.deploy(); typed calls work */)
```

- [ ] **Step 2: Run** `cd packages/nano && bun test --isolate test/nano-app.test.ts` — Expected: FAIL (`Nano.app` is not a function).

- [ ] **Step 3: Implement** `nano-app.ts`: a flow is a list of steps (handle | fn); at `.deployment` each run of functions between two handles becomes `Nano.create(<appNs>.<Name>).action('map', prevOutputDef, nextInputDef, composed)` (pass the ops' `SchemaDef`s, so hashes match), placed as a pod and wired by two pipes; handle-to-handle is one pipe. Ports by `port(iface, op)`. `.provider`: `Provider.define(ns, [...implementations])`. `.deploy()`: `Application.create(AppDeployment.assemble(deployment, registry))`, clients by `runtime('main').get(chain.interface, { pod })`.

- [ ] **Step 4: Run** all test commands and `tsc` — Expected: PASS, structure green.

- [ ] **Step 5: Commit** `feat(nano-core): Nano.app — flows by .andThen, compiled mappers`

### Task 3: The template on `Nano.app`

**Files:**
- Create: `templates/nano-template/src/app.ts` (`export const app = Nano.app('acme.template').use({ calculator, history }).subscribe(calculator.events.calculated.andThen(history.actions.save))`)
- Modify: `src/index.ts` (default export `app.provider`), `scripts/build.ts` (import `../src/app.ts`; write `dist/nano.json` = `{ ...app.deployment, modules: { 'acme.template': PUBLIC_URL ? new URL('index.js', PUBLIC_URL).href : './index.js' } }`; drop the host-document branch), `test/app.ts` (`open()` builds from `app.deployment` + `app.provider`; `open(file)` still loads a file), `test/pods.test.ts` (drop "nano.json is what the chains make"; the saved-host-document test writes `{ app: app.deployment, … }`; precision test reads `app.deployment.pods.calculator.config`), `test/build.test.ts` (drop the host-document test; add: `dist/nano.json`'s pods/runtimes equal `app.deployment`'s), `package.json` (`test-nano`: `bun run build && nano-app dist/nano.json`), `README.md`, `AGENTS.md`, `docs-site/at-a-glance.md` (a short "Connections" section from `examples/glance/glance.ts`, new region `#connect`, and one line: compiled mapper vs nano-ui's dynamic `map`)
- Delete: `templates/nano-template/nano.json`
- Check: `grep -rn "nano-template/nano.json\|template/nano.json" --exclude-dir=node_modules .` (ui-workspace copies, e2e, Makefile) — point each at the built `dist/nano.json`.

**Interfaces:**
- Consumes: Tasks 1–2.

- [ ] **Step 1: Tests (RED):** the build test asserting `dist/nano.json` equals `app.deployment` (pods, runtimes), and `examples/glance` test for the `#connect` region's output.
- [ ] **Step 2: Run** `cd templates/nano-template && bun test`, `cd examples && bun test --isolate glance` — Expected: FAIL.
- [ ] **Step 3: Implement** per Files.
- [ ] **Step 4: Run** all test commands, both `tsc`, `cd docs-site && bun scripts/check-regions.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(template): the app from Nano.app — provider and nano.json from code`
