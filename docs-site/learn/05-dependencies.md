---
playground: 05-dependencies
---

# Dependencies, state and config

The calculator should remember what it calculated. It isn't handed a store: it **uses** a History, and sends it messages. The History keeps its own **state**:

<<< @/../examples/tutorial/05-dependencies.ts#history

`.state(init)` puts `state` in each handler's context, made once for each running instance: a restart starts from `init()` again, and two deployments never share it.

<<< @/../examples/tutorial/05-dependencies.ts#use

- `.use({ history })` declares a dependency. Its ops appear on `deps.history`, under the key you gave it, typed by its contract. Each call is a message to the other pod: checked, recorded, and replaceable at deployment without touching this code ([swapping](/underneath/12-swap)).
- `.config(Precision, { precision: 2 })` is the pod's config: checked by its schema, given to each handler as `config`. A deployment can place the same chain again with another config ([pods](/underneath/15-pods)).

Deploy the calculator, and the history comes with it:

<<< @/../examples/tutorial/05-dependencies.ts#run

## What it prints

```
1 / 3 = 0.33
2 + 3 = 5
history: 1 / 3 = 0.33, 2 + 3 = 5
```

Next, [connections](/learn/06-connections): the history without the calculator knowing of it.
