// <nano-profile>: an avatar button (the user's initials) that opens a menu of the host's pages as links.
// Restored from @composable/shell's Profile (35f1675^) as a plain element with static entries (backlog item 4).
import { embedded } from '../embed.ts'
import { css, html, LitElement } from 'lit'
import { base } from '@pritzlaff/nano-elements'

export const HOST_ENTRIES = [{ label: 'Components', href: '#/components' }, { label: 'Settings', href: '#/settings' }, { label: 'Systems', href: '#/systems' }, { label: 'Themes', href: '#/themes' }, { label: 'Desk', href: '#/desk' }]
const profile = embedded?.config.profile
const USER = profile?.name ?? 'You'

/** Up to two capital letters from the name's words ('Ada Lovelace' is 'AL'); '?' for no name. */
const initials = (name: string): string =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => [...w][0]!.toUpperCase()).join('') || '?'

export class ProfileEl extends LitElement {
  static properties = { open: { state: true }, dock: {}, focused: { attribute: false }, section: { state: true } }
  static styles = [base, css`
    :host { display: inline-block; position: relative }
    button.avatar { width: 2rem; height: 2rem; padding: 0; border-radius: 50%; overflow: hidden; display: inline-flex; align-items: center; justify-content: center;
      background: var(--nano-surface-2, #222933); color: var(--nano-fg, #E6EAF0); border: 1px solid var(--nano-border, #2A303C); font-size: 0.8rem; cursor: pointer }
    button.avatar:focus-visible, a:focus-visible { outline: 2px solid var(--nano-accent, #8FB3FF); outline-offset: 2px }
    nav { position: absolute; right: 0; top: calc(100% + 4px); z-index: 10; color: var(--nano-fg); width: min(15rem, calc(100vw - 40px)); max-height: calc(100dvh - 80px); overflow: auto; box-shadow: 0 8px 24px #0002; display: flex; flex-direction: column; padding: 4px;
      background: var(--nano-surface, #131820); border: 1px solid var(--nano-border, #2A303C); border-radius: 8px }
    hr { border: 0; border-top: 1px solid var(--nano-border); margin: 5px 6px; align-self: stretch }
    .pod-controls { display: grid; gap: 6px; padding: 10px 6px; overflow-wrap: anywhere }
    .pod-controls small { margin-top: 4px }
    .pod-controls nano-select { min-width: 0 }
    .action:focus-visible { outline: 2px solid var(--nano-accent); outline-offset: -2px }
    .action[data-section] { display: flex; align-items: center; justify-content: space-between }
    .action.back { font-weight: 600 }
    nav[hidden] { display: none }
    button.action { background:none; border:none; text-align:left; font:inherit; cursor:pointer }
    button.action, a { padding: 6px 10px; border-radius: 6px; color: var(--nano-fg, #E6EAF0); text-decoration: none }
    button.action:hover, a:hover { background: var(--nano-surface-2, #222933) }`]
  declare open: boolean
  declare dock: string
  declare focused: Element | null
  declare section?: 'Layout' | 'Views'
  constructor() { super(); this.open = false }
  #outside = (e: Event) => { if (this.open && !e.composedPath().includes(this)) this.open = false }

  firstUpdated() {
    this.addEventListener('keydown', e => { if (e.key !== 'Escape' || !this.open || e.defaultPrevented) return
      if (this.section) this.#back()
      else this.#close(true) })
    this.addEventListener('focusout', e => { if (this.open && e.relatedTarget instanceof Node && !this.contains(e.relatedTarget)) this.open = false })   // null target: Safari/Firefox-mac don't focus links on click; outside clicks close via the document handler
  }
  connectedCallback() { super.connectedCallback(); document.addEventListener('click', this.#outside) }
  disconnectedCallback() { super.disconnectedCallback(); document.removeEventListener('click', this.#outside) }

  #close(refocus: boolean) { this.open = false; if (refocus) void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('button')?.focus()) }

  willUpdate() { if (!this.open) this.section = undefined }

  #back() {
    const previous = this.section
    this.section = undefined
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`[data-section="${previous}"]`)?.focus())
  }

  #menu() {
    if (this.section) return html`
      <button class="action back" aria-label="Back to profile" @click=${this.#back}>‹　${this.section}</button>
      <hr>
      <nano-workspace-controls dock=${this.dock} section=${this.section.toLowerCase()} @selected=${() => this.#close(true)}></nano-workspace-controls>
      ${this.section === 'Views' ? this.focused : null}`
    return html`${profile ? profile.actions.map(a => html`<button class="action" @click=${() => { this.#close(false); embedded?.options.onAction?.(a.id) }}>${a.label}</button>`)
      : HOST_ENTRIES.map(e => html`<a href=${e.href} @click=${() => this.#close(false)}>${e.label}</a>`)}
      ${this.dock ? html`<hr>${(['Layout', 'Views'] as const).map(section => html`
        <button class="action" data-section=${section} @click=${() => {
          this.section = section
          void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.back')?.focus())
        }}>${section}<span aria-hidden="true">›</span></button>`)}` : null}`
  }

  render() {
    return html`<button class="avatar" aria-controls="panel" aria-expanded=${this.open ? 'true' : 'false'} aria-label=${`Profile menu for ${USER}`}
        @click=${() => { this.open = !this.open }}>${initials(USER)}</button>
      <nav id="panel" aria-label="Profile" ?hidden=${!this.open}>${this.#menu()}</nav>`
  }
}
if (!customElements.get('nano-profile')) customElements.define('nano-profile', ProfileEl)
