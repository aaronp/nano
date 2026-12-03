# Nano: published-only events and config

Friction #1 and #2 (`2026-12-02-nano-template-friction.md`, in git at `f63cda0`), closed before the docs move to
Nano first (`2026-12-03-docs-nano-first-design.md`) so Learn doesn't teach the workaround.

## Intent

- An event an action publishes takes today an empty source (`.emit(n, S, async function* () {})`) and
  `ctx.publish(chain.interface.ops.n, …)`, naming the chain inside its own initializer.
- A chain has no config, so the template dropped `precision` and pods with config fall back to the builder.

## Design (approved by the user, 2026-12-03)

```ts
const calculator = Nano.interface('acme.calc.Calculator')
  .config(Precision, { precision: 6 })              // schema, and the value .deploy() places it with
  .emit('calculated', Calculated)                    // source optional: published-only
  .action('calculate', Sum, Calculated, async (sum, { publish, config }) => {
    const done = evaluate(sum, config.precision)
    await publish('calculated', done)                // name typed by this chain's events so far, data by its schema
    return done
  })
```

- `.emit(name, data, gen?)`: the generator becomes optional. No new member.
- A handler's `publish` also takes one of the chain's own event names declared earlier in the chain; `publish(op, data)`
  stays. (Declaration order: `.emit` before the action that publishes it.)
- `.config(schema, value)`: the implementation gets the config schema (as the builder's `.config`); handlers (and
  `.emit` sources) get `config` beside `state`; `.deploy()` places the pod with `value`. A hand-written deployment gives
  each pod its own config, as today.
- The `Nano` type stays at 10 members: `uses` leaves the public type (only `nano.ts` reads it).
- `design.md`'s `Nano` row is updated; the template uses both (drops its empty generator and self-reference, gets
  `precision` back).

## Approaches

- Published-only event: optional generator on `.emit` (picked: no new member) vs a new `.event(name, schema)`.
- Typed publish: overload `publish` by own event name (picked) vs `chain.interface.ops.x` (today).
- Config value: `.config(schema, value)` (picked: `.deploy()` needs a value) vs `.deploy({ config })` (changes deploy).
- A second implementation of an existing interface (`Nano.interface(coord, name)`): dropped by the user (YAGNI).

## Tests

`packages/nano/test/nano.test.ts`: a published-only event heard by the host; `publish` by name with data checked by
type (`@ts-expect-error` on a wrong name and wrong data); config reaching a handler, and a config not fitting its schema
refused at `.deploy()`. Structure test stays green without touching the baseline.
