# A component over a contract

A web component for a pod takes the pod's **contract** as typed clients, not the pod itself. It never asks where the pod runs, so one component works in three places, unchanged. The template's `<nano-calculator>` takes `calc`, typed `Interface.Type<typeof calculator.interface>` ([a view](/learn/16-view)).

**On your own page.** `.deploy()` gives that same client, over a running Application:

<<< @/../templates/nano-template/test/views.test.ts#own-page

**In a test.** Any object with the contract's methods will do: no Application, no host.

<<< @/../templates/nano-template/test/views.test.ts#in-a-test

**In a host.** A host hands a view a `target` (`{ app, runtime, pod }`). `hosted` turns it into the same clients, and the module defines each tag as `hosted(Component)`:

<<< @/../templates/nano-template/src/hosted.ts#hosted

## Two views, one contract

Because a component only knows the contract, a pod can offer several. The calculator offers a form and a graph; `views` lists both, the first the default:

<<< @/../templates/nano-template/src/index.ts#views

`<nano-graph-calculator>` plots `y = x op b` for x from -10 to 10, one `calculate` per point, in the host's theme (`--nano-*` tokens):

<<< @/../templates/nano-template/src/graph-calculator.ts#graph-plot

**When it runs:** open the calculator's panel, then choose `nano-graph-calculator` in the app bar's **View**: the panel draws the line, and each point is a call you can see in Messages. A Sandboxed pod shows its first view only.

<OpenInNano src="examples/template/nano.json"/>
