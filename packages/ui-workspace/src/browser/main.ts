// WebKit 26.0 can hang before evaluating the workspace bundle when it has
// top-level await. Bun keeps these imports in main.js as async initializers.
import '../boot-theme.ts'
import { embedded } from '../embed.ts'

async function startWorkspace() {
  // Finish the host and its routes before the shell and docks upgrade.
  await import('../boot-workspace-pages.ts')
  await import('../main.ts')
}

startWorkspace().catch(error => {
  if (embedded) embedded.fail(error)
  else throw error
})
