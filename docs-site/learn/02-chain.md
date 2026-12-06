---
playground: 02-chain
---

# A chain

In nano the contract comes first: what goes in and what comes out of each op, as [TypeBox](https://github.com/sinclairzx81/typebox) schemas. `Nano.create` starts one, and each `.action` adds an op with its schemas and its code:

<<< @/../examples/tutorial/02-chain.ts#chain

- `acme.calc.Calculator` is the contract's name: a namespace, `acme.calc`, and the interface, `Calculator`.
- A schema is two things at once: the check nano runs on every message, and the TypeScript type your handler is written against. The handler's input is a `Sum`; what it returns must be a `Calculated`.

`.deploy()` runs it and gives back a client typed by the contract:

<<< @/../examples/tutorial/02-chain.ts#call

A message that doesn't fit never reaches the handler. The call throws an `Error` whose message starts `invalid-input`:

<<< @/../examples/tutorial/02-chain.ts#checked

The chain is made of nano's own values: `.interface` is the contract, `.implementation` the code ([underneath](/underneath/10-contract)).

<<< @/../examples/tutorial/02-chain.ts#values

## What it prints

```
2 + 3 = 5
6 * 7 = 42
invalid-input
acme.calc.Calculator, made by acme.calc/calculator
```

Next, [failures](/learn/03-failures).
