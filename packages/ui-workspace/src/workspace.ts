/** Parent entry, built beside index.html. No UI, runtime or custom-element side effects in the parent. */
import type { AppDeployment, Provider } from '@pritzlaff/nano-core'
import type { HostDocument } from '@pritzlaff/nano-host'
import type { ViewMap } from '@pritzlaff/nano-ui'
import { workspaceNavigation } from './navigation.ts'
import type { Host } from './host.ts'

export type WorkspacePalette = {
  /** Palette filters. Tools use the same IDs as outline tool slots. */
  tools?: string[]
  implementations?: string[]
  reuseOnly?: string[]
}

export type WorkspaceConfig = WorkspacePalette & {
  title: string
  /** A deployment, or a nano.json URL relative to the embedding page. */
  app: AppDeployment | string
  outline?: { roots: string[]; pages: Record<string, {
    title?: string; children?: string[]; meta?: Record<string, unknown>; layout?: unknown
    slots: Record<string, { kind: 'tool'; tool: string } | { kind: 'pod'; pod: string } | { kind: 'select'; select: unknown }>
  }> }
  host?: HostDocument['host']
  home?: string
  accent?: string
  icons?: Record<string, string>
  /** Omit for an ephemeral workspace. Use a distinct key for each app, revision and account. */
  storageKey?: string
  profile?: { name: string; actions: { id: string; label: string }[] }
}
export type ViewRegistration = {
  app: Host['app']
  window: Window & typeof globalThis
  /** Evaluate a trusted view module in the frame, resolving its URL against the embedding document. */
  importModule(url: string | URL): Promise<unknown>
}
export type WorkspaceOptions = {
  /** Trusted code only. JSON configuration never carries callbacks. */
  providers?: Provider[]
  views?: ViewMap
  /** Awaited once per frame after the Application starts and before the first dock opens. */
  registerViews?(context: ViewRegistration): void | Promise<unknown>
  onAction?(id: string): void
  /** The URL of the built workspace index when this module is bundled elsewhere. */
  url?: string
}
export type Bridge = {
  config: WorkspaceConfig
  options: WorkspaceOptions
  started?: boolean
  initial: Awaited<ReturnType<typeof initialDocument>>
  ready(host: Host): void
  fail(error: unknown): void
}
export type WorkspaceFrame = HTMLIFrameElement & { nanoWorkspace?: Bridge }

export async function initialDocument(config: WorkspaceConfig, base: string) {
  let { app, outline, host } = config
  if (typeof app === 'string') {
    const response = await fetch(new URL(app, base))
    if (!response.ok) throw Error('Cannot load nano.json (' + response.status + ')')
    base = response.url
    const source = await response.json() as AppDeployment | { app: AppDeployment; outline?: WorkspaceConfig['outline']; host?: WorkspaceConfig['host'] }
    if ('app' in source) {
      app = source.app
      outline ??= source.outline
      host ??= source.host
    } else app = source
  }
  const resolve = (refs: Record<string, string>) =>
    Object.fromEntries(Object.entries(refs).map(([name, url]) => [name, new URL(url, base).href]))
  if (!app?.pods || !app.runtimes) throw Error('Expected pods and runtimes in nano.json')
  if (config.home && !outline?.pages[config.home]) throw Error('Unknown home page: ' + config.home)
  for (const [id, path] of Object.entries(config.icons ?? {})) {
    // The nav editor interpolates known icon names and SVG paths into its buttons.
    if (!/^[a-z][a-z0-9_-]*$/i.test(id) || !/^[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\s-]+$/.test(path))
      throw Error('Invalid workspace icon: ' + id)
  }
  return { app: { ...app, ...(app.modules && { modules: resolve(app.modules) }), ...(app.frames && { frames: resolve(app.frames) }) },
    outline, host }
}

/**
 * The frame owns its registry, routes, styles and listeners. The caller uses its one live Application.
 * Read navigation.pages() for current Outline destinations, then navigation.openPage(id).
 * For a pod whose implementation is registered in options.views, navigation.openPanel(pod)
 * opens or focuses it in the current dock. Pass 'side' or 'bottom' as the second argument
 * for a temporary view of the same pod. navigation.dismiss() closes the drawer.
 */
export async function mountWorkspace(parent: HTMLElement, config: WorkspaceConfig, options: WorkspaceOptions = {}) {
  const url = options.url ? new URL(options.url, document.baseURI) : new URL('./index.html', import.meta.url)
  if (url.origin !== location.origin) throw Error('The workspace must be served on the app origin')
  config = structuredClone(config)
  const initial = await initialDocument(config, document.baseURI)
  config.outline = initial.outline
  const frame: WorkspaceFrame = document.createElement('iframe')
  frame.title = config.title
  frame.style.cssText = 'display:block;border:0;width:100%;height:100%'
  url.hash = config.home ? '/p/' + config.home : ''
  frame.src = url.href
  const ready = new Promise<Host>((resolve, reject) => {
    frame.nanoWorkspace = { config, options, initial, ready: resolve, fail: reject }
    frame.onload = () => { if (!frame.nanoWorkspace?.started) reject(Error('Workspace did not start. Check the built workspace URL.')) }
    frame.onerror = () => reject(Error('Unable to load workspace'))
  })
  parent.append(frame)
  try {
    const host = await ready
    let closing: ReturnType<Host['app']['close']> | undefined
    async function shutdown() {
      // WebKit stops running the frame's pending work when it is detached.
      // Settle close in the parent realm before removing the frame.
      try { return await host.app.close() }
      finally {
        frame.remove()
        delete frame.nanoWorkspace
      }
    }
    const close = () => closing ??= shutdown()
    const navigation = workspaceNavigation(host, frame.contentWindow!, options.views ?? {})
    return { host, frame, navigation, close }
  } catch (error) { frame.remove(); throw error }
}
