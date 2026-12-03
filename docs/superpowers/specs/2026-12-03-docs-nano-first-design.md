# Docs: Nano first

## Intent

The docs site (`docs-site/`, published to GitHub Pages under `/docs/`) teaches nano bottom-up: 18 Learn pages build the
calculator from `Coord.namespace`, `Schema.define`, the builder, the Registry, `AppDeployment` and `Application.create`
before a reader sees anything run. `Nano` (`packages/nano/src/nano.ts`) is now the front door, and At a glance already
uses it. The user wants the docs simplified around it: a reader should meet the one chain first and only reach the model's
values when they need what the chain doesn't say.

## Approaches

- **A (picked by the user):** a short Nano-first Learn track; the lower-level pages move to an *Underneath* section,
  each starting from a chain's `.interface` / `.implementation` instead of rebuilding them, so each teaches one idea.
- **B:** keep the page order, swap hand-built code for `Nano` where it fits. Smaller, but still teaches the model first.
- **C:** Nano only, delete the rest. Shortest, but pipes, policies, isolation and the Application go undocumented.

## Goals

- Learn reads as: plain TypeScript → a chain → failures → events → dependencies and state → view → host → packaging.
- Underneath covers what `Nano` doesn't express (call-edge swaps, pipes, context, pods/config, isolation, policies,
  `apply`, several runtimes), each page shorter than today because the contract and code come from a chain.
- Every page keeps a runnable playground and a test that pins what it prints.

## Non-goals / anti-goals

- **No change to `Nano` or any public API.** Where the chain can't express something, the page uses the existing values
  (e.g. `.config` stays on the builder in Pods). If a page reads badly for want of an API, list it for the user; don't add it.
- No new docs features, theme or playground changes beyond the sidebar.
- Not a rewrite of At a glance or the Recipes (only their links are fixed).

## Amendment (2026-12-03, after `Nano.app`)

`Nano` gained published-only events, `.config`, `Nano.create`, `.use({ … })`, op handles and `Nano.app` (specs
`2026-12-03-nano-publish-config-design.md`, `2026-12-03-nano-app-connections-design.md`). Learn gains a
**Connections** page (`Nano.app`, `.andThen`, mappers; compiled vs nano-ui's dynamic `map`), Pods starts from a chain's
`.config`, and the pipe page shrinks to what `.andThen` doesn't show (a pipe as deployment data, and the fit check).
This table replaces the one below:

| Section | Page (tutorial file / docs page) | From today's |
|---|---|---|
| Learn | 01 Plain TypeScript | 01 |
| Learn | 02 A chain: `Nano.create`, `.action`, `.deploy()`, typed client, schemas checked | 02, 03, 05 |
| Learn | 03 Failures | 06 |
| Learn | 04 Events: `.emit` (with and without a source), `publish('…')`, listening | 07 |
| Learn | 05 Dependencies, state and config: `.use({ … })`, `.state`, `.config` | 08 (first half), 11 (config) |
| Learn | 06 Connections: `Nano.app`, handles, `.andThen` (pipe, mapper) | new; 09 |
| Learn | 07 A view, 08 In the host, 09 Packaging (no tutorial file) | 16, 17, 18 |
| Underneath | 10 The contract and the builder | 02, 03, 06 raw |
| Underneath | 11 What `.deploy()` does: Registry, `AppDeployment`, `Application`, `get` vs `app.call` | 04, 05 |
| Underneath | 12 Swapping by call edge (a second History by the builder) | 08 (second half) |
| Underneath | 13 A pipe, by hand (deployment data; the fit check, refused) | 09 |
| Underneath | 14 NanoContext | 10 |
| Underneath | 15 Pods (eager, lazy, one chain placed twice with two configs) | 11 |
| Underneath | 16 Isolation, 17 Policies, 18 The Application, 19 An app gateway | 12–15 |

## Page map (superseded by the amendment above)

One numbering in `examples/tutorial/NN-*.ts` (the playground globs that folder). Pages:

| Section | Page | From today's |
|---|---|---|
| Learn | 01 Plain TypeScript | 01 (unchanged) |
| Learn | 02 A chain: contract, handler, `.deploy()`, typed client, schemas checked | 02, 03, 05 |
| Learn | 03 Failures: a throw, `err.fail`, `invalid-input` | 06 |
| Learn | 04 Events: `.emit`, publishing from an action, listening | 07 |
| Learn | 05 Dependencies and state: `.use`, `.state` | 08 (first half) |
| Learn | 06 A view, 07 In the host, 08 Packaging | 16, 17, 18 (renumbered, text unchanged) |
| Underneath | 09 The contract and the builder: `Coord.namespace`, `Schema.define`, `Op`, `iface.impl(id).make`, the raw `provide`/`success`/`failure` form; `chain.interface` is this value | 02, 03, 06 raw |
| Underneath | 10 What `.deploy()` does: Provider, Registry, `AppDeployment`, `Application.create`, `get` vs `app.call` | 04, 05 |
| Underneath | 11 Swapping by call edge | 08 (second half) |
| Underneath | 12 A pipe | 09 |
| Underneath | 13 NanoContext | 10 |
| Underneath | 14 Pods | 11 |
| Underneath | 15 Isolation, 16 Policies, 17 The Application, 18 An app gateway | 12–15 |

- Learn 06–08 (view, host, packaging) stay as they are: template code, no tutorial file, no playground; only their file
  names and links change. "Every page keeps a playground" means every page that has one today.
- The builder is introduced in Underneath 09, because later pages need it: a chain's implementation id is always
  `<namespace>/<role>`, so a second History (11) is `history.interface.impl(...)`, and Pods (14) needs `.config`.
- Docs pages live at `docs-site/learn/NN-*.md` and `docs-site/underneath/NN-*.md`; the sidebar
  (`docs-site/.vitepress/config.ts`) gets a third group, *Underneath*. Old URLs change; every internal link is updated.
- Underneath pages start from chains like those in Learn (`calculator.implementation` in a hand-written deployment).
- The old tutorial files and tests that a new page replaces are deleted, not kept beside it.

## Constraints

- `docs-site` build (`bun run build`) runs `check-regions`: every `<<< @/…#region` must exist.
- Tests: `cd examples && bun test --isolate`; `cd docs-site && bun test scripts`; `bunx tsc --noEmit` at the root.
- Each example's `main(log)` must run in the playground frame, which maps only `@pritzlaff/nano-core`, `typebox` and
  `typebox/value`.
- Pages stay short (today's are 22–44 lines); prose in the existing voice.

## Calls made in writing this (not asked of the user)

- Today's 02–05 split into two Underneath pages (09, 10) rather than one, so each stays within today's length.
- Learn 06–08 keep no playground (they run `lit` and the template, which the playground frame can't load).

## Left to the builder

- Exact page titles and wording; which regions each page embeds.
- Whether a Learn page's example reuses At a glance's chains or defines its own calculator (prefer the calculator
  `a op b` the tutorial already uses, so Underneath continues it).
- Where an Underneath example needs a self-referencing chain to publish (as `templates/nano-template/src/calculator.ts`
  does), follow that file.
