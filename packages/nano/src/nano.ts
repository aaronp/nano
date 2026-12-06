/**
 * Nano: one chain from contract to running app, made of the model's own values (an `Interface`, an `Implementation`,
 * a `Provider` per namespace, an `AppDeployment`, the `Application`). Each op gets its TypeBox schemas and handler;
 * `.use({ role: other })` declares a dependency (`ctx.deps.<role>`, over a call edge); `.state(init)` is made once per instance;
 * `.config(schema, value)` is the pod's config (`ctx.config`); `.emit(name, data)` without a source is published by its
 * handlers, `ctx.publish('<name>', data)`. `.actions.<name>` / `.events.<name>` are handles to its ops (a pipe's ends).
 *
 *   const history = Nano.create('acme.calc.History').state(() => ({ saved: [] as number[] }))
 *     .action('save', Type.Number(), Type.Null(), (n, { state }) => { state.saved.push(n); return null })
 *     .action('load', Type.Array(Type.Number()), ({ state }) => state.saved)   // no input: the handler gets only the context
 *   const app = await Nano.create('acme.calc.Calculator').use({ history })
 *     .action('add', In, Out, async (req, { deps }) => { await deps.history.save(req.x + req.y); return { sum: req.x + req.y } })
 *     .deploy()
 *   await app.add({ x: 2, y: 3 })   // { sum: 5 }; app.app is the Application
 */
import { Type, type Static, type TNull, type TSchema } from 'typebox'
import type { Application } from './application/index.ts'
import type { NanoContext } from './context.ts'
import { Interface } from './iface.ts'
import type { Implementation } from './implementation.ts'
import { app, flow, type Flow } from './nano-app.ts'
import { deploy, nameOf, nsOf, type Inner } from './nano-deploy.ts'
import { Op } from './op.ts'

type ActionOp<I extends TSchema, O extends TSchema> = ReturnType<typeof Op.action<I, O>>
type EventOp<D extends TSchema> = ReturnType<typeof Op.event<D>>
type IfaceOf<U extends Record<string, any>> = ReturnType<typeof Interface.define<U>>

/** The chain's own events so far, by name. */
type EventNames<U> = { [K in keyof U]: U[K] extends { kind: 'event' } ? K : never }[keyof U] & string
type ActionNames<U> = { [K in keyof U]: U[K] extends { kind: 'action' } ? K : never }[keyof U] & string
/** A handle to one op of a chain: that chain's pod and that op (an end of a pipe). */
export type OpHandle<O = any> = { readonly chain: AnyNano; readonly op: O; andThen: Flow<OutOf<O>>['andThen'] }
type OutOf<O> = O extends Op<any, infer S, any> ? Static<Exclude<S, undefined>> : never
type EventData<E> = E extends EventOp<infer T> ? Static<T> : never
/** What a handler gets beside its input: nano's own context (deps typed by `.use`), plus this instance's state, and
 *  `publish` also taking one of the chain's own events (declared earlier in the chain) by name. */
type Handle<U, D extends Record<string, Interface>, S, Cf> = NanoContext<D> & { readonly state: S; readonly config: Cf } & {
  publish<N extends EventNames<U>>(name: N, data: EventData<U[N]>): Promise<void>
}

type Out<O extends TSchema> = Static<O> | Promise<Static<O>>
/** `.action(name, input, output, fn)`; or `.action(name, output, fn)`, an action with no input (`Type.Null()`), `fn` given only the context. */
type ActionOf<C extends string, U extends Record<string, any>, D extends Record<string, Interface>, S, Cf> = {
  <N extends string, I extends TSchema, O extends TSchema>(name: N, input: I, output: O,
    fn: (req: Static<I>, h: Handle<U, D, S, Cf>) => Out<O>): Nano<C, U & { [K in N]: ActionOp<I, O> }, D, S, Cf>
  <N extends string, O extends TSchema>(name: N, output: O,
    fn: (h: Handle<U, D, S, Cf>) => Out<O>): Nano<C, U & { [K in N]: ActionOp<TNull, O> }, D, S, Cf>
}

