// Parent-side API for an embedded workspace. Read the live Outline on every
// request, including nested pages and edits made after the frame was mounted.
type Page = {
  title?: string
  children?: readonly string[]
  slots: Record<string, { kind: 'pod'; pod: { pod: string } } | { kind: 'tool' | 'select' }>
}
type Host = {
  outline: { document(): { doc: { roots: readonly string[]; pages: Record<string, Page> } } }
  app: unknown
  registry: unknown
  data(): {
    pods: Record<string, { implementation: string }>
    runtimes: Record<string, { pods: readonly string[] }>
  }
}
type Dock = HTMLElement & { openPod(pod: string, runtime: string): void }

export function workspaceNavigation(host: Host, frame: Window, views: Readonly<Record<string, string | readonly string[]>>) {
  const doc = frame.document
  const pages = () => {
    const outline = host.outline.document().doc
    const list: { id: string; title: string; pod: string }[] = []
    function visit(id: string) {
      const entry = outline.pages[id]!
      const slots = Object.values(entry.slots)
      const main = entry.slots.main ?? (slots.length === 1 ? slots[0] : undefined)
      list.push({ id, title: entry.title || id, pod: main?.kind === 'pod' ? main.pod.pod : '' })
      entry.children?.forEach(visit)
    }
    outline.roots.forEach(visit)
    return list
  }
  const route = (id: string) => '/p/' + id
  const current = () => pages().find(p => '#' + route(p.id) === frame.location.hash)?.id
  let drawer: HTMLDialogElement | undefined
  function dismiss() {
    drawer?.close()
    drawer?.remove()
    drawer = undefined
  }
  frame.addEventListener('hashchange', dismiss)
  function openPage(id: string) {
    if (!pages().some(p => p.id === id)) throw Error('Unknown workspace page')
    dismiss()
    frame.location.hash = route(id)
  }
  function openPanel(pod: string, placement: 'panel' | 'side' | 'bottom' = 'panel') {
    const { pods, runtimes } = host.data()
    const runtime = Object.keys(runtimes).find(id => runtimes[id]!.pods.includes(pod))
    const impl = pods[pod]?.implementation
    // Only the embedding application's explicitly registered views are trusted
    // for direct rendering. Never accept an element tag or URL from a caller.
    if (!runtime || !impl || !Object.hasOwn(views, impl)) throw Error('Unavailable workspace panel')
    const tags = views[impl]!
    const tag = typeof tags === 'string' ? tags : tags[0]
    if (!tag) throw Error('Missing panel view')
    if (placement === 'panel') {
      const id = current()
      const dock = id && Array.from(doc.querySelectorAll<Dock>('workspace-dock'))
        .find(d => d.closest('app-route')?.getAttribute('path') === route(id))
      if (!dock || !dock.querySelector('.dock-area')) throw Error('No active workspace dock')
      dismiss()
      dock.openPod(pod, runtime)
      return
    }
    if (placement !== 'side' && placement !== 'bottom') throw Error('Unknown panel placement')
    dismiss()
    const dialog = drawer = doc.createElement('dialog')
    dialog.setAttribute('aria-label', pod)
    dialog.style.cssText = 'padding:0;border:0;background:Canvas;color:CanvasText;overscroll-behavior:contain;' +
      (placement === 'side' ? 'margin:0 0 0 auto;width:min(28rem,100%);height:100%;max-height:100%;max-width:100%' :
        'margin:auto 0 0;width:100%;max-width:100%;max-height:70%;min-height:30%')
    const close = doc.createElement('button')
    close.textContent = 'Close'
    close.style.cssText = 'display:block;margin:12px 12px 0 auto'
    close.onclick = dismiss
    dialog.onclose = () => { if (drawer === dialog) dismiss() }
    const view = doc.createElement(tag)
    Object.assign(view, { target: { app: host.app, registry: host.registry, runtime, pod } })
    dialog.append(close, view)
    doc.body.append(dialog)
    dialog.showModal()
  }
  return { pages, current, openPage, openPanel, dismiss }
}
