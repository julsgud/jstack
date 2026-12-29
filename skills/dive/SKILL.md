---
name: dive
description: Go deeper on one section of the current plan and write a dive note that proposes the section's next version. Use for /dive, or when a plan section needs more detail before the next cut.
disable-model-invocation: true
---

# Dive

A dive takes **one section** of the live plan one level deeper and leaves a **dive note**: findings plus the section rewritten whole, ready for the next `/cut-plan`. Every change a dive makes lands in its note. An ask during a dive to fold, fix or add something edits the note; the plan and every other file wait for a cut.

Formats and paths: call the Skill tool with `plan-standard` first.

## Steps

1. **Load the low-res view.** Read the plan (`docs/plans/<slug>.md`). Read its Intent, its Sections table, the target section, the issues that section links, and any earlier dives on the section. Skip the rest of the plan. Completion: you can state the section's outcome and current depth in one sentence each.

2. **Frame the frontier.** List the questions that stand between the section's current text and the next depth. Sort each by how it gets answered:
   - a **fact** (code, docs, an API, prior research): send a subagent, reading primary sources for anything outside the repo;
   - a **behaviour** you have to see run: build a throwaway prototype that answers it;
   - a **decision** only the owner can make: call the Skill tool with `grilling`, asking in rounds with a recommended answer each.

   Run the facts and prototypes in the background while you grill the decisions that don't depend on them.

3. **Go one level, not all levels.** When a question opens a whole sub-system of its own, write it under **Deeper** as a child dive instead of chasing it here. A dive stays sized to one session.

4. **Write the dive note** at `docs/plans/dives/YYYY-MM-DD-<slug>-<section>-<topic>.md` using the skeleton in `plan-standard`. **Proposed section** is the section as the next plan should read, written whole, settled detail only. Label every finding `[V]` or `[I]`.

5. **Hand back.** Reply with the note's path, its Answer, the questions left for the owner with their defaults, and the deeper dives it suggests. Say whether the plan is ready for `/cut-plan` (the dived sections have no blocking questions) or needs more dives first.

Completion for the whole dive: every frontier question is answered, parked with a default, or handed to a child dive under Deeper.
