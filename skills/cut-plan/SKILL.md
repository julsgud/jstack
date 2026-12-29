---
name: cut-plan
description: Fold the open dives into the plan, rewritten whole, with their decisions as plan text. Use for /cut-plan.
disable-model-invocation: true
---

# Cut plan

A cut rewrites the **plan** from its current text plus the open dives, whole from the skeleton, never by patching it. Decisions the dives proposed become plan text.

A cut runs only when the owner asks for one by name (`/cut-plan`, "cut the plan"). An ask about a dive, such as "fold this in", edits that dive's note and starts no cut.

Formats and paths: call the Skill tool with `plan-standard` first.

## Steps

1. **Gather.** The plan (`docs/plans/<slug>.md`), every dive in `docs/plans/dives/` that names it, and `GLOSSARY.md`. Completion: a list of the open dives with the section each one targets.

2. **Reconcile.** For each section, take the newest dive's **Proposed section**. Where two dives disagree, or a dive contradicts a recorded decision, that becomes an owner question: call the Skill tool with `grilling`, one round, with your recommended answer for each. Everything else needs no question.

3. **Record decisions.** Each **Proposed decision** goes into its section's text as a plain statement. A decision that reverses an earlier one says so. There are no ADRs.

4. **Rewrite the plan** at `docs/plans/<slug>.md` from the skeleton in `plan-standard`, starting from a blank skeleton:
   - sections without a dive carry over from the old plan;
   - dived sections take the reconciled Proposed section;
   - update each section's Depth and Next;
   - Open questions keep only those still open, each with its default;
   - Sources lists the folded dives by name.

   **Section ids** follow `plan-standard`: sections and questions keep their ids, and a `new: <name>` section and a dive's questions get ids as its rule 5 says.

   **First cut from a plan not in this shape** (no Sections table): name its phases or parts as sections, each at depth `outline` unless a dive covers it; carry each section's settled statements into its text; open questions keep a default; drop rejected options, narrative, logs and exploration (git keeps them). Say in the pull request that this cut restructured the plan.

   The plan holds settled detail only: no changelog, no "what changed", no revision notes, no rejected options.

5. **Close the loop.** Delete each folded dive; git keeps it. Check the plan against `plan-standard`: under 200 lines, every question has a default, no dates or versions in headings.

6. **Hand back for sign-off.** Editing a plan needs the owner's sign-off, so open a pull request with the rewritten plan and the deleted dives. The pull request body, not the plan, says what changed since the last plan. Reply with a page of the sections whose depth moved, the owner questions, and what's next: more dives (name them), or `/plan` for each section that reached `settled`.

Completion for the whole cut: every open dive is folded and deleted, every proposed decision is plan text, and the new plan passes the checks in step 5.
