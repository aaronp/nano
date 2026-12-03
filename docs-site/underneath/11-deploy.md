---
playground: 11-deploy
---

# What `.deploy()` does

`.deploy()` is three steps, each a value you can make yourself. First the **Registry**: what *can* be made, a pool of providers, each a namespace's list of implementations:

<<< @/../examples/tutorial/11-deploy.ts#registry

`registry.add` returns a result instead of throwing: it refuses a provider already added, or an interface that differs from one of the same name.

Then the **deployment**: what runs, as plain data. A **pod** is one implementation placed, `Pod.lazy` built on its first need; a **runtime** is pods placed together, with the call edges and pipes between them (none here). `AppDeployment.assemble` checks it against the Registry, and `Application.create` makes the **Application**, the one live thing:

<<< @/../examples/tutorial/11-deploy.ts#deployment

`get(interface)` finds the one pod in the runtime that provides it, and gives the typed client a chain's `.deploy()` gives:

<<< @/../examples/tutorial/11-deploy.ts#typed

`app.call(runtime, pod)` gives each call's **result value** as it is, `{ ok: true, value }` or `{ ok: false, fail }`, where the client unwraps it and throws on a failure:

<<< @/../examples/tutorial/11-deploy.ts#results

## What it prints

```
provider acme.calc: acme.calc/calculator
2 + 3 = 5
{"ok":true,"value":{"a":2,"op":"+","b":3,"result":5}}
{"ok":false,"fail":{"type":"invalid-input","reason":"division by zero"}}
```

The deployment is the part to keep: save it as a `nano.json` and a host loads it ([in the host](/learn/08-host)).

Next, [swapping by call edge](/underneath/12-swap).
