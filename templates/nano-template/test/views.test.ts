import { describe, expect, test } from 'bun:test'
import type { ViewTarget } from '@pritzlaff/nano-ui'
import { must, open } from './app.ts'
import { calculator } from '../src/calculator.ts'
import { history } from '../src/history.ts'

type El = HTMLElement & { target: ViewTarget; updateComplete: Promise<unknown> }
const mount = async (tag: string, t: ViewTarget) => {
  const el = document.createElement(tag) as El
  el.target = t
  document.body.append(el)
  await el.updateComplete
  return el
}
const mountWith = async (tag: string, props: object) => {
  const el = Object.assign(document.createElement(tag), props) as unknown as El
  document.body.append(el)
  await el.updateComplete
  return el
}
const click = (el: El, label: string) => el.shadowRoot!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click()
const silent = () => ({ [Symbol.asyncIterator]() { return { next: () => new Promise<IteratorResult<never>>(() => {}), async return() { return { done: true as const, value: undefined } } } } })
/** A plain object standing in for the calculator: `fn` gives each result; it records every input. */
const fake = (fn: (x: { a: number; op: string; b: number }) => number) => {
  const calls: { a: number; op: string; b: number }[] = []
  const answer = async (x: { a: number; op: '+' | '-' | '*' | '/'; b: number }) => { calls.push(x); return { ...x, result: fn(x) } }
  return { calls, calculate: answer, evaluate: answer, calculated: silent }
}
const settle = async (el: El) => { for (let i = 0; i < 5; i++) { await Bun.sleep(5); await el.updateComplete } }
const type = (el: El, label: string, value: string) => {
  const input = el.shadowRoot!.querySelector<HTMLInputElement | HTMLSelectElement>(`[aria-label="${label}"]`)!
  input.value = value
  input.dispatchEvent(new Event('input'))
  input.dispatchEvent(new Event('change'))
}

describe('<nano-calculator>', () => {
  test('type 2 and 3, choose +, click =: the result is 5, and the history lists it', async () => {
    const { app, registry } = await open()
    const el = await mount('nano-calculator', { app, registry, runtime: 'main', pod: 'calculator' })
    type(el, 'a', '2'); type(el, 'operator', '+'); type(el, 'b', '3')
    el.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="equals"]')!.click()
    await settle(el)
    expect(el.shadowRoot!.querySelector('output')!.textContent).toBe('5')
    expect([...el.shadowRoot!.querySelectorAll('li')].map(li => li.textContent)).toEqual(['2 + 3 = 5'])
  })

  test('a division by zero shows its reason; the history lists what is saved elsewhere too', async () => {
    const { app, registry } = await open()
    const el = await mount('nano-calculator', { app, registry, runtime: 'main', pod: 'calculator' })
    type(el, 'a', '1'); type(el, 'operator', '/'); type(el, 'b', '0')
    el.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="equals"]')!.click()
    await settle(el)
    expect(el.shadowRoot!.querySelector('[role="alert"]')!.textContent).toContain('division by zero')
    must(await app.call('main', 'calculator').calculate({ a: 4, op: '*', b: 2 }))   // not from the view: heard as calculated
    await settle(el)
    expect([...el.shadowRoot!.querySelectorAll('li')].map(li => li.textContent)).toEqual(['4 * 2 = 8'])
  })
})

describe('<nano-calculator> over the contract alone', () => {
  test('a plain object, no app, no history: = shows the result, the history list is empty', async () => {
    // #region in-a-test
    const calc = fake(() => 5)
    const el = await mountWith('nano-calculator', { calc })
    // #endregion in-a-test
    type(el, 'a', '2'); type(el, 'operator', '+'); type(el, 'b', '3'); click(el, 'equals')
    await settle(el)
    expect(el.shadowRoot!.querySelector('output')!.textContent).toBe('5')
    expect(el.shadowRoot!.querySelectorAll('li').length).toBe(0)
    expect(calc.calls).toEqual([{ a: 2, op: '+', b: 3 }])
  })

  test('on its own page: calc is what calculator.deploy() gives', async () => {
    // #region own-page
    const app = await calculator.deploy()
    const el = await mountWith('nano-calculator', { calc: app })
    // #endregion own-page
    type(el, 'a', '6'); type(el, 'operator', '*'); type(el, 'b', '7'); click(el, 'equals')
    await settle(el)
    expect(el.shadowRoot!.querySelector('output')!.textContent).toBe('42')
    await app.app.close()
  })

  test('removed from the page, it stops listening to calculated', async () => {
    let ended = false
    const calc = { ...fake(() => 0), calculated: () => ({ [Symbol.asyncIterator]() { return { next: () => new Promise<IteratorResult<never>>(() => {}), async return() { ended = true; return { done: true as const, value: undefined } } } } }) }
    const el = await mountWith('nano-calculator', { calc })
    await settle(el)
    el.remove()
    expect(ended).toBe(true)
  })
})

