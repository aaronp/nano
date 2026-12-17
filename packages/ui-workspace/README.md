# Nano workspace

Run `make ui` from the Nano repository root. Open [the standalone workspace](http://localhost:3000/) or [the embedded calculator](http://localhost:3000/embedded/). The calculator is a second consumer of the same sidebar, editable page tree, component picker, docks and profile menu. Edit [workspace.json](public/embedded/workspace.json) to change its defaults.

## Embed a workspace

Build with `bun run --cwd packages/ui-workspace build` from the repository root. Serve the resulting `public/` directory on the app's origin, for example under `/nano/`. Give the container a height. The built [workspace.js](src/workspace.ts) entry has no runtime dependencies in the parent.

```html
<main style="height:100dvh"></main>
<script type="module">
  import { mountWorkspace } from '/nano/workspace.js'
  const config = await (await fetch('/nano/embedded/workspace.json')).json()
  config.app = '/nano/examples/template/nano.json'
  config.profile = { name: 'Ada Green', actions: [{ id: 'logout', label: 'Sign out' }] }
  const workspace = await mountWorkspace(document.querySelector('main'), config, {
    async onAction(id) {
      if (id === 'logout') {
        await workspace.close()
        location.assign('/')
      }
    }
  })
</script>
```

The same-origin frame owns its routes, styles and custom-element registry. Use trusted app configurations. The frame and picker filters provide UI separation only. Keep authorization in the app and its providers. The parent can call `workspace.host.app` and read `workspace.host.document()`. Use the existing session pod in that Application for authentication. Run any account-specific sign-out before `await workspace.close()`, which closes the Application and removes the frame. If rebundling the entry, pass `url: '/nano/index.html'` in the third argument.

## Configure an app

| Field | Meaning |
| --- | --- |
| `title`, `accent` | Brand and optional CSS colour. |
| `app` | An inline deployment or a URL relative to the embedding page. The URL can return a deployment or a saved document containing `app`, `outline` and `host`. Module and frame references resolve relative to the deployment URL. |
| `outline` | Initial editable menu. The first root is the permanent main page. Use `children` for nested items, `title` for labels, `meta.workspace.icon` for an icon name and `slots` for panel bindings. The workspace also accepts `meta.icon`. A saved page's `layout.workspace` restores its arrangement. Without a layout the dock creates one panel per slot. |
| `home` | Optional initial page ID. Defaults to the first root. |
| `icons` | Extra icon names mapped to 24 × 24 SVG stroke paths. The nav editor includes them. |
| `host.views` | View tag overrides keyed by pod name. Provider modules register their custom elements in the frame and export `views` keyed by implementation. |
| `implementations`, `tools` | Optional picker allowlists of implementation coordinates and built-in tool IDs. An empty array hides that group. |
| `reuseOnly` | Implementation coordinates whose picker tiles offer existing pods only. For example, use `["mychain/session"]` to let a second panel share the running session. |
| `profile` | Display name and labelled action IDs. The parent handles the IDs through `onAction`. |
| `storageKey` | Optional suffix for `nano-host.app.<key>`. Omit for in-memory edits. Use distinct keys per app revision, chain and identity. The saved document wins over initial defaults. A new key starts fresh. |

## Register bundled views

Use the optional `registerViews` hook when the embedding app supplies its own provider. Nano awaits it once per mount after starting the Application and before opening the first dock.

```js
const workspace = await mountWorkspace(root, config, {
  providers: [provider],
  views: { 'garden/session': 'garden-session' },
  registerViews: ({ importModule }) => importModule('./session-view.js')
})
```

The callback runs in the parent. Its `importModule` helper resolves a URL relative to the embedding document and runs the trusted module in the frame. The module can call `customElements.define('garden-session', SessionPanel)` with a class extending the frame's own `HTMLElement`. A normal parent-side `import()` uses the parent registry.

The hook also receives `window` (the frame window) and `app` (the same Application returned as `workspace.host.app`). You can initialise the session before the first view reads it. A rejected hook closes the Application, removes the frame and rejects the mount. Keep this callback in the third argument alongside the trusted providers.

For bundled providers, pass `providers` and default `views` in the third argument. Each view tag must be registered **inside** the workspace frame. A module in the deployment's `modules` map can register its own elements, as the calculator does. A bundled provider already in the registry skips loading the module of the same name. Keep credentials and runtime state out of the saved deployment and layout.

## The workspace

In `public/index.html`:

```html
<a slot="nav" href="#/workspace">Workspace</a>

<!-- page: one <template> per widget -->
<app-route path="/workspace" bleed>
  <workspace-dock id="workspace" storage-key="my-app.layout" open="notes,chart" arrangement="grid">
    <template data-widget="notes" data-title="Notes"><notes-panel></notes-panel></template>
  </workspace-dock>
</app-route>
```

- `open` lists the panels shown at first; `arrangement` is `row`, `column`, `stack` (tabs) or `grid`.
- Each panel is a fresh copy of its template, and every panel is on the app's event bus.
- Each panel header's `+` (an empty dock's large `+`, a layout's empty position) opens the picker of components and widgets; the choice fills that place.
- Open the top-right profile menu and choose **Layout** to change the arrangement. Under **Views**, choose **Tabs** or **Clear** for the Dynamic layout. Focus a pod panel to change its view or implementation here. Escape returns to the profile menu.
- Connections, Desk, Save as workspace…, Save layout, Restore, Reset and Close all stay in the app bar. On narrow screens, open **⋯** to find them.
- **Save layout** remembers the arrangement in this browser and it opens automatically next time; **Restore** goes back to it and **Reset** to the starting layout. A saved layout that names widgets you have since removed is ignored, with a message.
- `data-flush` on a template removes the panel padding (for charts and lists that draw their own edges).

Everything else (themes, the event bus, adding pages) works as in the app starter; see its README.

## Files

```
src/components/workspace-dock.ts  the golden-layout dock, styled with the theme tokens
src/lib/dock-layout.ts            pure helpers: starting layouts, panel ids, validation (tested)
src/widgets/notes-panel.ts        a scratch-pad widget
(everything else as in the app starter)
```
