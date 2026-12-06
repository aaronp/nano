---
playground: 15-pods
---

# Pods

A **pod** is one implementation placed as data: which implementation, when to build it, and its config. One implementation can be placed many times, each pod built and configured on its own. The calculator takes a config ([dependencies, state and config](/learn/05-dependencies)):

<<< @/../examples/tutorial/15-pods.ts#calculator

- `.config(Precision, { precision: 6 })` declares the config's schema, and the value `.deploy()` would place it with; each handler gets the pod's config as `config`.
- `.state(init)` runs once per build, so it shows when each pod is built.

Placed by hand: two pods of the one calculator, each with its own config, one eager and one lazy:

<<< @/../examples/tutorial/15-pods.ts#deployment

<<< @/../examples/tutorial/15-pods.ts#use

- `Pod.eager` is built when the Application is created (and when `apply` adds or changes it); `Pod.lazy`, on its first need.

A config that does not fit the schema is refused when the deployment is assembled, before anything is built:

<<< @/../examples/tutorial/15-pods.ts#refused

## What it prints

```
built a calculator
created
fine: 1 / 3 = 0.333333
built a calculator
rounded: 1 / 3 = 0.33
pod rounded: config does not fit Precision
{"implementation":"acme.calc/calculator","config":{"precision":2},"eager":false}
```

::: details Raw
A pod is a plain value: `Pod.lazy` and `Pod.eager` only write it. It prints the last line:

<<< @/../examples/tutorial/15-pods.ts#raw
:::

Next, [isolation](/underneath/16-isolation): where a pod runs.
