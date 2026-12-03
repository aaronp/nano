/**
 * Nano: one chain from contract to running app, made of the model's own values (an `Interface`, an `Implementation`,
 * a `Provider` per namespace, an `AppDeployment`, the `Application`). Each op gets its TypeBox schemas and handler;
 * `.use(other)` declares a dependency (`ctx.deps.<role>`, over a call edge); `.state(init)` is made once per instance;
 * `.config(schema, value)` is the pod's config (`ctx.config`); `.emit(name, data)` without a source is published by its
 * handlers, `ctx.publish('<name>', data)`.
 *
 *   const history = Nano.interface('acme.calc.History').state(() => ({ saved: [] as number[] }))
 *     .action('save', Type.Number(), Type.Null(), (n, { state }) => { state.saved.push(n); return null })
 *   const app = await Nano.interface('acme.calc.Calculator').use(history)
 *     .action('add', In, Out, async (req, { deps }) => { await deps.history.save(req.x + req.y); return { sum: req.x + req.y } })
 *     .deploy()
 *   await app.add({ x: 2, y: 3 })   // { sum: 5 }; app.app is the Application
 */
import type { Static, TSchema } from 'typebox'
import { Application } from './application/index.ts'
import type { NanoContext } from './context.ts'
import { AppDeployment } from './deployment.ts'
import { Interface } from './iface.ts'
import type { Implementation } from './implementation.ts'
import { Op } from './op.ts'
import { Pod } from './pod.ts'
import { Provider } from './provider.ts'
import { Registry } from './registry.ts'
import type { NanoResult } from './result.ts'

type Last<S extends string> = S extends `${string}.${infer R}` ? Last<R> : S
/** The dependency role and pod name a builder is used under: `acme.calc.History` → `history`. */
type RoleOf<C extends string> = Uncapitalize<Last<C>>

type ActionOp<I extends TSchema, O extends TSchema> = ReturnType<typeof Op.action<I, O>>
type EventOp<D extends TSchema> = ReturnType<typeof Op.event<D>>
type IfaceOf<U extends Record<string, any>> = ReturnType<typeof Interface.define<U>>

/** The chain's own events so far, by name. */
type EventNames<U> = { [K in keyof U]: U[K] extends { kind: 'event' } ? K : never }[keyof U] & string
type EventData<E> = E extends EventOp<infer T> ? Static<T> : never
/** What a handler gets beside its input: nano's own context (deps typed by `.use`), plus this instance's state, and
 *  `publish` also taking one of the chain's own events (declared earlier in the chain) by name. */
type Handle<U, D extends Record<string, Interface>, S, Cf> = NanoContext<D> & { readonly state: S; readonly config: Cf } & {
  publish<N extends EventNames<U>>(name: N, data: EventData<U[N]>): Promise<void>
}

type AnyNano = Nano<string, any, any, any, any>
/** What the chain keeps beside its public type: its uses, and its config (`.deploy()` places its pod with `value`). */
type Inner = AnyNano & { readonly uses: readonly Inner[]; readonly cfg?: { schema: TSchema; value: unknown } }
type Ops = Record<string, { op: any; fn: (input: any, h: any) => unknown }>

export type Nano<C extends string, U extends Record<string, any>, D extends Record<string, Interface>, S, Cf = undefined> = {
  readonly coord: C
  readonly role: RoleOf<C>
  /** The contract this chain describes, as nano's `Interface` value. */
  readonly interface: IfaceOf<U>
  /** The code, as nano's `Implementation` value (at `<namespace>/<role>`). */
  readonly implementation: Implementation
  state<T>(init: () => T): Nano<C, U, D, T, Cf>
  /** The pod's config schema, and the value `.deploy()` places it with; handlers get it as `config`. */
  config<T extends TSchema>(schema: T, value: Static<T>): Nano<C, U, D, S, Static<T>>
  use<B extends AnyNano>(b: B): Nano<C, U, D & { [K in B['role']]: B['interface'] }, S, Cf>
  action<N extends string, I extends TSchema, O extends TSchema>(name: N, input: I, output: O,
    fn: (req: Static<I>, h: Handle<U, D, S, Cf>) => Static<O> | Promise<Static<O>>): Nano<C, U & { [K in N]: ActionOp<I, O> }, D, S, Cf>
  emit<N extends string, T extends TSchema>(name: N, data: T,
    gen?: (h: Handle<U, D, S, Cf>) => AsyncIterable<Static<T>>): Nano<C, U & { [K in N]: EventOp<T> }, D, S, Cf>
  /** One runtime, a lazy pod per builder reached through `.use` (shared ones once), a call edge per `.use`. */
  deploy(): Promise<Interface.Type<IfaceOf<U>> & { readonly app: Application }>
}

