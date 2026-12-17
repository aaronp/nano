/** Keep commands in the bar and route the active dock and focused pod to Profile. */
import type { ProfileEl } from './components/profile-menu.ts'
import { html, render } from 'lit'
import type { Host } from './host.ts'
import { connected } from './lib/status.ts'
import { defineAppBar, type AppBarEl } from './components/app-bar.ts'
import { defineWorkspaceControls } from './components/workspace-controls.ts'
import { chosen, viewTags } from './dock/page-pods.ts'
import { requestBus } from './lib/bus.ts'

const value = (e: Event) => (e.target as HTMLElement & { value: string }).value

/** The shown page's default controls: its dock's, or none. */
function pageControls(route: Element | null): Element | null {
  const dock = route?.querySelector('workspace-dock')
  if (!dock) return null
  const el = document.createElement('nano-workspace-controls')
  el.setAttribute('dock', dock.id)
  return el
}

/** A pod's controls: its view and its implementation (those providing the same interfaces). */
function podControls(h: Host, pod: string) {
  const el = document.createElement('span')
  el.className = 'pod-controls'
  const swap = (coord: string) => {
    const d = h.data(), p = d.pods[pod]!, keeps = h.registry.implementation(coord)?.config?.check(p.config)
    return h.apply(connected({ ...d, pods: { ...d.pods, [pod]: { implementation: coord, eager: p.eager, ...(keeps && { config: p.config }) } } }, h.registry, [pod]))
  }
  const draw = () => {
    const d = h.data(), p = d.pods[pod]
    if (!p) return render(html``, el)
    const same = (a: readonly string[]) => [...a].sort().join()
    const mine = same(h.registry.implementation(p.implementation)?.provides.map(i => i.coord) ?? [])
    const impls = h.registry.manifest().implementations.filter(i => same(i.provides) === mine).map(i => i.coord)
    render(html`<b>${pod}</b>
      <small>View</small><nano-select label="View" .options=${viewTags(h, pod, p.implementation)} .value=${chosen(h, pod)}
        @change=${(e: Event) => { h.setHost({ views: { ...h.document().host?.views, [pod]: value(e) } }); void h.apply(h.data()) }}></nano-select>
      <small>Implementation</small><nano-select label="Change implementation" .options=${impls} .value=${p.implementation}
        @change=${(e: Event) => swap(value(e))}></nano-select>`, el)
  }
  draw()
  return { el, draw }
}

export function bootAppBar(h: Host) {
  defineAppBar()
  defineWorkspaceControls()
  const bar = document.querySelector<AppBarEl>('nano-app-bar')
  if (!bar) return
  const profile = document.querySelector<ProfileEl>('nano-profile')
  let active: ReturnType<typeof podControls> | undefined
  const show = (route: Element | null) => {
    const page = pageControls(route)
    active = undefined
    bar.show(page)
    if (profile) {
      profile.dock = page?.getAttribute('dock') ?? ''
      profile.focused = null
      profile.open = false
    }
  }
  requestBus(bar).subscribe('route:changed', m => {
    show(document.querySelector(`app-shell > app-route[path="${(m.payload as { path: string }).path}"]`))
  })
  show(document.querySelector('app-shell > app-route:not([hidden])'))
  if (!profile) return
  const pod = (name: string | undefined) => {
    active = name && h.data().pods[name] ? podControls(h, name) : undefined
    profile.focused = active?.el ?? null
  }
  h.app.listen(e => { if (e.type === 'applied') active?.draw() })
  document.addEventListener('dock:focus', e => pod((e as CustomEvent<{ instance: string } | null>).detail?.instance))
  document.addEventListener('nano-open', e => pod((e as CustomEvent<{ pod: string }>).detail.pod))
}
