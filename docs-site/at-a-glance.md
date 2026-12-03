# At a glance

Nano runs small units of behaviour that talk only through their interfaces: each one is a **pod**, each message between
them is checked, policed and recorded, and the whole system is data you can save, change and replay.

`Nano` is the front door: one chain from a contract to a running app.

<<< @/../examples/glance/glance.ts#hello

`Nano.create` names the contract. `.action` gives an op its input and output schemas and its handler. `.deploy()`
places it and runs it, and gives back a client typed by the contract.

## Your types, checked

Ops are described with [TypeBox](https://github.com/sinclairzx81/typebox) schemas. A schema is two things at once: the
check nano runs on every message in and out, and the TypeScript type your handler is written against. Keep the types
your library already has, and let the compiler hold them to the schemas:

<<< @/../examples/glance/glance.ts#types

At run time, a message that doesn't fit never reaches your handler:

<<< @/../examples/glance/glance.ts#checked

It throws an `Error` whose message starts `invalid-input`, carrying the failure as `err.fail`.

## State

A handler's second argument is its context. `.state(init)` puts `state` in it: made once for each running instance, so
a restart starts from `init()` again, and two deployments never share it.

<<< @/../examples/glance/glance.ts#state

## Composition

`.use({ history })` declares a dependency. Its operations appear on `deps` under the key you gave it (`deps.history`)
and typed by it. Each call is a message to the other pod: checked, recorded, and replaceable at deployment without
touching this code.

<<< @/../examples/glance/glance.ts#use

Deploy the outermost one; everything it uses comes with it:

<<< @/../examples/glance/glance.ts#deploy

```
total: 13
```

Uses nest. A unit used by two others is deployed once, and both reach the same pod:

<<< @/../examples/glance/glance.ts#nest

`desk.deploy()` runs four pods, `audit, calculator, desk, history`, and a second `add` answers `{"sum":7,"count":2}`:
the audit counts what the calculator saved.

## Events

`.emit` declares an event and the source that produces it: an async generator, started when the pod is built.

<<< @/../examples/glance/glance.ts#emit

The deployed client hears it as an `AsyncIterable`:

<<< @/../examples/glance/glance.ts#listen

## Connections

`.use` is a call: the user knows what it uses. To connect pods that don't know each other, write an app. `Nano.app`
places chains as pods, named by key, and `.subscribe` connects them by their ops' handles (`.actions`, `.events`):

<<< @/../examples/glance/glance.ts#connect

`.andThen(handle)` is a **pipe**: each result (or event) of one op is sent on to another action. `.andThen(fn)` puts a
**mapper** between them, a pod of its own typed from one op's output to the next one's input, so the types are checked
end to end. The mapper runs your function as it is written, compiled into your module (it may use anything in scope).
nano-ui's `map` pod is the dynamic kind: its code is config, editable in a host.

<<< @/../examples/glance/glance.ts#books

```
["sum 5"]
adder, ledger, adderAddToLedgerWrite
```

The caller of `add` still gets its own answer; the ledger hears about it afterwards. An app is also what a host loads:
its `.provider` is your module's default export, and its `.deployment` is the `nano.json` your build writes.

## End-to-end types

Everything is inferred from the chain: each handler's input and return, `state`, `deps`, and the client `.deploy()`
gives back. A wrong field, a misspelt op on `deps` or a client call that doesn't fit the contract is a compile error,
not a runtime surprise. There is no code generation and nothing to keep in sync.

## Still nano underneath

The chain makes the model's ordinary values: an `Interface`, an `Implementation`, a `Provider` per namespace, an
`AppDeployment`, and the one live `Application`. Nothing is hidden:

<<< @/../examples/glance/glance.ts#underneath

- `calculator.interface` is the contract. Another team can implement it, and a deployment can swap theirs in.
- `app.app` is the `Application`: `listen` to every message, `apply` a changed deployment, `close` it.
- The deployment is plain data: save it as a `nano.json` and load it in the [host](/learn/08-host).

## Package it

An app is what a host installs. The [template](/learn/07-view) is a module of two chains: its default export is its
app's `.provider`, the build writes its `.deployment` as `nano.json`, and its `views` are web
components over `calculator.interface`, built with nano-elements. Publish the build, and any nano host installs it from
one URL ([packaging](/learn/09-packaging)); the same component runs on your own page over `calculator.deploy()`
([a component over a contract](/recipes/component-over-contract)).

To see each of these pieces on its own, [start learning](/learn/01-plain).
