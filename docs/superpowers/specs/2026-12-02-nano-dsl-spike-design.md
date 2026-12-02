# Nano DSL spike: one chain from contract to running app

Status: kept (user, 2026-12-02): `Nano` is a nano-core export (`packages/nano/src/nano.ts`); docs `docs-site/at-a-glance.md` over `examples/glance`.

## Intent

A front door for someone with an existing TypeScript library: one Elysia-style chain (factory methods, no `new`)
that names an interface, gives each op its TypeBox schemas and handler, declares what it uses, and `.deploy()`s to a
running `Application`. Docs in the spirit of elysiajs.com/at-glance. The spike proves the typing and the mapping;
keeping it (and any new export such as `Nano`) is a separate decision for the user.

## Shape

```ts
const history = Nano.interface('acme.calc.History')
  .state(() => ({ saved: [] as Calculated[] }))
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.saved.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state.saved)

const calculator = Nano.interface('acme.calc.Calculator')
  .use(history)
  .action('add', AddRequest, AddResponse, async (req, { deps }) => {
    const res = { sum: req.x + req.y }
    await deps.history.save(res)
    return res
  })
  .emit('tick', Tick, async function* () { /* yield ticks */ })

const app = await calculator.deploy()   // typed client over a live Application
await app.add({ x: 2, y: 3 })
```

## How it maps (no new concepts in core)

| Chain | Existing nano |
|---|---|
| `Nano.interface(coord)` | `Interface.define` (the coord's namespace is the provider's) |
| `.action(name, in, out, fn)` / `.emit(name, data, gen)` | `Op.action` / `Op.event`; handler / source in `make` |
| `.use(other)` | `needs({ [other's name]: other.interface })`; `ctx.deps.<name>` |
| `.state(init)` | the factory closure: `init()` runs once per instance in `make`, so restart resets it |
| handler 2nd arg `{ state, deps, ...ctx }` | `NanoContext` plus `state`; `NanoContext` unchanged |
| `.deploy()` | provider + `Registry` + `AppDeployment` (one runtime, one lazy pod per builder, a call edge per `.use`) + `Application.create`; returns `get(Iface)`'s typed client, with the `Application` reachable for `close`/`listen` |
| `.interface`, `.implementation` | the values built, so others can implement the contract or deploy by hand |

Shared dependencies are deduplicated: a builder used twice (diamond) is one pod with one call edge per user. Pod
names come from the interface name (`History` → `history`).

## Approaches

- **A (picked): one chain holds contract and code**, emitting the existing values. Closest to Elysia; no core change.
- B: contract chain, then `.implement({...})`. Keeps the split visible but restates every op. Rejected as the
  boilerplate this aims to remove.

## Elysia features considered

Kept: per-instance state (`.state`, like `.state`/`.decorate`), typed client from `.deploy()` (like Eden),
plugin dedupe (like named plugins). Skipped: status codes (domain outcomes are union output values, `Fail` is
platform), body/query/params/headers (an op has one input), `.model` (constants instead of name strings),
`derive`/`resolve` (`ctx` already), hooks/guard (`Policy`), `.group` (maybe later as `Nano.namespace`).

## Constraints

- Ops need TypeBox schemas: they are validated and hashed into the op coordinate. Existing TS types are matched via
  `Static<>`; `Type.Unsafe<T>()` would lose checking and a stable hash, so the spike doesn't use it.
- Lives in `examples/dsl-spike` (outside core); minimal tests; files stay under 150 lines.

## Left to the builder

Generic accumulation for inferred `req`/return/`deps`/`state`; the exact client shape `.deploy()` returns; cycle
handling in `.use` (refuse).

## Deferred options (user, 2026-12-02)

Both add public API, so both wait for a real case.

- **Several runtimes in one application: `Nano.app({ chat: chatRoot, support: supportRoot }).deploy()`.** One runtime
  per root; a builder used under several roots is one pod placed in each of their runtimes (the model's "sharing a pod
  across runtimes", `examples/messenger`). Worth it when runtime boundaries matter (a policy, wiring and record of their
  own); for "everything in one app", a root that `.use`s the others already does it. `.deploy()` stays the
  `.listen()` equivalent: values in, one live `Application` out (no port: network exposure is a gateway pod,
  `examples/tutorial/15-gateway.ts`).
- **Deploying into an existing Application: `.deploy({ into: app, registry })`.** Goes through `app.apply`. Open: the
  caller must pass the app's registry (the Application keeps its own privately, and `apply` refuses implementations
  not in it); which runtime (new, or an existing one); a pod name already taken (refuse, or let `.use(history)` bind
  to the existing pod, which makes a used unit either brought or expected); the client returned. In the host,
  `HostDeploy.deploy({ pods, runtimes })` already covers the placement, given the provider as a loadable module.
  Minimal first step if wanted: a new runtime, a name clash refused.
