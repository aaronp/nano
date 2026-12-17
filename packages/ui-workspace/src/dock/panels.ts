/**
 * What each dock panel holds: its palette widget's content, and a pod's panel (a `pod` panel, or an implementation's)
 * the slot its state names, as its page opened it (dock/page-pods.ts; a panel from before panels named their slot: its
 * pod's name). A panel's state keeps its slot, so Reset and Restore reattach.
 *
 *   mountPanel(container, state, { doc, defs, bus, host, registry, send, pods })   // golden-layout's factory for a panel
 */
import type { ComponentContainer, ComponentItem, ContentItem, JsonValue } from 'golden-layout/dist/esm/index.js'
import type { WorkspacePalette } from '../workspace.ts'
import type { Host } from '../host.ts'
import { icon as explorerIcon } from '../icons.ts'
import { provideBus, type Bus } from '../lib/bus.ts'
import { panelContent, withMode } from '../lib/panel-content.ts'
import { panelState, readWidgetId, readWidgetMode, readWidgetName, shownInstance } from '../lib/dock-layout.ts'
import type { Def } from './palette.ts'
import { podPanel, type PagePods } from './page-pods.ts'

/**
 * A palette template per implementation the host can make (what composable.ts's catalog was): `data-implementation`
 * names it, `data-package` its provider unless it is nano.ui's. The dock makes a pod of it when such a panel opens.
 */
export function implementationTemplates(h: Host, doc: Document, palette: WorkspacePalette = {}): HTMLTemplateElement[] {
  const allowed = (coord: string) => palette.implementations?.includes(coord) ?? true
  return h.registry.manifest().providers.filter(p => p.coord !== 'workspace.host').flatMap(p => p.implementations.filter(allowed).map(coord => {
    const t = doc.createElement('template')
    t.dataset['widget'] = coord.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    t.dataset['title'] = coord.slice(coord.indexOf('/') + 1)
    t.dataset['catalog'] = ''
    t.dataset['implementation'] = coord
    if (palette.reuseOnly?.includes(coord)) t.dataset.reuseOnly = ''
    if (p.coord !== 'nano.ui') { t.dataset['package'] = p.coord; t.dataset['packageUrl'] = h.data().modules?.[p.coord] ?? '' }
    return t
  }))
}

// Keep Golden Layout's click handlers and changing maximise/restore title.
export function panelControls(parent: HTMLElement): HTMLButtonElement {
  for (const control of parent.querySelectorAll<HTMLElement>('.lm_maximise, .lm_close')) {
    control.setAttribute('role', 'button')
    control.tabIndex = 0
    control.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      if (!e.repeat) control.click()
    })
  }
  const button = parent.ownerDocument.createElement('button')
  button.type = 'button'
  button.className = 'dock-split'
  button.title = 'Add a panel'
  button.setAttribute('aria-label', button.title)
  parent.prepend(button)
  return button
}

type Mounting = { doc: Document; defs: ReadonlyMap<string, Def>; bus: Bus; host?: Host; registry?: unknown; pods?: PagePods; send(topic: string, payload: unknown): void }

/** Fills a dock panel with its palette widget (state names it): the template's content, a pod's view, or a new pod of
 * an implementation; the panel's state then names the instance it shows, so Reset and Restore reattach. */
