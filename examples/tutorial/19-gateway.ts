// Underneath 19: two runtimes share one pod, the history, placed in both: their app gateway, and the only thing they share.
import { Type, type Static } from 'typebox'
import { AppDeployment, Application, Nano, Pod, Provider, Registry, port, type Fail, type NanoResult } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })
const calculatorChain = Nano.create('acme.calc.Calculator')
  .emit('calculated', Calculated)
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { publish }) => {
    if (op === '/' && b === 0) throw invalid('division by zero')
    const done = { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
    await publish('calculated', done)
    return done
  })
const historyChain = Nano.create('acme.calc.History')
  .state(() => [] as Static<typeof Calculated>[])
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state)
const calculator = calculatorChain.implementation, Calculator = calculatorChain.interface
const history = historyChain.implementation, History = historyChain.interface
// #region report
const reportChain = Nano.create('acme.calc.Report')
  .use({ history: historyChain })
  .action('summary', Type.Null(), Type.String(), async (_, { deps }) => {
    const all = await deps.history.load()
    return `${all.length} calculations, total ${all.reduce((t, c) => t + c.result, 0)}`
  })
const report = reportChain.implementation, Report = reportChain.interface
// #endregion report

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

export async function main(log: (line: string) => void) {
  const registry = Registry.create()
  must(registry.add(Provider.define('acme.calc', [calculator, history, report])))
  // #region deployment
  const deployment: AppDeployment = {
    pods: { calculator: Pod.lazy(calculator), history: Pod.lazy(history), report: Pod.lazy(report) },
    runtimes: {
      front: { pods: ['calculator', 'history'], subscriptions: [{
        kind: 'pipe', from: 'calculator', source: port(Calculator, Calculator.ops.calculated), to: 'history', target: port(History, History.ops.save),
      }] },
      back: { pods: ['history', 'report'], subscriptions: [{ kind: 'call', from: 'report', to: 'history' }] },
    },
  }
  // #endregion deployment
  const app = must(await Application.create(must(AppDeployment.assemble(deployment, registry))))
  app.listen(e => { if (e.type === 'built') log(`built ${e.pod}`) })
  // #region use
  const front = app.runtime('front'), back = app.runtime('back')
  await front.get(Calculator).calculate({ a: 2, op: '+', b: 3 })
  await front.get(Calculator).calculate({ a: 6, op: '*', b: 7 })
  log(await back.get(Report).summary())
  // #endregion use
  // #region apart
  const found = back.resolve(Calculator)
  log(found.ok ? `found ${found.pod}` : found.fail.reason)
  await app.close()
  const reaching = { ...deployment.runtimes.back!, subscriptions: [{ kind: 'call' as const, from: 'report', to: 'calculator' }] }
  const refused = AppDeployment.assemble({ ...deployment, runtimes: { ...deployment.runtimes, back: reaching } }, registry)
  if (!refused.ok) log(refused.fail.reason)
  // #endregion apart
}