export type AnyNano = Nano<string, any, any, any, any>
type Ops = Record<string, { op: any; fn: (input: any, h: any) => unknown }>

export type Nano<C extends string, U extends Record<string, any>, D extends Record<string, Interface>, S, Cf = undefined> = {
  /** The contract this chain describes, as nano's `Interface` value. */
  readonly interface: IfaceOf<U>
  /** The code, as nano's `Implementation` value (at `<namespace>/<interface name uncapitalised>`). */
  readonly implementation: Implementation
  readonly actions: { readonly [K in ActionNames<U>]: OpHandle<IfaceOf<U>['ops'][K]> }
  readonly events: { readonly [K in EventNames<U>]: OpHandle<IfaceOf<U>['ops'][K]> }
  state<T>(init: () => T): Nano<C, U, D, T, Cf>
  /** The pod's config schema, and the value `.deploy()` places it with; handlers get it as `config`. */
  config<T extends TSchema>(schema: T, value: Static<T>): Nano<C, U, D, S, Static<T>>
  /** Dependencies by role: `ctx.deps.<role>`, a call edge to that chain's pod. */
  use<R extends Record<string, AnyNano>>(deps: R): Nano<C, U, D & { [K in keyof R & string]: R[K]['interface'] }, S, Cf>
  action: ActionOf<C, U, D, S, Cf>
  emit<N extends string, T extends TSchema>(name: N, data: T,
    gen?: (h: Handle<U, D, S, Cf>) => AsyncIterable<Static<T>>): Nano<C, U & { [K in N]: EventOp<T> }, D, S, Cf>
  /** One runtime, a lazy pod per chain reached through `.use` (shared ones once), a call edge per `.use`. */
  deploy(): Promise<Interface.Type<IfaceOf<U>> & { readonly app: Application }>
}

type Spec = { coord: string; ops: Ops; uses: Inner['uses']; init?: () => unknown; cfg?: Inner['cfg'] }

/** An event's source when it is only published by handlers. */
const none = async function* () {}

function chain(spec: Spec): Inner {
  const { coord, ops, uses, init, cfg } = spec
  let iface: Interface | undefined, impl: Implementation | undefined
  const api = () => (iface ??= Interface.define(coord, Object.fromEntries(Object.entries(ops).map(([k, v]) => [k, v.op]))))
  const builder = () => api().impl(`${nsOf(coord)}/${nameOf(coord)}`).needs(Object.fromEntries(uses.map(([k, u]) => [k, u.interface])))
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
  const handles = (kind: string) => () => Object.fromEntries(Object.values(api().ops).filter(o => o.kind === kind).map(o => { const h = { chain: self, op: o, andThen: (next: never) => flow([h as never, next]) }; return [o.name, h] }))
  const self = {
    coord, uses, cfg,
    get interface() { return api() },
    get implementation() { return implementation() },
    get actions() { return handles('action')() },
    get events() { return handles('event')() },
    state: i => chain({ ...spec, init: i }),
    config: (schema, value) => chain({ ...spec, cfg: { schema, value } }),
    use: deps => chain({ ...spec, uses: [...uses, ...Object.entries(deps) as [string, Inner][]] }),
    action: (name: string, ...a: any[]) => {   // three arguments: no input
      const [input, output, fn] = a.length === 2 ? [Type.Null(), a[0], (_: unknown, h: unknown) => a[1](h)] : a
      return chain({ ...spec, ops: { ...ops, [name]: { op: Op.action(input, output), fn } } })
    },
    emit: (name, data, gen) => chain({ ...spec, ops: { ...ops, [name]: { op: Op.event(data), fn: (_: unknown, h: unknown) => (gen ?? none)(h as never) } } }),
    deploy: () => deploy(self),
  } as Inner
  return self
}

export const Nano = {
  create: <C extends string>(coord: C): Nano<C, {}, {}, undefined> => chain({ coord, ops: {}, uses: [] }) as never,
  /** The module: chains placed by key and connected by flows (`nano-app.ts`). */
  app: (namespace: string) => app<{}>(namespace),
}
