# Nano: published-only events and config — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `.emit(name, data)` without a source, `publish('<own event>', data)` in handlers, and `.config(schema, value)` on a `Nano` chain; the template uses all three.

**Architecture:** All in `packages/nano/src/nano.ts` (119 lines; must stay ≤ 150). The handler context (`Handle`) gains a typed `publish` overload by name and `config`; the chain's `Spec` gains `config?: { schema, value }`, passed to the builder's `.config(schema)` and to `Pod.lazy(impl, value)` in `deploy`.

**Tech Stack:** TypeScript, TypeBox, bun test.

**Spec:** `docs/superpowers/specs/2026-12-03-nano-publish-config-design.md`

## Global Constraints

- No new export from `packages/nano`; `Nano` type stays ≤ 10 members (`uses` leaves the public type).
- `packages/nano/structure-baseline.json` is not touched; `nano.ts` ≤ 150 lines.
- Existing `publish(op, data)` and `.emit(name, data, gen)` keep working.
- Branch: `docs` (the user's). Tests: `cd packages/nano && bun test --isolate`; `bun scripts/template-check.ts` at the root; `bunx tsc --noEmit` at the root.

## Review Focus

- `publish('x', …)` where `x` is an **action**, not an event, must be a compile error (only event names).
- `publish` by name inside an `.emit` source (not only actions) works the same.
- `.config` value that doesn't fit its schema: `.deploy()` rejects with the assembly failure (config does not fit), not a crash later.
- A chain without `.config`: handlers' `config` is `undefined` and `.deploy()` places the pod with no config (unchanged).
- `.use(b)` where `b` has config: `.deploy()` places `b`'s pod with `b`'s value.

---

### Task 1: Published-only events, publish by name

**Files:**
- Modify: `packages/nano/src/nano.ts`
- Test: `packages/nano/test/nano.test.ts`

**Interfaces:**
- Produces: `emit(name, data, gen?)`; `Handle<U, D, S, C>` = `NanoContext<D> & { state: S; config: C; publish: NanoContext['publish'] & (<N extends EventNames<U>>(name: N, data: Static<DataOf<U[N]>>) => Promise<void>) }` where `EventNames<U>` = keys of `U` whose op `kind` is `'event'`. (`C` is introduced here as `undefined`, filled in Task 2.)

- [ ] **Step 1: Write the failing tests** in `nano.test.ts`:

```ts
test('.emit without a source is published by name from an action', async () => {
  const calc = Nano.interface('acme.calc.Pub')
    .emit('calculated', Type.Number())
    .action('add', AddRequest, Type.Number(), async ({ x, y }, { publish }) => {
      await publish('calculated', x + y)
      // @ts-expect-error: not an event of this chain
      if (false) await publish('add', 1)
      // @ts-expect-error: data must fit the event's schema
      if (false) await publish('calculated', 'no')
      return x + y
    })
  const app = await calc.deploy()
  const heard = app.calculated()
  await app.add({ x: 2, y: 3 })
  for await (const n of heard) { expect(n).toBe(5); break }
  await app.app.close()
})

test('an .emit source can publish another event by name', async () => { /* .emit('a', Number) then .emit('b', Number, async function* ({ publish }) { await publish('a', 1) }) and an action to build the pod; the host hears a = 1 */ })
```

- [ ] **Step 2: Run** `cd packages/nano && bun test --isolate test/nano.test.ts` — Expected: FAIL (gen required / `publish` takes an op). Also `bunx tsc --noEmit` at root fails on the test.

- [ ] **Step 3: Implement** in `nano.ts`: `gen` optional in the `emit` type and in `chain` (absent → `async function* () {}`); `handle(c)` adds `publish: (o, d) => c.publish(typeof o === 'string' ? api().ops[o] : o, d)` beside `state`. Thread `U` into `Handle` for `action` and `emit`.

- [ ] **Step 4: Run** tests and `bunx tsc --noEmit` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(nano-core): Nano — .emit without a source; publish by event name`

### Task 2: `.config(schema, value)`

**Files:**
- Modify: `packages/nano/src/nano.ts`, `design.md` (the `Nano` row)
- Test: `packages/nano/test/nano.test.ts`

**Interfaces:**
- Consumes: `Handle`'s `C` from Task 1.
- Produces: `config<T extends TSchema>(schema: T, value: Static<T>): Nano<Co, U, D, S, Static<T>>` (the chain type gains a 5th parameter `C`, default `undefined`; `Nano.interface` returns `Nano<C, {}, {}, undefined, undefined>`). `uses` removed from the public `Nano` type (kept on the object; `reach`/`deploy` read it through the internal `AnyNano` cast).

- [ ] **Step 1: Write the failing tests:**

```ts
test('.config reaches handlers and .deploy() places the pod with its value', async () => {
  const Precision = Type.Object({ precision: Type.Number() })
  const calc = Nano.interface('acme.calc.Rounded').config(Precision, { precision: 2 })
    .action('div', AddRequest, Type.Number(), ({ x, y }, { config }) => Number((x / y).toFixed(config.precision)))
  const app = await calc.deploy()
  expect(await app.div({ x: 1, y: 3 })).toBe(0.33)
  expect(app.app.deployment().pods.rounded!.config).toEqual({ precision: 2 })
  await app.app.close()
})

test('a used chain is placed with its own config', async () => { /* history-like chain with .config(P, { n: 1 }), used by a root without config; deployment().pods.<role>.config equals { n: 1 } */ })

test('a config that does not fit its schema is refused at .deploy()', async () => {
  const bad = Nano.interface('acme.calc.Bad').config(Type.Object({ n: Type.Number() }), { n: 'x' } as never)
    .action('ping', Type.Null(), Type.Null(), () => null)
  await expect(bad.deploy()).rejects.toThrow(/config does not fit/)
})
```

- [ ] **Step 2: Run** — Expected: FAIL (`config` is not a function).

- [ ] **Step 3: Implement:** `Spec` gains `config?: { schema: TSchema; value: unknown }`; `implementation()` calls the builder's `.config(schema)` when present, and `handle` reads `config` from the build's context (the builder's `make` ctx has `config`); `deploy` uses `Pod.lazy(b.implementation, value)` (check `Pod.lazy`'s signature in `pod.ts`). Update `design.md`'s `Nano` row: `.emit(name, data, gen?)` (no source: published by a handler's `publish('<event>', data)`), `.config(schema, value)` (handlers get `config`; `.deploy()` places the pod with `value`).

- [ ] **Step 4: Run** `cd packages/nano && bun test --isolate` (structure test included), `bunx tsc --noEmit` — Expected: PASS, `nano.ts` ≤ 150 lines, no baseline change.

- [ ] **Step 5: Commit** `feat(nano-core): Nano — .config(schema, value)`

### Task 3: The template uses them

**Files:**
- Modify: `templates/nano-template/src/calculator.ts`, `src/schemas.ts` (add `Precision`), `nano.json` (calculator pod `"config": { "precision": 6 }`), `AGENTS.md` (lines 9–14: `.config`, published-only `.emit`, `publish('event', data)`), test in `templates/nano-template/test/pods.test.ts`
- Check: `docs-site` pages embedding `calculator.ts#calculator-interface` / `#calculator` still read right (`grep -rn "calculator.ts#" docs-site --include='*.md'`).

**Interfaces:**
- Consumes: Tasks 1–2.

- [ ] **Step 1: Write the failing test** in `pods.test.ts`: `1 / 3` through `calculate` gives `result` `0.333333` (precision 6), and the history still saves it (the pipe still fits).

- [ ] **Step 2: Run** `bun scripts/template-check.ts` at the root — Expected: FAIL on the new assertion.

- [ ] **Step 3: Implement:** `.config(Precision, { precision: 6 })` first, `.emit('calculated', Calculated)`, `evaluate`/`calculate` round with `config.precision` (`Number(x.toFixed(p))`), `calculate` uses `publish('calculated', done)`; drop the self-reference comment. `nano.json`'s calculator pod gets the config.

- [ ] **Step 4: Run** `bun scripts/template-check.ts`, `cd docs-site && bun test scripts && bun scripts/check-regions.ts`, `bunx tsc --noEmit` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(template): published-only calculated, publish by name, precision config`
