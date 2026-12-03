---
playground: 06-connections
---

# Connections

With `.use`, the calculator knows it has a history. It need not: it can publish what it calculated, and an **app** connects that to whatever should hear it. `Nano.app` places chains as pods, named by key, and `.subscribe` connects them by their ops' handles, `.actions.<name>` and `.events.<name>`:

<<< @/../examples/tutorial/06-connections.ts#app

`.andThen(handle)` is a **pipe**: each event (or each result of an action) is sent on to that action. Its data must fit the action's input; here both are `Calculated`.

Between two ops whose data don't match, put a function. `.andThen(fn)` is a **mapper**, a small pod of its own, typed from one op's output to the next one's input, so the whole flow is checked end to end:

<<< @/../examples/tutorial/06-connections.ts#mapper

The mapper runs your function as it is written, compiled into your module, so it may use anything in scope. (nano-ui's `map` pod is the other kind, a *dynamic* map: its code is config, editable in a host.)

`.deploy()` gives a client per key, and the Application:

<<< @/../examples/tutorial/06-connections.ts#deploy

## What it prints

```
2 + 3 = 5
history: 2 + 3 = 5
log: 2 + 3 = 5
pods: calculator, history, log, calculatorCalculateToLogWrite
```

The caller of `calculate` still gets its own answer; the history and the log hear about it afterwards. The app is also what a host loads: `.provider` is your module's default export, and `.deployment` is the `nano.json` your build writes ([packaging](/learn/09-packaging)).

Next, [a view](/learn/07-view): the calculator on a page.
