import type { WorkspaceFrame } from './workspace.ts'
import { ICONS } from './lib/icons.ts'
import { toolOf } from './lib/tools.ts'

export const embedded = typeof window === 'undefined' ? undefined : (window.frameElement as WorkspaceFrame | null)?.nanoWorkspace

/** Apply the shell defaults before the custom elements upgrade. */
export function configure() {
  if (!embedded) return
  embedded.started = true
  const failed = (event: ErrorEvent) => embedded.fail(Error(event.message))
  window.addEventListener('error', failed)
  const ready = embedded.ready
  embedded.ready = host => {
    window.removeEventListener('error', failed)
    ready(host)
  }
  const { config } = embedded
  document.title = config.title
  document.querySelector('[slot=title]')!.textContent = config.title
  document.querySelector('.drawer-foot span')!.textContent = config.title
  document.querySelector('nano-file-menu')?.remove()
  Object.assign(ICONS, config.icons)
  const dock = document.querySelector('#workspace')!
  dock.setAttribute('open', '')
  const first = config.outline?.roots[0]
  if (first) dock.closest('app-route')!.setAttribute('path', '/p/' + first)
  for (const t of dock.querySelectorAll<HTMLTemplateElement>('template[data-widget]')) {
    if (config.tools && !config.tools.includes(toolOf(t.dataset.widget!))) t.remove()
  }
  const accent = config.accent
  if (accent && CSS.supports('color', accent)) {
    const apply = () => {
      document.documentElement.style.setProperty('--accent', accent)
      document.documentElement.style.setProperty('--nano-accent', accent)
    }
    apply()
    document.addEventListener('app-theme-change', apply)
  }
}
