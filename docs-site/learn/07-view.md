# A view

A pod has no screen of its own. A **view** is a web component over the pod's **contract**: it takes typed clients as properties and calls them, so it knows nothing of where the pod runs. The same component works on your own page, in a test with a plain object, and in any host. From here on the code is the template's, `templates/nano-template`, whose pods are `Nano` chains connected by an app ([connections](/learn/06-connections)).

`<nano-calculator>` draws two numbers, an operator, `=`, the result and the history:

<<< @/../templates/nano-template/src/basic-calculator.ts#calculator-view

- `calc` is typed by the contract, `Interface.Type<typeof calculator.interface>`: `=` awaits `calc.calculate(…)` and shows the result, or the failure's reason.
- `history`, if it is given, is the history's client; with none, the list stays empty.

**In a host.** A host hands a view a `target`: `{ app, registry, runtime, pod }`, the Application and which pod to show. `hosted` is the one place that knows that shape: it turns `target` into the clients the component takes.

<<< @/../templates/nano-template/src/hosted.ts#hosted

**Styles.** `static styles = [base, kit]` takes `@pritzlaff/nano-elements`' classes (`.row`, `.btn`, `.input`, `.badge`, `.alert`), whose colours, fonts and radius come from `--nano-*` CSS variables, with defaults when a page sets none. A host's theme sets them, so the view takes on the theme it is shown in.

**Which views a pod offers.** The module exports `views`, from implementation to the tags it offers, the first the default, and defines each tag (as `hosted(...)`) when it is imported:

<<< @/../templates/nano-template/src/index.ts#views

The calculator offers a second view over the same contract, `<nano-graph-calculator>`, which plots `y = x op b` by calling `evaluate` (`calculate` without publishing) once per point. A host shows each pod in its implementation's first view; the app bar's **View** picker lists the others. A pod with none gets a generic one, showing its interfaces and ops.

## What happens when it runs

The template's test mounts `<nano-calculator>` on runtime `main`'s `calculator`: typing 2, `+`, 3 and clicking `=` shows `5`, and the history lists `2 + 3 = 5` (the view reads the history again on each `calculated`, see [a view that listens to its pod's events](/recipes/listening-view)). `1 / 0` shows `division by zero`. The same component over a plain object, or over `calculator.deploy()` on a page of its own, is in [a component over a contract](/recipes/component-over-contract).

Next, [in the host](/learn/08-host): importing it and placing it.
