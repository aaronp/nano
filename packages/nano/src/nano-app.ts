/**
 * `Nano.app(namespace)`: the module — chains placed as pods (`.use({ key: chain })`) and connected by flows
 * (`.subscribe(flow)`), as nano's own values: `.provider` (the module's default export), `.deployment` (its `nano.json`),
 * `.deploy()` (a client per key, and the `Application`).
 *
 *   calculator.events.calculated.andThen(history.actions.save)                 // a pipe
 *   calculator.actions.calculate.andThen(c => c.result).andThen(log.actions.append)
 *   // a compiled mapper pod between two pipes: `calculatorCalculateToLogAppend`, typed from `calculate`'s output to
 *   // `append`'s input; its function is this code (closures work). nano-ui's `map` is the dynamic one (code as config).
 */
import type { Static, TSchema } from 'typebox'
import { Application } from './application/index.ts'
import { AppDeployment } from './deployment.ts'
import { type Interface, port } from './iface.ts'
import { deploymentOf, must, nameOf, nsOf, place, registryOf, type Inner } from './nano-deploy.ts'
import { Nano, type AnyNano, type OpHandle } from './nano.ts'
import type { Op } from './op.ts'
import { Pod } from './pod.ts'
import { Provider } from './provider.ts'

type OutOf<O> = O extends Op<any, infer S, any> ? Static<Exclude<S, undefined>> : never
type InOf<O> = O extends Op<infer S, any, 'action'> ? Static<Exclude<S, undefined>> : never
/** A flow from a source handle: each `.andThen` a handle (a pipe to that action) or a function (a compiled mapper). */
export type Flow<T> = { readonly kind: 'flow'; readonly steps: readonly Step[]; andThen: Then<T> }
/** A flow ending in a function: it must still reach a handle. */
export type Pending<T> = { readonly kind: 'pending'; readonly steps: readonly Step[]; andThen: Then<T> }
type Then<T> = {
  <H extends OpHandle<Op<any, any, 'action'>>>(h: H & ([T] extends [InOf<H['op']>] ? unknown : never)): Flow<OutOf<H['op']>>
  <R>(fn: (x: T) => R | Promise<R>): Pending<Awaited<R>>
}
type Step = OpHandle | ((x: any) => unknown)

export const flow = (steps: Step[]): Flow<any> =>
  ({ kind: typeof steps.at(-1) === 'function' ? 'pending' : 'flow', steps, andThen: (next: Step) => flow([...steps, next]) }) as never

export type NanoApp<R extends Record<string, AnyNano>> = {
  use<More extends Record<string, AnyNano>>(deps: More): NanoApp<R & More>
  subscribe(...flows: Flow<any>[]): NanoApp<R>
  /** The namespace's `Provider`, mappers included: what a host loads (one namespace; another is refused). */
  readonly provider: Provider
  /** One runtime `main`: a lazy pod per chain reached (named by key), call edges, pipes and mapper pods. */
  readonly deployment: AppDeployment
  deploy(): Promise<{ [K in keyof R]: Interface.Type<R[K]['interface']> } & { readonly app: Application }>
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1)
const coordOf = (h: OpHandle) => (h.chain as Inner).coord

/** Places `uses`, then each flow: handle → handle is a pipe; handle → functions → handle a mapper pod and two pipes. */
function build(ns: string, uses: [string, Inner][], flows: Flow<any>[]) {
  const names = place(Object.fromEntries(uses)), pipes: object[] = []
  const pod = (h: OpHandle) => names.get(h.chain as Inner) ?? (() => { throw new Error(`${coordOf(h)} is not in the app`) })()
  const pipe = (a: OpHandle, b: OpHandle) => pipes.push({ kind: 'pipe', from: pod(a), source: port(a.chain.interface, a.op), to: pod(b), target: port(b.chain.interface, b.op) })
  for (const { steps } of flows) {
    let from = steps[0] as OpHandle, fns: ((x: any) => unknown)[] = []
    for (const s of steps.slice(1)) {
      if (typeof s === 'function') { fns.push(s); continue }
      if (fns.length) {
        const name = `${nameOf(coordOf(from))}${cap(from.op.name)}To${cap(nameOf(coordOf(s)))}${cap(s.op.name)}`
        const run = fns
        const m = Nano.create(`${ns}.${cap(name)}`)
          .action('map', from.op.output, s.op.input, async (x: unknown) => { for (const f of run) x = await f(x); return x as never }) as unknown as Inner
        if ([...names.values()].includes(name)) throw new Error(`two mappers named ${name}`)
        names.set(m, name); pipe(from, m.actions.map); from = m.actions.map; fns = []
      }
      pipe(from, s); from = s
    }
  }
  const d = deploymentOf(names)
  d.runtimes.main!.subscriptions = [...d.runtimes.main!.subscriptions, ...pipes] as never
  return { names, deployment: d }
}

export function app<R extends Record<string, AnyNano>>(ns: string, uses: [string, Inner][] = [], flows: Flow<any>[] = []): NanoApp<R> {
  let built: ReturnType<typeof build> | undefined
  const get = () => built ??= build(ns, uses, flows)
  return {
    use: deps => app(ns, [...uses, ...Object.entries(deps) as [string, Inner][]], flows),
    subscribe: (...more) => app(ns, uses, [...flows, ...more]),
    get deployment() { return get().deployment },
    get provider() {
      const chains = [...get().names.keys()], stray = chains.filter(c => nsOf(c.coord) !== ns).map(c => c.coord)
      if (stray.length) throw new Error(`not in ${ns}: ${stray.join(', ')}`)
      return Provider.define(ns, chains.map(c => c.implementation))
    },
    async deploy() {
      const { names, deployment } = get()
      const app = must(await Application.create(must(AppDeployment.assemble(deployment, registryOf([...names.keys()])))))
      const clients = uses.map(([k, b]) => [k, app.runtime('main').get(b.interface, { pod: names.get(b)! })])
      return { ...Object.fromEntries(clients), app } as never
    },
  }
}
