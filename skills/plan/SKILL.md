---
name: plan
description: Plan a change before building it, from a picture of the goal to the owner's approval of a spec version. Use first for every change, with an issue or without one, or for /plan.
---

# Plan

Runs the Plan steps in the `playbooks` skill's [plan-to-retro.md](../playbooks/plan-to-retro.md) and stops at its ✋. Every change on plan-to-retro starts here, however small (a quick edit's plan is its pull request body, as [quick-edit.md](../playbooks/quick-edit.md) says), so the owner and the agent share one picture of the goal before code is written; a one-line change gets a spec of a few lines.

**The record** is the issue, or with no issue the draft pull request, as the tracker doc's **The record** defines it; "the issue" below means whichever holds it.

## Steps

Copy these into your todo list word for word. A skipped step stays there as `skip: <reason>`. A step counts as done only when its evidence is posted on the issue.

1. **Enter.** With no issue, open the draft pull request as **The record** says. Otherwise set `plan`, whatever the label was. Read the issue as in the tracker doc's **Read an issue**, and start at the first step its comments don't already show done.
2. **Not built or rejected.** Search the code by domain concept, and read `.out-of-scope/`. If it's already built or was rejected, set `needs-you` and tell the owner, with the pointer. The owner decides whether it closes.
3. **Repro, bugs only.** Write a failing test or script that reproduces the bug. Post it with its output and the expected result. It becomes Build's first commit, and the spec's Checks list it.
4. **Find what's missing.** List what the issue leaves unspecified, then sort each item:
   - a fact, or behaviour you can see by running something: look it up or run it, with subagents in parallel. Never ask the owner;
   - a fact only the owner has (what they own, have set up or have already decided, such as an account or a domain): ask for that fact in one plain question, and make the call it settles yourself;
   - a design choice or a review pattern: find how at least two established systems or tools solve it, from their docs or source, and cite them. Our own code alone is not evidence;
   - a part that sets a precedent (a first use, a new boundary between apps, a new durable kind, as the `system-design` skill defines them) with no approved design in `docs/designs/`: stop, set `needs-you`, and propose to the owner a `Design:` issue run with `/system-design`, splitting off the parts of this issue that don't depend on it. Never settle a precedent inside a spec;
   - a reversible call you're confident about: decide it, and record it in Decisions as an assumption;
   - a product or taste call: it goes on the page below. If none are left, skip step 5.
5. **One page of owner calls.** Publish one page (a `show` widget in agent-os, an Artifact elsewhere) holding every call whose prerequisites are settled.
   - Diagrams first. Each call opens with a diagram of what it changes, captioned in a line or two; prose only where no picture fits. Draw them as the `diagram-design` skill says.
   - Each call stands alone and can be answered on a phone, without opening code.
   - Two to four options, each with a one-line consequence. Each option quotes the source line it rests on, with its `path:line` or link; a screenshot or measured result is cited by its saved file. One is recommended, and "I recommend" alone is not evidence. The owner will mostly take the recommendation, so make it cheap to check.
   - Mark the calls that can't be undone.
   - A tap answers. Variants behind a switcher only when a picture is cheaper than prose.
6. **Decisions.** Post or update one `### Decisions` comment: one line per call, with the answer, who made it, and what it applies to. A later session resumes from it and never asks a recorded call again.
7. **Spec.** Post the spec below as one `### Spec v<k>` comment. A new version edits that comment in place: it holds only the latest version, with no earlier text or change notes, since every agent that reads the issue loads it. GitHub's edit history keeps the old ones. A new version needs a new review and approval, except a last-round fix, as [review.md](review.md)'s **Rounds** says.
8. **Review by two of Opus, Sol and Grok**, for every spec however small. The two families that didn't write the spec each review it on their own, as in [review.md](review.md): one review, and one re-review only when a verified BLOCK_PLAN changed it. A review of an older version doesn't count.
9. **✋ Approval.** Set `needs-you` and ask as the `ask-owner` skill says, with a link to a page of the spec (a `show` widget in agent-os, an Artifact elsewhere), drawn with the `diagram-design` skill, skipping its **Confirm before drawing** pause, plus any blocking finding that was dismissed. Never send the owner a GitHub issue or comment link to read. The owner approves in plain words, such as "approve the spec", in reply to the ask that showed a version; record that version as `Approved: spec v<k>` in Decisions with a link to their words, with the line inline in the `gh` command that posts it (`--body` or `-f body=`, not a body file), since the castle's rings read it there. If the spec changed after that ask, ask again. Never approve for the owner.

## The spec

Short: agents follow long plans less. A spec holds interfaces, decisions and files, never bodies or wiring, unless an algorithm isn't settled by its signature and tests.

```markdown
### Spec v<k>

## Problem
<a few lines>

## Solution
<a few lines>

## Interfaces
<only when the work sets a pattern, as the tier command in AGENTS.md's **Agent skills** section decides (or your judgement, where it names none), and no approved `system-design` doc covers it: a Mermaid `classDiagram` of each module added or changed (its constructor, fields and methods with their signatures, and an arrow for each one that holds or calls another, with no logic or method bodies), then the decision each hides in one line. The owner approves it with the spec.>

## Steps
- [ ] Step 1. <one change>
  - Files (expected): <paths; new ones marked new>
  - Evidence: <what proves it done>

## Risks
<the fact the change is safe because of (two at most), each with the test or verification check under Checks that proves it on the real code; then each other risk in one line, or "none known">

## Checks
**Tests.** <the failing repro or acceptance test first, then each test file and the case it gains. The whole suite runs.>
**Verification.** <each check: a scenario on the real thing, the evidence it saves, and "Pass when ...". The verify skill runs it. Browser end-to-end only for user-facing work.>

## Stop rule
If a check conflicts with the spec or can't be met, stop, set `needs-you` and ask as the `ask-owner` skill says. Don't work around it. After two fix rounds that both fail, stop the same way.

## Docs it changes
<paths, or "none">

## Out of scope
- <feature or area>

## Open questions
- Q<n> <question>? Default: <answer>. <"Can't be undone" when true.>
```

Build may add tests but may not weaken or delete an approved check, and review diffs every approved check file against the spec. Files touched outside the expected list are recorded as changes in Build's "Matches the plan", not failures.
