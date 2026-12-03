---
playground: 10-contract
---

# The contract and the builder

A chain makes nano's own values. Here they are by hand. An **interface** names what a component offers, and each op carries a schema for what goes in and what comes out:

<<< @/../examples/tutorial/10-contract.ts#contract

- `Coord.namespace('acme.calc')` is your namespace; `ns.interface('Calculator', …)` defines `acme.calc.Calculator` in it.
- `Schema.define` pairs a schema with a hash of it; an op's identity is computed from its name and those hashes, so two contracts with the same ops are the same contract, however they were written.
- `Op.action(input, output)` is a call that answers; `Op.event(data)` is an event.

An **implementation** says how. The builder starts from the interface, so TypeScript knows each method's input and output:

<<< @/../examples/tutorial/10-contract.ts#builder

- `make` returns a plain object with a method per op. It runs once each time the component is built; what it closes over is that build's state.
- A method's return value is its success; a throw its failure.

Without the builder, `make` returns `provide(interface, handlers)` parts, and each handler returns a result value: `success(value)`, or `failure(type, reason)`:

<<< @/../examples/tutorial/10-contract.ts#raw

A chain's `.interface` is the same kind of value, and here the same contract:

<<< @/../examples/tutorial/10-contract.ts#chain

<<< @/../examples/tutorial/10-contract.ts#check

## What it prints

```
acme.calc.Calculator has calculate
{ a: 2, op: '%', b: 3 } fits: false
acme.calc/calculator provides acme.calc.Calculator
acme.calc/raw provides acme.calc.Calculator
a chain's calculate is the same op: true
```

Use the builder where a chain can't say what you need: a second implementation of a contract another chain made ([swapping](/underneath/12-swap)), or work that lasts as long as a build (listening to another pod, cleaning up when it closes, knowing its name and config when it is built), since `make` gets the context once per build where a chain's handlers get it per call ([NanoContext](/underneath/14-context)).

Next, [what `.deploy()` does](/underneath/11-deploy).
