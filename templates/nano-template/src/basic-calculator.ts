// <nano-calculator>'s face: two numbers, an operator, `=`, the result and the history. It knows only the contract:
// `calc` (and, if there is one, `history`) are typed clients, from `calculator.deploy()`, a host (see hosted.ts) or a test.
import { LitElement, html } from 'lit'
import type { Static } from 'typebox'
import type { Interface } from '@pritzlaff/nano-core'
import { base, kit } from '@pritzlaff/nano-elements'
import type { calculator } from './calculator.ts'
import type { history } from './history.ts'
import type { Calculated } from './schemas.ts'

export type CalcClient = Interface.Type<typeof calculator.interface>
export type HistoryClient = Interface.Type<typeof history.interface>
type Entry = Static<typeof Calculated>
const OPS = ['+', '-', '*', '/'] as const

/** A failure's reason: a nano `Fail` carried by the Error, else its message. */
export const reason = (e: unknown) => (e as { fail?: { reason: string } }).fail?.reason ?? (e instanceof Error ? e.message : String(e))

export class BasicCalculator extends LitElement {
  static properties = {
    calc: { attribute: false }, history: { attribute: false },
    a: { state: true }, op: { state: true }, b: { state: true }, result: { state: true }, error: { state: true }, saved: { state: true },
  }
  static styles = [base, kit]
  declare calc?: CalcClient
  declare history?: HistoryClient
  declare a: string
  declare op: Entry['op']
  declare b: string
  declare result?: number
  declare error?: string
  declare saved: Entry[]
  constructor() { super(); this.a = this.b = ''; this.op = '+'; this.saved = [] }

  private iter?: AsyncIterator<unknown>
  connectedCallback() { super.connectedCallback(); if (this.calc && !this.iter) void this.listen() }
  disconnectedCallback() { super.disconnectedCallback(); this.end() }
  willUpdate(changed: Map<string, unknown>) { if (changed.has('calc') || changed.has('history')) void this.listen() }
  private end() { void this.iter?.return?.(); this.iter = undefined }

  // #region calculator-listen
  /** Each `calculated`, from this view or anyone else, reads the history again. */
  private async listen() {
    this.end()
    if (!this.calc || !this.isConnected) return
    void this.load()
    const it = this.iter = this.calc.calculated()[Symbol.asyncIterator]()
    try { while (!(await it.next()).done && this.iter === it) await this.load() } catch { /* the pod is gone */ }
  }
  // #endregion calculator-listen
  private async load() {
    try { this.saved = this.history ? await this.history.load() : [] } catch { this.saved = [] }
  }
  private async equals() {
    if (!this.calc) return
    try { this.result = (await this.calc.calculate({ a: Number(this.a), op: this.op, b: Number(this.b) })).result; this.error = undefined }
    catch (e) { this.result = undefined; this.error = reason(e) }
  }
  // #region calculator-view
  render() {
    const enter = (e: KeyboardEvent) => { if (e.key === 'Enter') void this.equals() }
    return html`<div class="row">
        <input class="input" type="number" aria-label="a" .value=${this.a} @input=${(e: Event) => { this.a = (e.target as HTMLInputElement).value }} @keydown=${enter}>
        <select class="input" aria-label="operator" .value=${this.op} @change=${(e: Event) => { this.op = (e.target as HTMLSelectElement).value as Entry['op'] }}>
          ${OPS.map(o => html`<option value=${o} ?selected=${o === this.op}>${o}</option>`)}</select>
        <input class="input" type="number" aria-label="b" .value=${this.b} @input=${(e: Event) => { this.b = (e.target as HTMLInputElement).value }} @keydown=${enter}>
        <button class="btn" aria-label="equals" @click=${() => this.equals()}>=</button>
        <output class="badge accent" aria-label="result">${this.result ?? ''}</output></div>
      ${this.error ? html`<p class="alert bad" role="alert">${this.error}</p>` : ''}
      <ol aria-label="history">${this.saved.map(s => html`<li>${s.a} ${s.op} ${s.b} = ${s.result}</li>`)}</ol>`
  }
  // #endregion calculator-view
}
