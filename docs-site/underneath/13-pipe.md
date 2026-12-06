---
playground: 13-pipe
---

# A pipe, by hand

`.andThen(handle)` in an app ([connections](/learn/06-connections)) writes a **pipe** into the deployment. Here is one by hand. The calculator publishes `calculated`; it knows nothing of the history:

<<< @/../examples/tutorial/13-pipe.ts#chains

`calculated`'s data and `save`'s input are the same schema, `Calculated`. That is what lets a pipe join them.

<<< @/../examples/tutorial/13-pipe.ts#pipe

- A pipe names its two ends: `from` a pod's `source` op, `to` a pod's `target` action. `port(calculator.interface, calculated)` is the op's name in a deployment, `acme.calc.Calculator/calculated`.
- Each event published (or each result, when the source is an action) is delivered to `save` as its own message.

<<< @/../examples/tutorial/13-pipe.ts#use

The pipe is checked when the deployment is assembled: the source's data must have the target's input schema (nano compares the schemas themselves, not their names), or the pipe is refused. Piping `calculated` into `load`, whose input is `null`, is refused:

<<< @/../examples/tutorial/13-pipe.ts#refused

## What it prints

```
[{"a":2,"op":"+","b":3,"result":5},{"a":6,"op":"*","b":7,"result":42}]
runtime main: calculator->history (acme.calc.Calculator/calculated to acme.calc.History/load): acme.calc.Calculator/calculated does not fit acme.calc.History/load
```

So define the data once (`Calculated`) and use that one value on both sides. In an app, the types catch this before it runs; a mapper between (`.andThen(fn)`) is a pod of its own with two pipes like this one.

Next, [NanoContext](/underneath/14-context): what a handler is given.