type Spec = { coord: string; ops: Ops; uses: Inner[]; init?: () => unknown; cfg?: Inner['cfg'] }

const roleOf = (coord: string) => { const n = coord.slice(coord.lastIndexOf('.') + 1); return n[0]!.toLowerCase() + n.slice(1) }
const nsOf = (coord: string) => coord.slice(0, coord.lastIndexOf('.'))
const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(`${r.fail.type}: ${r.fail.reason}`); return r.value }

/** An event's source when it is only published by handlers. */
const none = async function* () {}

function chain(spec: Spec): Inner {
  const { coord, ops, uses, init, cfg } = spec
  let iface: Interface | undefined, impl: Implementation | undefined
  const api = () => (iface ??= Interface.define(coord, Object.fromEntries(Object.entries(ops).map(([k, v]) => [k, v.op]))))
  const builder = () => api().impl(`${nsOf(coord)}/${roleOf(coord)}`).needs(Object.fromEntries(uses.map(u => [u.role, u.interface])))
  const implementation = () => impl ??= (cfg ? builder().config(cfg.schema) : builder())
    .make(ctx => {
      const { config } = ctx as { config?: unknown }   // the pod's, from its deployment
      const state = init?.()   // once per instance: a restart starts fresh
      const handle = (c: NanoContext) => Object.assign(Object.create(c), {   // publish: also by the chain's own event name
        state, config, publish: (o: unknown, d: unknown) => c.publish(typeof o === 'string' ? (api().ops as any)[o] : o, d as never),
      })
      return Object.fromEntries(Object.entries(ops).map(([name, { op, fn }]) => [name, op.kind === 'event'
        ? () => fn(undefined, handle(ctx))
        : (input: unknown, invocation?: NanoContext) => fn(input, handle(invocation ?? ctx))])) as never   // invocation: continues the message's chain
    })
  return {
    coord, role: roleOf(coord), uses, cfg,
    get interface() { return api() },
    get implementation() { return implementation() },
    state: i => chain({ ...spec, init: i }),
    config: (schema, value) => chain({ ...spec, cfg: { schema, value } }),
    use: b => chain({ ...spec, uses: [...uses, b as unknown as Inner] }),
    action: (name, input, output, fn) => chain({ ...spec, ops: { ...ops, [name]: { op: Op.action(input, output), fn } } }),
    emit: (name, data, gen) => chain({ ...spec, ops: { ...ops, [name]: { op: Op.event(data), fn: (_: unknown, h: unknown) => (gen ?? none)(h as never) } } }),
    deploy: () => deploy(chain(spec)),
  } as Inner
}

/** Every builder reachable through `.use`, each once (chains are immutable, so no cycles); two builders under one role are refused. */
function reach(root: Inner): Inner[] {
  const seen = new Map<string, Inner>()
  const visit = (b: Inner) => {
    const prior = seen.get(b.role)
    if (prior === b) return
    if (prior) throw new Error(`two builders named ${b.role}`)
    seen.set(b.role, b); b.uses.forEach(visit)
  }
  visit(root)
  return [...seen.values()]
}

async function deploy(root: Inner) {
  const all = reach(root), registry = Registry.create()
  const byNs = Map.groupBy(all, b => nsOf(b.coord))
  for (const [ns, bs] of byNs) must(registry.add(Provider.define(ns, bs.map(b => b.implementation))))
  const deployment: AppDeployment = {
    pods: Object.fromEntries(all.map(b => [b.role, Pod.lazy(b.implementation, b.cfg && { config: b.cfg.value })])),
    runtimes: { main: {
      pods: all.map(b => b.role),
      subscriptions: all.flatMap(b => b.uses.map(u => ({ kind: 'call' as const, from: b.role, to: u.role }))),
    } },
  }
  const app = must(await Application.create(must(AppDeployment.assemble(deployment, registry))))
  // ponytail: `app` sits beside the ops; an op named `app` would be shadowed. Return `{ client, app }` if that bites.
  return Object.assign(Object.create(app.runtime('main').get(root.interface) as object), { app })
}

export const Nano = {
  interface: <C extends string>(coord: C): Nano<C, {}, {}, undefined> => chain({ coord, ops: {}, uses: [] }) as never,
}
