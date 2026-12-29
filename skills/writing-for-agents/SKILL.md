---
name: writing-for-agents
description: Writing documents for agents. Use when creating or editing skills, or modifying AGENTS.md or CLAUDE.md.
---

Reference for writing any document an agent consumes. That includes a skill, an `AGENTS.md`, a `CLAUDE.md`, and a doc reached by a pointer. The packaging differs. The writing does not. The same levers make each one predictable, since the agent takes the same process every run rather than producing the same output.

When the document you are writing is a skill, read [`SKILL-MECHANICS.md`](SKILL-MECHANICS.md) for frontmatter, invocation choice, and router skills.

## Context pointers

A context pointer is a reference held in the agent's context. It names some out-of-context material and encodes the condition for reaching it. A skill's description is one. A line in `AGENTS.md` naming a doc is the same object. The pointer's wording, not its target, decides when the agent reaches the material, and how reliably. A must-have target behind a weakly worded pointer is a variance bug. Sharpen the wording first. Inline the material only if sharpening fails.

A pointer does two jobs. It states what the material is. It lists the branches that should trigger reaching it. A branch is a distinct case the document handles, so different runs take different paths through it. Every word of an always-loaded pointer costs on every turn, so it earns even harder pruning than the body.

- **Front-load the leading word.** The pointer is where that word does its triggering work.
- **One trigger per branch.** Synonyms that rename a single branch are one branch written twice. Collapse them and keep only genuinely distinct branches.
- **Cut identity the body already carries.**

## The two loads

Every document and pointer you add spends one of two budgets.

- **Context load.** The cost of always-loaded material on the agent's window. An `AGENTS.md` line, a skill description, and anything sitting in context every turn spend tokens and attention whether or not they fire.
- **Cognitive load.** The cost on the human. It is which documents exist and when to reach for each. The human is the index. Cognitive load is not a cost to minimise. It is the price of human agency. Spend it where human judgement matters. Remove it where it does not.

Material reached only through a pointer escapes context load at the price of the pointer's own line. Material with no pointer at all rides entirely on cognitive load.

## Information hierarchy

A document is built from two content types. Steps are the ordered actions the agent performs. Reference is definitions, rules, and facts consulted on demand. The two mix freely. A document may be all steps, a recipe. It may be all reference, such as a review's rules or this skill. It may be both. The core decision is where each piece sits on the information hierarchy. That ladder is ranked by how immediately the agent needs the material.

1. **In-file step.** The primary tier. What the agent does, in order.
2. **In-file reference.** Consulted on demand. Often a legitimately flat peer-set, with every rule of a review on one rung. That is a fine arrangement, not a smell.
3. **Disclosed reference.** Pushed out into a separate file, reached by a context pointer, and loaded only when the pointer fires. It spans a sibling file in the same folder through fully external reference. That reference lives anywhere, and any document can point at it.

Push too little down and the top bloats. Push too much and you hide material the agent actually needs. That tension is the whole decision.

Progressive disclosure is the move down the ladder, out of the main file and behind a pointer, so the top stays legible. It is not primarily a token optimisation. It is how the hierarchy is protected. Branching is the cleanest disclosure test. Inline what every branch needs. Push behind a pointer what only some branches reach. When a document has steps, in-file reference that should be disclosed buries them. Attending to those steps becomes a coin-flip. That is a variance lever, not just a legibility one.

Co-location is the within-file companion. The ladder decides how far down a piece sits. Co-location decides what sits beside it once there. Keep a concept's definition, rules, and caveats under one heading rather than scattered, so reading one part brings its neighbours with it. The test is whether the document reads like documentation written for the agent. Grouped material reads that way. Scattered material does not. Scattering is distinct from duplication. Duplication repeats one meaning in two places. Scattering fragments one meaning across many.

Sprawl is the failure mode here. A document is simply too long, even when every line is live and unique. Attention thins across the excess, and every extra line is one more to keep relevant. The cure is the ladder. Disclose reference behind pointers. Split by branch or sequence so each path carries only what it needs.

## Steps and completion criteria

Every step ends on a completion criterion, the condition that tells the agent the work is done. Two properties make it a lever.

