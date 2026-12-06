// Underneath 12: the calculator saves to whichever History its call edge names; the deployment chooses, not the code.
import { Type, type Static } from 'typebox'
import { AppDeployment, Application, Nano, Pod, Provider, Registry, type NanoResult } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })
const text = (c: Static<typeof Calculated>) => `${c.a} ${c.op} ${c.b} = ${c.result}`

// #region chains
const history = Nano.create('acme.calc.History')
  .state(() => [] as Static<typeof Calculated>[])
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state)

const calculator = Nano.create('acme.calc.Calculator')
  .use({ history })                                     // a role: some pod providing History, named by a call edge
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { deps }) => {
    const done = { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
    await deps.history.save(done)
    return done
  })
// #endregion chains

// #region logged
/** A second History: the same contract, another implementation, by the builder (a chain's is always <ns>/<name>). */
const logged = (log: (line: string) => void) => history.interface.impl('acme.calc/logged').make(() => {
  const saved: Static<typeof Calculated>[] = []
  return { async save(c) { log(`saved ${text(c)}`); saved.push(c) }, async load() { return saved } }
})
// #endregion logged

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

export async function main(log: (line: string) => void) {
  const registry = Registry.create(), loud = logged(log)
  must(registry.add(Provider.define('acme.calc', [calculator.implementation, history.implementation, loud])))
  for (const to of ['history', 'logged']) {
    // #region deployment
    const deployment: AppDeployment = {
      pods: { calculator: Pod.lazy(calculator.implementation), history: Pod.lazy(history.implementation), logged: Pod.lazy(loud) },
      runtimes: { main: { pods: ['calculator', 'history', 'logged'], subscriptions: [{ kind: 'call', from: 'calculator', to }] } },
    }
    // #endregion deployment
    const app = must(await Application.create(must(AppDeployment.assemble(deployment, registry))))
    // #region use
    const main = app.runtime('main')
    await main.get(calculator.interface).calculate({ a: 2, op: '+', b: 3 })
    await main.get(calculator.interface).calculate({ a: 6, op: '*', b: 7 })
    log(`${to}: ${(await main.get(history.interface, { pod: to }).load()).map(text).join(', ')}`)
    // #endregion use
    await app.close()
  }
}
