/**
 * How `Nano` places chains: one lazy pod per chain object reached through `.use`, named by the key it is first given
 * (the roots' keys first, then depth-first `.use` keys); a call edge per `.use`; a `Provider` per namespace.
 *
 *   place({ desk })                          // Map: desk → 'desk', calculator → 'calculator', history → 'history'
 *   deploymentOf(place({ desk }))            // { pods, runtimes: { main: { pods, subscriptions: call edges } } }
 */
import type { TSchema } from 'typebox'
import { Application } from './application/index.ts'
import { AppDeployment } from './deployment.ts'
import { Pod } from './pod.ts'
import { Provider } from './provider.ts'
import { Registry } from './registry.ts'
import type { NanoResult } from './result.ts'
import type { AnyNano } from './nano.ts'

/** What a chain keeps beside its public type: its coordinate, its uses by role, its config (and the value `.deploy()` places it with). */
export type Inner = AnyNano & { readonly coord: string; readonly uses: readonly (readonly [string, Inner])[]; readonly cfg?: { schema: TSchema; value: unknown } }

/** `acme.calc.History` → `history`: a chain's implementation name, and a bare `.deploy()` root's pod name. */
export const nameOf = (coord: string) => { const n = coord.slice(coord.lastIndexOf('.') + 1); return n[0]!.toLowerCase() + n.slice(1) }
export const nsOf = (coord: string) => coord.slice(0, coord.lastIndexOf('.'))
export const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(`${r.fail.type}: ${r.fail.reason}`); return r.value }

/** Each chain reached from `roots`, once, with its pod name; two different chains under one name are refused. */
export function place(roots: Record<string, Inner>): Map<Inner, string> {
  const names = new Map<Inner, string>(), taken = new Map<string, Inner>()
  const claim = (name: string, b: Inner) => {
    const prior = taken.get(name)
    if (prior && prior !== b) throw new Error(`two chains named ${name}`)
    if (names.has(b)) return false
    names.set(b, name); taken.set(name, b); return true
  }
  const visit = (b: Inner) => { for (const [k, u] of b.uses) if (claim(k, u)) visit(u) }
  for (const [k, b] of Object.entries(roots)) claim(k, b)
  for (const b of Object.values(roots)) visit(b)
  return names
}

/** One runtime `main`: a lazy pod per placed chain (with its config), a call edge per `.use`. */
export const deploymentOf = (names: Map<Inner, string>): AppDeployment => ({
  pods: Object.fromEntries([...names].map(([b, n]) => [n, Pod.lazy(b.implementation, b.cfg && { config: b.cfg.value })])),
  runtimes: { main: {
    pods: [...names.values()],
    subscriptions: [...names].flatMap(([b, n]) => b.uses.map(([, u]) => ({ kind: 'call' as const, from: n, to: names.get(u)! }))),
  } },
})

/** A registry of one `Provider` per namespace of `chains`. */
export function registryOf(chains: Inner[]): Registry {
  const registry = Registry.create()
  for (const [ns, bs] of Map.groupBy(chains, b => nsOf(b.coord))) must(registry.add(Provider.define(ns, bs.map(b => b.implementation))))
  return registry
}

/** A chain's `.deploy()`: the root under its own name, its client with the `Application` as `app`. */
export async function deploy(root: Inner) {
  const names = place({ [nameOf(root.coord)]: root })
  const app = must(await Application.create(must(AppDeployment.assemble(deploymentOf(names), registryOf([...names.keys()])))))
  // ponytail: `app` sits beside the ops; an op named `app` would be shadowed. Return `{ client, app }` if that bites.
  return Object.assign(Object.create(app.runtime('main').get(root.interface) as object), { app })
}
