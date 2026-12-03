// <nano-graph-calculator>'s face: plots y = x op b for x = -10…10, one `evaluate` per point (nothing saved), in the host's theme
// (the --nano-* tokens). The same contract as <nano-calculator>: `calc` is a typed client, wherever it comes from.
import { LitElement, css, html, svg } from 'lit'
import { base, kit, t, tv } from '@pritzlaff/nano-elements'
import { reason, type CalcClient } from './basic-calculator.ts'

const XS = [...Array(21)].map((_, i) => i - 10)
const OPS = ['+', '-', '*', '/'] as const
type Op = typeof OPS[number]
const W = 200, H = 120

export class GraphCalculator extends LitElement {
  static properties = { calc: { attribute: false }, op: { state: true }, b: { state: true }, points: { state: true }, error: { state: true } }
  static styles = [base, kit, css`svg { width: 100%; max-width: 480px; background: ${t('surface')}; border-radius: ${t('radius')} }`]
  declare calc?: CalcClient
  declare op: Op
  declare b: string
  declare points: [number, number][]
  declare error?: string
  constructor() { super(); this.op = '+'; this.b = '1'; this.points = [] }

  private run = 0
  willUpdate(changed: Map<string, unknown>) { if (changed.has('calc') || changed.has('op') || changed.has('b')) void this.plot() }

  // #region graph-plot
  /** Every point at once; a later plot wins over one still in flight. Failed points are skipped. */
  private async plot() {
    const calc = this.calc, run = ++this.run, op = this.op, b = Number(this.b)
    if (!calc) return
    const got = await Promise.all(XS.map(a => calc.evaluate({ a, op, b }).then(r => [a, r.result] as [number, number], (e: unknown) => e)))
    if (run !== this.run) return
    const ok = got.filter((g): g is [number, number] => Array.isArray(g) && Number.isFinite(g[1]))
    this.points = ok
    this.error = ok.length ? undefined : reason(got.find(g => !Array.isArray(g)) ?? 'no points')
  }
  // #endregion graph-plot

  private line() {
    const top = Math.max(1, ...this.points.map(([, y]) => Math.abs(y)))
    const at = ([x, y]: [number, number]) => `${((x + 10) / 20) * W},${H / 2 - (y / top) * (H / 2 - 4)}`
    return svg`<polyline points=${this.points.map(at).join(' ')} fill="none" stroke=${tv('accent')} stroke-width="2"/>`
  }
  render() {
    return html`<div class="row">
        <span>y = x</span>
        <select class="input" aria-label="operator" .value=${this.op} @change=${(e: Event) => { this.op = (e.target as HTMLSelectElement).value as Op }}>
          ${OPS.map(o => html`<option value=${o} ?selected=${o === this.op}>${o}</option>`)}</select>
        <input class="input" type="number" aria-label="b" .value=${this.b} @input=${(e: Event) => { this.b = (e.target as HTMLInputElement).value }}></div>
      ${this.error ? html`<p class="alert bad" role="alert">${this.error}</p>` : ''}
      <svg aria-label="graph" viewBox="0 0 ${W} ${H}">
        <line x1="0" y1=${H / 2} x2=${W} y2=${H / 2} stroke=${tv('border')}/><line x1=${W / 2} y1="0" x2=${W / 2} y2=${H} stroke=${tv('border')}/>
        ${this.points.length ? this.line() : ''}
      </svg>`
  }
}
