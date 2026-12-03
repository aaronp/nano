---
playground: 03-failures
---

# Failures

A handler fails by throwing. A plain throw is a failure of type `threw`, with the error's message as its reason; an `Error` carrying `fail` is that failure, so the caller can tell a bad request from a bug:

<<< @/../examples/tutorial/03-failures.ts#failures

The client throws an `Error` carrying the failure as `err.fail`, `{ type, reason }`:

<<< @/../examples/tutorial/03-failures.ts#catch

## What it prints

```
1 / 0 failed: invalid-input, division by zero
1e+308 * 10 failed: threw, the result is too large
```

Underneath, each call gives a result value, `{ ok: true, value }` or `{ ok: false, fail }`, which the client unwraps; `app.call` gives it as it is ([what `.deploy()` does](/underneath/11-deploy)).

Next, [events](/learn/04-events).
