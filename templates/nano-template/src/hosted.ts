// In a host: a component over the contract, given the host's `target` ({ app, runtime, pod }). The one place that knows
// a host's shape: it turns `target` into the typed clients the component takes (`calc`, and `history` if it has one).
import type { ViewTarget } from '@pritzlaff/nano-ui'
import { calculator } from './calculator.ts'
import { history } from './history.ts'
import type { CalcClient, HistoryClient } from './basic-calculator.ts'

type Takes = HTMLElement & { calc?: CalcClient; history?: HistoryClient }
/** `get`'s client, or undefined where it throws (no such pod, or a sandboxed frame reaching beyond its own). */
const one = <T>(get: () => T): T | undefined => { try { return get() } catch { return undefined } }

// #region hosted
export function hosted<T extends new (...args: any[]) => Takes>(Base: T): T {
  return class extends Base {
    #target?: ViewTarget
    get target() { return this.#target }
    set target(t: ViewTarget | undefined) {
      this.#target = t
      if (!t) return
      const at = t.app.runtime(t.runtime)
      this.calc = one(() => at.get(calculator.interface, { pod: t.pod }))   // this pod, if it is a calculator
      if ('history' in this) this.history = one(() => at.get(history.interface))   // the runtime's one History, if it can reach one
    }
  }
}
// #endregion hosted