- **Clarity.** Can the agent tell done from not-done? A vague bound such as "understanding reached" invites premature completion. Premature completion means ending the step before it is genuinely done, with attention slipping to being done. The visible steps still ahead are the post-completion steps. They supply the pull. The criterion's clarity is the resistance. Defend in this order. Sharpen the bound first. That fix is local and cheap. Only if the bound is irreducibly fuzzy and you observe the rush, hide the later steps by splitting the sequence. Hiding only works across a real context boundary. A hand-off or a subagent dispatch is such a boundary. An inline call leaves the later steps in context and clears nothing.
- **Demand.** How much the criterion requires. "Every modified model accounted for" forces thorough work where "produce a change list" does not. Demand drives legwork. Legwork is the digging the agent does within the work, latent in the wording rather than written as its own step. Demand is not step-bound. "Every rule applied" binds a body of flat reference just as "every step done" binds a sequence. That is how an all-reference document still carries an exhaustiveness bar.

The strongest criteria are both checkable and exhaustive.

## When to split

Splitting one document into two spends one of the two loads, so split only when the cut earns it.

- **By sequence.** Split a run of steps where the post-completion steps tempt the agent to rush the one in front of it. Keeping them out of view drives more legwork on the current task. Beware the reverse. Merging sequences exposes each step's later steps to what follows, and that invites premature completion.
- **By invocation.** This split is skill-specific. See [`SKILL-MECHANICS.md`](SKILL-MECHANICS.md).

## Leading words

A leading word is a compact concept already living in the model's pretraining. The agent thinks with it while running the document. Examples are lesson, fog of war, and tracer bullets. Repeated as a token, never as a sentence, it accumulates a distributed definition and anchors a whole region of behaviour in the fewest tokens, by recruiting priors the model already holds. Coining your own works if you define it clearly, but a made-up word recruits no priors. You pay in definition tokens what a pretrained word gives free. Reach for an existing word first.

It anchors twice. In the body, the anchor is execution. The agent reaches for the same behaviour every time the word appears. Inside flat reference, the word focuses attention on a class of thing to look for. In a pointer, the anchor is invocation. When the same word lives in your prompts, your docs, and your codebase, the agent links that shared language to the material and reaches it more reliably.

Hunt for opportunities to refactor with leading words. A triad spelled out at three sites is one such passage. A pointer spending a sentence to gesture at one idea is another. Each passage is begging to collapse into a single token.

- "fast, deterministic, low-overhead" becomes tight, as in a tight loop.
- "a loop you believe in" becomes red. That turns a fuzzy gate into a binary observable state. The loop goes red on the bug, or it does not.

You win twice. You spend fewer tokens, and you give the agent a sharper hook to hang its thinking on. Assume every document is carrying restatements that leading words retire. Go find them.

Negation is the failure mode beside this lever. Steering by prohibition drags the forbidden behaviour into context and makes it more available, not less. "Don't think of an elephant", and the elephant is all there is. The negation is a weak modifier the strongly activated concept overruns, so the ban half-reads as an instruction to do the thing. Prompt the positive. State the target behaviour, such as "write one-line comments", so the banned one is never spoken. A prohibition earns its place only as a hard guardrail you cannot phrase positively. Even then, pair it with the positive target so attention lands on what to do.

## Pruning

- Keep each meaning in a single source of truth. That is one authoritative place, so changing the behaviour is a one-place edit. Duplication is the same meaning in more than one place. It costs maintenance and tokens, and it inflates a meaning's prominence on the ladder past its real rank. Duplication is the accidental inverse of a leading word. A leading word repeats a token on purpose, never the meaning.
- The environment is a source of truth too. The environment includes `package.json` scripts, config files, the directory layout, and `--help` output. A document that restates the environment is a cache. A cache is a copy of a lookup. It earns its load only when the lookup is expensive. Cache what the agent cannot find by looking. Cache the unwritten convention, the reason behind a choice, and the gotcha no config confesses. Leave the one-file, one-command lookups to the environment, where they cannot go stale.
- Check every line for relevance. Ask whether it still bears on what the document does. A line loses relevance by never bearing on the task, as mere exposition or as a branch that should be disclosed, or by going stale as the behaviour or world it describes changes. Shorter documents are easier to keep relevant. Without a pruning discipline the default fate is sediment. Sediment is stale layers that settle because adding feels safe and removing feels risky, until you must core down through them to find what is still live.
- Hunt no-ops sentence by sentence. An instruction the model already obeys by default pays load to say nothing. The test asks whether the sentence changes behaviour versus the default. The test is model-relative, not reader-relative. Two people disagreeing about a no-op disagree about the default. Settle it by running the document, not by debate. When a sentence fails, delete the whole sentence rather than trim words from it. The test also grades leading words. A word too weak to beat the default is a no-op. "Be thorough", when the agent is already thorough-ish, is that case. The fix is a stronger word, such as relentless, not a different technique.
