---
name: system-design
description: Design a concern that sets a precedent, before any spec builds on it - research, options, one recommended design, reviews and the owner's sign-off. Use for /system-design, or when /plan finds a part that sets a pattern later work will copy.
---

# System design

A spec says what one change builds. A design says how a whole concern works, so the next five changes copy it instead of deciding it again. A spec that carries decisions nobody designed churns: one chat-naming spec ran six review rounds on how a runner calls a model.

## When it applies

A part sets a precedent when it is:

- **a first use**: the first model call from an app, the first queue, the first copy of the owner's text stored in a new place;
- **a new boundary**: one app asking another for something new, a new caller of `/tools`, a new credential or sign-in;
- **a new durable kind**: a new kind of workflow, document or file format that other code will read back.

It also applies when the owner asks, and when spec reviews raise the same unresolved design question in two rounds. A change that copies an approved design or the code around it is not a precedent: name what it copies and go to `/plan`.

Split the issue: the parts that don't depend on the design go through `/plan` now; the rest waits for the design's approval.

## Where it lives

- **The design**: `docs/designs/<concern>.md`, named for the concern, never for its first feature (`runner-model-calls`, not `chat-naming`). Each version rewrites it whole; git holds the earlier ones.
- **Its issue**: titled `Design: <concern>`, labelled `plan`, with a lifecycle comment holding the checklist below in place of Plan's, and a `### Decisions` comment as `/plan` keeps one.
- **Its pull request**: a draft that carries the design file. Reviews are posted on it, and merging it is the owner's approval. The issue then closes as completed, with no Build or Retro.
- **Research** the design rests on goes into its Findings. The notes and the prototype's report go beside it in `docs/designs/<concern>/`, so a reviewer can check every citation.

```markdown
### Lifecycle · Design

- [ ] Precedent named: <what it sets, who copies it>
- [ ] ✋ Concepts confirmed by the owner: <link to their words>
- [ ] Research: <links to the stack, prior-art and outside-facts notes, and the prototype's result>
- [ ] Design v<k>: <PR link>
- [ ] Reviewed against v<k>: <links>
- [ ] ✋ Approved by the owner: <merged PR>

Decisions: <link>
```

## Steps

Copy these into your todo list word for word. A skipped step stays there as `skip: <reason>`.

1. **Frame.** Write Context, Concepts, Precedent, Forces and Non-goals in the skeleton below. Concepts name each thing the design will build or move: what it is, what it is not, and the source line for each. ✋ Then set `needs-you` and show the Concepts to the owner on a page. Their corrections are definitions, not research facts: fold them in, and record a `Concepts:` line in Decisions with a link to their words. A concept that research or an option adds or renames, or that the owner redefines later, comes back to this stop before any option uses it. Precedent names the first consumer and at least two later ones, from the plan's sections or the backlog. Forces are what any good answer must hold: crash, restart and replay; keys, taint and the VM boundary; the owner's standing rules (memory, `AGENTS.md`); cost and quotas; latency; what text is stored where and for how long; how the owner sees it fail. Done when each force is one line a reviewer could check a design against, and the Decisions comment's `Concepts:` line records the owner confirming the Concepts as written.
2. **Research.** Evidence first: no option is written until this step's notes exist. Facts come from the code and from primary sources, never from the owner or from memory. Three passes, run as parallel subagents:
   - **Our stack:** the code each part touches, and installed library source under `node_modules/.bun`, not only its README.
   - **Prior art:** how at least three established systems or tools solve the same concern, read from their docs and source. Say where each supports or contradicts the direction you're leaning.
   - **Outside facts:** vendor terms, limits and APIs, from the vendor's own pages.

   Each pass writes a note with a source for every claim. Label each finding `[V]` (you read or ran its source, and cite it) or `[I]` (inferred). A `[V]` states only what its source shows; a conclusion drawn from it is a separate `[I]`. Then prototype the riskiest unknown in throwaway code, every time a claim rests on something reading can't settle: an auth flow, a provider feature, a cross-process race. A prototype proves capability, not permission. Done when every force has the facts it needs, every owner request the design touches has been checked against them, and the lifecycle's Research box links each note and the prototype's result.