test('in a host whose runtime has no History (get throws, as in a sandboxed frame): it still shows and calculates', async () => {
  const calc = fake(() => 5)
  const none = () => { throw Object.assign(new Error('not-found'), { fail: { type: 'not-found', reason: 'no History' } }) }
  const app = { runtime: () => ({ get: (_: unknown, where?: { pod?: string }) => where?.pod === 'calculator' ? calc : none() }) }
  const el = await mount('nano-calculator', { app, runtime: 'main', pod: 'calculator' } as never)
  type(el, 'a', '2'); type(el, 'operator', '+'); type(el, 'b', '3'); click(el, 'equals')
  await settle(el)
  expect(el.shadowRoot!.querySelector('output')!.textContent).toBe('5')
  expect(el.shadowRoot!.querySelectorAll('li').length).toBe(0)
})

test('in a host whose pod has no Calculator: it shows, empty, and nothing throws', async () => {
  const none = () => { throw Object.assign(new Error('not-found'), { fail: { type: 'not-found', reason: 'no Calculator' } }) }
  const el = await mount('nano-graph-calculator', { app: { runtime: () => ({ get: none }) }, runtime: 'main', pod: 'log' } as never)
  expect(el.shadowRoot!.querySelector('svg[aria-label="graph"]')).not.toBeNull()
})

describe('<nano-graph-calculator>', () => {
  test('y = x * 2: 21 calls for x = -10…10, one line of 21 points', async () => {
    const calc = fake(({ a, b }) => a * b)
    const el = await mountWith('nano-graph-calculator', { calc })
    type(el, 'operator', '*'); type(el, 'b', '2')
    await settle(el)
    expect(calc.calls.filter(c => c.op === '*' && c.b === 2).map(c => c.a)).toEqual([...Array(21)].map((_, i) => i - 10))
    const points = el.shadowRoot!.querySelector('svg[aria-label="graph"] polyline')!.getAttribute('points')!.trim().split(/\s+/)
    expect(points.length).toBe(21)
    expect(el.shadowRoot!.querySelector('[role="alert"]')).toBeNull()
  })

  test('/ 0 fails at every point: the reason in an alert, no line, no NaN', async () => {
    const fails = async () => { throw Object.assign(new Error('division by zero'), { fail: { type: 'invalid-input', reason: 'division by zero' } }) }
    const calc = { calls: [], calculate: fails, evaluate: fails, calculated: silent }
    const el = await mountWith('nano-graph-calculator', { calc })
    type(el, 'operator', '/'); type(el, 'b', '0')
    await settle(el)
    expect(el.shadowRoot!.querySelector('[role="alert"]')!.textContent).toContain('division by zero')
    expect(el.shadowRoot!.querySelector('polyline')).toBeNull()
    expect(el.shadowRoot!.innerHTML).not.toContain('NaN')
  })

  test('in a host: target gives it the calculator pod; plotting saves nothing to the history', async () => {
    const { app, registry } = await open()
    const el = await mount('nano-graph-calculator', { app, registry, runtime: 'main', pod: 'calculator' })
    type(el, 'operator', '+'); type(el, 'b', '1')
    await settle(el)
    expect(el.shadowRoot!.querySelector('polyline')!.getAttribute('points')!.trim().split(/\s+/).length).toBe(21)
    expect(await app.runtime('main').get(history.interface).load()).toEqual([])
  })
})

test('the module offers both views for the calculator, the basic one first', async () => {
  const { views } = await import('../src/index.ts')
  expect(views['acme.template/calculator']).toEqual(['nano-calculator', 'nano-graph-calculator'])
})
