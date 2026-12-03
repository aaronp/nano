---
playground: 12-swap
---

# Swapping by call edge

`.use({ history })` gives the calculator a role, `history`: some pod providing the History contract. Which pod is the deployment's choice, not the calculator's. `.deploy()` picks the chain you used; written by hand, a deployment can pick another.

<<< @/../examples/tutorial/12-swap.ts#chains

A second History: the same contract, another implementation, one that also logs each save. A chain's implementation is always `<namespace>/<name>`, so this one is written with the [builder](/underneath/10-contract), from the chain's own `.interface`:

<<< @/../examples/tutorial/12-swap.ts#logged

A **call edge**, `{ kind: 'call', from: 'calculator', to }`, says which pod the calculator reaches. The deployment places all three pods; only `to` changes, first `'history'`, then `'logged'`:

<<< @/../examples/tutorial/12-swap.ts#deployment

<<< @/../examples/tutorial/12-swap.ts#use

Two pods provide History here, so `get(history.interface, { pod: to })` names the one to read.

## What it prints

```
history: 2 + 3 = 5, 6 * 7 = 42
saved 2 + 3 = 5
saved 6 * 7 = 42
logged: 2 + 3 = 5, 6 * 7 = 42
```

The calculator did not change; the edge did. A running Application can do the same: `apply` a deployment whose edge points elsewhere ([the Application](/underneath/18-application)).

::: details Raw
`.use` sets the implementation's `dependencies`. `deps.history` looks up the pod through the call edge at each call (`ctx.one(History)`, [NanoContext](/underneath/14-context)); a failure there throws an Error carrying the `fail`, which the calculator's own result then carries.
:::

Next, [a pipe, by hand](/underneath/13-pipe).
