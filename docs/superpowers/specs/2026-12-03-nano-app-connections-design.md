# Nano: an app that connects its chains

Friction #3 and #4 (`2026-12-02-nano-template-friction.md`, in git at `f63cda0`), reframed by the user: the gap is a
DSL for the **connections** between chains (sources to sinks), in the Elysia-like `Nano` style, so a provider and its
`nano.json` come from code instead of being written (and kept in step) by hand.

## Intent

Today the template restates what its chains know: `Provider.define('acme.template', [...])` by hand, and a `nano.json`
with pod names, implementation coordinates and port strings (`acme.template.Calculator/calculated`), pinned by a test.
Pipes can't be said in a chain at all (`.use` makes call edges only). The user wants:

- identifiers as constants (`const CalculatorApp = 'acme.calculator'`, `Nano.create(CalculatorApp)`);
- handles to a chain's ops (`calculator.actions.add`);
- connections written in the DSL, ideally by chaining with transforms between:
  `calculator.actions.add.andThen(r => ({ value: r.result })).andThen(history.actions.append)`;
- the app (the thing connecting them) as the **module**: a provider plus its deployment, not a pod.

## Decisions (user, 2026-12-03)

1. **`Nano.create(coord)`** replaces `Nano.interface(coord)` (the old name goes; pre-1.0, every caller is in this repo).
2. **`.use({ history })`**: dependencies are named; the key is the role (`ctx.deps.history`).
3. **Op handles**: `chain.actions.<name>` (and, *mine*, `chain.events.<name>`: a pipe's source may be an event or an
   action's results, `design.md` subscriptions). A handle is that chain's pod and that op, typed by the op.
4. **Connections by `.andThen`**: `handle.andThen(next)` where `next` is
   - a handle (an action): a **pipe** from the previous step's output to it (`{ kind: 'pipe', from, source, to, target }`);
   - a function: a **compiled mapper**, a generated pod between the two pipes, typed from the previous step's output to
     the next step's input. Its function is compiled into the provider's bundle (closures and imports work). Each step's
     result flows on; the original caller still gets the source op's own result (fan-out, not composition).
5. **The dynamic map stays distinct**: nano-ui's `nano.ui/map` (code as config, `Any → Any`, editable in a host) is
   the *dynamic* map; `.andThen(fn)` makes a *compiled* one. The docs say which is which and when.
7. **`app.deploy()` returns a typed client per `.use` key, plus the `Application`**:
   `const { calculator, history, app } = await theApp.deploy()` (also friction #8: a page gets every client).
8. **The template build drops the saved-host-document form**: it writes a bare deployment from `app.deployment`
   (plus `modules`); a host saves its own document. `scripts/build.ts`'s host-document branch and its test go.
6. **The app is the module**: `Nano.app(...)` is a provider plus its deployment (pods, call edges, pipes, mapper pods),
   never a pod. `.deploy()` runs it; the template's build writes `nano.json` from it; its provider is the module's
   default export.

## Design

```ts
const CalculatorApp = 'acme.template.Calculator', HistoryApp = 'acme.template.History'

export const history = Nano.create(HistoryApp).state(...).action('save', Calculated, Type.Null(), ...)
export const calculator = Nano.create(CalculatorApp).config(...).emit('calculated', Calculated).action('calculate', ...)

export const app = Nano.app('acme.template')              // the namespace: one provider, one module (mine)
  .use({ calculator, history })                              // pods, named by key
  .subscribe(calculator.events.calculated.andThen(history.actions.save))
// e.g. with a transform: calculator.actions.calculate.andThen(c => c.result).andThen(log.actions.append)

export default app.provider                                  // what a host loads
app.deployment                                               // AppDeployment: what the build writes as nano.json
await app.deploy()                                           // runs it: Application.create over the two
```

- `Nano.app(namespace)` (*mine*: the app is a namespace, not an interface): `.use({ ... })` places each chain as a lazy
  pod named by its key (plus whatever those chains `.use`, each once, as `.deploy()` does today); `.subscribe(flow)`
  adds a flow's pipes and mapper pods; `.provider`, `.deployment`, `.deploy()`. One runtime, `main` (several runtimes
  stay deferred, `Nano.app({ … })` in the spike's deferred options).
- **One namespace for the module**: a host loads one default `Provider` per module (`Registry.load`), so `app.provider`
  needs every chain and mapper under the app's namespace (see Namespaces below).
- **Pod names and sharing** (*mine*): each chain object is one pod however often it is reached. Its name is the app's
  `.use` key when the app names it, else the first `.use` key it is reached by (depth-first, in `.use` order); under a
  bare `chain.deploy()` the root keeps today's name (its interface name uncapitalised). Two different chains under one
  name are refused. A `.use` key is the role in that chain's `needs` and its call edge goes to the chain's pod,
  whatever that pod is named.
- **Namespaces** (*mine*): `chain.deploy()` and `app.deploy()` work across namespaces (a `Provider` per namespace, as
  `.deploy()` does today). Only `app.provider` (the module's one default export) requires a single namespace, and
  throws naming the stray chains otherwise.
- **Flows** (*mine*): a flow ends in a handle (the types refuse one ending in a function); consecutive functions fold
  into one mapper pod.
- A handle in `.subscribe` whose chain the app doesn't reach is refused (`.deploy()`/`.deployment` throw, naming it).
- Schemas: a pipe from a handle to a handle is checked as today at assembly (`fits`: same schema hash, or the target
  takes anything). The mapper's interface is typed from the previous step's output schema to the next handle's input
  schema, so both of its pipes fit. Types: `andThen(fn)`'s `fn` takes `Static<previous output>`; a following handle's
  input must accept `fn`'s return (compile error otherwise).
- A chain's own `.deploy()` stays (a one-chain app); `Nano.interface` callers move to `Nano.create`.
- The `Nano` chain type stays ≤ 10 members: `actions` and `events` come in, `coord` and `role` go (the coordinate is
  `.interface.coord`; the role is now the `.use` key).
- The template: `src/index.ts`'s default export becomes `app.provider`; `scripts/build.ts` writes `dist/nano.json` from
  `app.deployment` (plus `modules`); the hand-written `nano.json` and the test pinning it go (a test checks the written
  one loads and runs instead).

## Approaches considered

- **The app is a pod** (`Nano.create('foo.App').use(...).subscribe(...)`): a chain with no ops that never runs. Bends
  what a chain is (contract + code). Rejected by the user for the module.
- **Pipes on the chain** (`calculator.pipe('calculated', history, 'save')`): couples the source to its sink, which a
  pipe exists to avoid. Not taken.
- **No pipes in the module** (provider + call edges; pipes hand-added): smallest, but leaves port strings by hand.
- **Transform as config script** (`fn.toString()` in a generic mapper's config): plain data and editable, but closures
  break silently and a deployment's config becomes code. That is the dynamic map (5); the user chose compiled.

## Non-goals

- `flatMap`, `filter`, fan-in, error routing in flows (*mine*: wait for a real case).
- Several runtimes, policies, isolation, eager pods in `Nano.app` (Underneath covers them by hand).
- Changing what a pipe is, or the dynamic map.

## Constraints

- `packages/nano/src` files ≤ 150 lines (`nano.ts` is 137: the app and flows go in their own file(s)); exported object
  types ≤ 10 members; every new export named in `design.md`; baseline untouched.
- New exports are this design's only: `Nano.create`, `Nano.app` (on the existing `Nano` object) and their types.
- Tests: `packages/nano/test/`, the template's tests, `examples/glance`, root `tsc`.

## Left to the builder

- Mapper naming: stable across builds and derived from the flow's ends (not from position), unique in the app; a pod
  name without `.`.
- How the handle and flow types are written, as long as the compile-time checks above hold.
- Whether `.subscribe` takes several flows at once.
