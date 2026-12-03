---
playground: 04-events
---

# Events

A result goes back to the one caller. An **event** goes out to whoever listens, without the calculator knowing who. `.emit` declares it, with its data's schema; with no source of its own, the chain's actions publish it:

<<< @/../examples/tutorial/04-events.ts#emit

- `publish('calculated', done)` is typed by the chain: the name must be one of its events (declared above the action), the data must fit it.
- A failed calculation throws before publishing, so it publishes nothing.

The client's `calculated()` listens. It hears every event from the moment it is called; `break` stops listening:

<<< @/../examples/tutorial/04-events.ts#listen

An event can also have a source: an async generator, started when the pod is built, each value it yields published:

<<< @/../examples/tutorial/04-events.ts#source

## What it prints

```
heard 2 + 3 = 5
heard 6 * 7 = 42
tick 1
tick 2
tick 3
```

Next, [dependencies, state and config](/learn/05-dependencies).