3. **Design it more than once.** Write at least two options that differ in structure (where the work runs, who owns the state, synchronous or queued), not in parameters. Each gets a diagram (call the Skill tool with `diagram-design`), the interface each side sees, the source lines it rests on, each quoted with its `path:line` or link (an option argued only from reasoning is not an option), what is stored where, its failure and restart story, its cost, and how each named later consumer would use it. Close with one table scoring every option against every force.
4. **Recommend one.** Write the Design section whole, as the next agent will follow it: the parts and their interfaces, drawn as the skeleton's **Parts and interfaces** says, the protocol between them, the durable names, the failure classes, what is stored and for how long, and **Rules for the next consumer** ("to add a model task, ..."). Settled detail only; the losing options stay in Options.
5. **Sort the calls.** Facts are looked up. Reversible calls you're confident of are decided and recorded as assumptions in Decisions. Product, taste and irreversible calls go on one page of owner calls, built as `/plan` step 5 builds it. An owner request that the findings contradict is a call too: show the evidence, and neither follow it nor override it silently. Ask only what changes the owner's goal, and nothing their request already answers (the runner design asked which vendor when the owner had said the model is a parameter). Write each call so it reads cold: what happens, in plain words, before any option. Each option, the recommended one included, quotes the source line it rests on with its `path:line` or link; "I recommend" alone is not evidence.
6. **Review.** As [review.md](review.md) says. One round, then at most one re-review of the changes it caused; whatever is still open after that goes to the owner as a call, not into another round.
7. **✋ The owner.** Set `needs-you` on the issue and reply with a readable page of the design, the class diagram of its parts and interfaces, the open calls and any dismissed critical or high finding. The owner approves by merging, or by naming the version and asking you to merge. Never merge it unasked.
8. **Hand it on.** After the merge: record the calls in Decisions, add the design to the approved designs list AGENTS.md's **Agent skills** section names, close the issue, and tell each consumer issue. Its spec cites the design in Solution, and spec review treats the design's choices as it treats Decisions. Changing the precedent later is a new version of the design, never a spec patch. When the owner changes a design call during a consumer's build, the commit that changes the code also updates the design doc and every diagram in it, and the call goes in Decisions, so the doc never contradicts the code.

## The design

```markdown
# Design: <concern>
Date: YYYY-MM-DD · State: draft | approved · Issue: #<n>

## Answer
<five lines at most: the design in plain words, and what it asks of the owner>

## Context
## Concepts
- **<concept>**: what it is; what it is not. <source line>
## Precedent
<the concern; the first consumer; the later consumers by plan section or issue>
## Forces
- F<n> <one checkable line>
## Non-goals

## Findings
- <claim> [V|I] <source>

## Options
### A. <name>
<diagram, how it works, what each side sees, stored data, failure story, cost, how each consumer fits>
### B. <name>
### Comparison
| Force | A | B |

## Design
### Parts and interfaces
<a Mermaid `classDiagram` of each new or changed module: its constructor, fields and methods with their signatures, and an arrow for each one that holds or calls another. No logic or method bodies; boxes without members don't count. Then the field check: what the object that builds and holds the parts (a world, an app's root) shows after the change, each public field and method with the reader outside it that reads it. A member only a test reads is built inside and handed to its users. Name the holder of each hidden thing with run state>
### Protocol
### Durable names
### Stored text
### Failures
### Rules for the next consumer

## Owner calls
- C<n> <question>: <options, each with the source line it rests on, quoted, and its `path:line` or link>; recommended <option>, because <that evidence>. <"Can't be undone" when true.>

## Out of scope
## Open questions
- Q<n> <question>? Default: <answer>. Answerer: owner | agent.

## Sources
```