export function mountPanel(container: ComponentContainer, state: JsonValue | undefined, { doc, defs, bus, host: h, registry, pods, send }: Mounting) {
  const id = readWidgetId(state)
  const def = defs.get(id)
  if (!def) throw new Error(`layout refers to unknown workspace widget "${id}"`)
  container.element.classList.add('dock-panel')
  if (def.template.hasAttribute('data-flush')) container.element.classList.add('flush')
  /* golden-layout may build a panel inside its drag proxy (in document.body), so each panel provides the bus itself */
  provideBus(container.element, bus)
  // upgraded at once, with placed elements in the dock's system (if it has one)
  const name = readWidgetName(state), given = (state as { slot?: unknown })['slot'], slot = typeof given === 'string' && given ? given : undefined
  // the saved mode (BACKLOG(2): an instance's own `nano/deploy` label is gone with the registry)
  const mode = readWidgetMode(state)
  const content = withMode(panelContent(doc, def.template, registry), id, mode, name)
  // a pod's or an implementation's panel shows its pod by name: kept in its state even with no host yet to show it
  const impl = def.template.dataset['implementation']
  const shown = (id === 'pod' || impl ? { name } : content.firstElementChild) as (Element & { model?: unknown }) | null
  if (name && id !== 'pod' && !impl) (shown as Element | null)?.setAttribute('name', name)   // before it connects, so it attaches to that instance
  container.element.append(content)
  if (h) for (const el of container.element.querySelectorAll<HTMLElement & { target?: unknown; icon?: unknown }>('nano-explorer, nano-wiring')) {
    if (el.localName === 'nano-explorer') el.icon = explorerIcon
    el.target = { app: h.app, registry: h.registry, get calls() { return h.calls() } }
  }
  if (h && pods && id === 'pod' && (slot ?? name)) container.on('destroy', podPanel(container.element, (slot ?? name)!, h, pods))
  // an implementation's panel shows the slot it names; unnamed (picks deploy first), it deploys a pod in main (host.deploy) and its slot
  if (h && impl) {
    let stop = () => {}, gone = false, pod = name, at = slot ?? name
    const show = (s: string) => { at = s; if (!gone && pods) stop = podPanel(container.element, s, h, pods) }
    if (at) show(at)
    else void h.deploy(impl, 'main').then((r) => { const p = r.ok ? r.value.name : undefined, s = p && pods?.add(h.data(), 'main', p); pod = p; if (s) { show(s); if (!gone) container.emit('stateChanged') } })
    container.stateRequestEvent = () => ({ widget: id, ...(pod && { name: pod }), ...(at && { slot: at }) })
    container.on('destroy', () => { gone = true; stop() })
    return send('dock:opened', { widget: id })
  }
  for (const type of ['pointerdown', 'focusin']) container.element.addEventListener(type, () => container.focus())
  // saved layouts name the instance each panel shows, so Reset and Restore reattach instead of making new ones
  container.stateRequestEvent = () => ({ ...panelState(id, shown), ...(slot && { slot }) })
  send('dock:opened', { widget: id })
}

/** The pod a `pod` panel, or an implementation's, shows. */
function podOf(item: ComponentItem, defs: ReadonlyMap<string, Def>): string | undefined {
  const state = item.container.stateRequestEvent?.() ?? item.container.initialState, def = defs.get(readWidgetId(state))
  return def && (def.id === 'pod' || def.template.dataset['implementation']) ? readWidgetName(state) : undefined
}
/** The instance a panel shows: its pod, else its placed element's instance, if any. */
export const shows = (item: ComponentItem, defs: ReadonlyMap<string, Def>) => podOf(item, defs) ?? shownInstance(item.container.element.firstElementChild as never)
/** The panel under `item` showing `pod`, if any. */
export const panelOf = (item: ContentItem | undefined, pod: string, defs: ReadonlyMap<string, Def>): ComponentItem | undefined => !item ? undefined
  : item.isComponent ? (podOf(item as ComponentItem, defs) === pod ? item as ComponentItem : undefined)
  : item.contentItems.map(i => panelOf(i, pod, defs)).find(Boolean)
/** The picker's pods of an implementation in a runtime, each running or not (a runtime that is gone: none). */
export const podsIn = (h: Host) => (implementation: string, runtime: string) => (h.data().runtimes[runtime]?.pods ?? []).filter((p) => h.data().pods[p]?.implementation === implementation)
  .map((name) => { const s = h.app.runtime(runtime).status(name); return { name, running: s.ok && s.value === 'running' }; });
