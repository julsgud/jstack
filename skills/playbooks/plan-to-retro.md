# Plan to retro

Use for every change to a repo that [quick-edit.md](quick-edit.md) doesn't cover: from an idea or an issue, through a merged pull request, to an agreed retro. A precedent (a first use, a new boundary between apps, a new durable kind) first runs Design below.

Plan, Build and Retro each have ordered steps, and this is the only place they and their order live. The skills named in a step say how it is done. ✋ marks a stop for the owner. The issue's phase label (`plan`, `build`, `retro`) and the record are kept as [issue-tracker.md](../plan/issue-tracker.md) says.

## Plan

1. Not already built or rejected: search the code by domain concept and read `.out-of-scope/`.
2. For a bug, a repro: a failing test or script, its output, and what was expected. It becomes Build's first commit.
3. Spec: the steps with the files each is expected to touch, risks, the checks (tests, and verification on the real thing with a pass line), the stop rule, and any glossary or doc it changes. Use `/plan`, which also runs steps 1, 2, 4 and 5. A spec builds on an approved design in `docs/designs/` and never settles a precedent itself.
4. Reviewed by two of Opus, Sol and Grok, from the families that didn't write the spec, against this spec version, with no verified BLOCK_PLAN finding left ([plan/review.md](../plan/review.md)).
5. ✋ Approved by the owner, in reply to the ask that showed that spec version. Record it as an `Approved: spec v<k>` line in the `### Decisions` comment, with a link to the owner's words, as the plan skill says.

## Design

A `Design: <concern>` issue settles a precedent before any spec builds on it. It is labelled `plan`, follows the `system-design` skill's steps in place of Plan's, and closes when the owner merges the design's pull request, with no Build or Retro.

## Build

1. Draft PR whose body says `Part of #<n>`, not `Fixes`, so the merge leaves the issue open for Retro; with no issue, `Spec: this pull request`.
2. Matches the plan: each spec step marked done, changed, partial, dropped or added, with a reason for every one that isn't done. A reason you don't know is the owner's. Re-read the approved spec before each commit. When the owner changes a design call during the build, the commit that changes the code also updates the design doc in `docs/designs/`, and the call goes in Decisions. Tests may be added, but an approved check is never weakened or deleted. When a check conflicts with the spec or can't be met, stop, set `needs-you` and ask as the `ask-owner` skill says; after two rounds that both fail, stop the same way.
3. Checks pass for the head commit: the checks in AGENTS.md's **Agent skills** section, and the spec's verification, run by the verify skill. For a bug, the repro now passes. Verification passes on the head commit before the pull request is marked ready, never after the merge; CI fails a ready pull request whose head has no `### Verify of <short head>: pass` report.
4. Reviewed, once step 3 passes on the head: the `review` and `review-architecture` skills, every finding fixed or answered. No pull request skips review.
5. Marked ready once every review finding is answered, so CI runs once.
6. ✋ The owner says go. Once CI is green on the head, set `needs-you`, draw a page of the code and ask for the go, as the `review` skill's step 5 says. Only a go for that head from the owner, or from the coordinator session above you, merges it, never CI or reviews alone; the agent that worked it then merges it.

## Retro

1. Summary: the problem, what was delivered, and whether the goal was met, in plain words.
2. What happened: where the plan was wrong, review findings that came back, checks that failed, rounds of rework, anything that cost more than it should. Use `/retro`.
3. What changes: each lesson becomes a lint, a test, a skill or `AGENTS.md` change, or a `backlog` issue for one of those. A lesson that changes nothing says why.
4. ✋ The owner agrees, and the issue is closed as completed.

## Rules

- **One ask runs to the next ✋.** Work only on what the owner asked about. Do one phase's steps in order and stop at the next ✋, or sooner when something fails or is unclear. Then set `needs-you` and ask as the `ask-owner` skill says. Never start another phase.
- **Nothing is triggered.** No label, schedule or event starts work.
- **A change resets its review.** A new spec version needs a new review and approval. A push to the PR needs its checks and review again.
- **The phase moves on its ✋.** The owner's approval moves `plan` to `build`, the merge moves `build` to `retro`, and the owner's agreement to the retro closes the issue. An issue dropped in any phase is closed as not planned and skips Retro.
- **Resume from the issue.** Before anything else, read the issue as in [issue-tracker.md](../plan/issue-tracker.md)'s **Read an issue**: its label, Decisions, spec and PR show where it is.
- **Unrelated finds go to the backlog.** File a `backlog` issue and carry on with the current one.
- **Every change is planned.** Plan runs first for every change on this playbook, however small; a one-line change gets a spec of a few lines. A quick edit's plan is its pull request body, as [quick-edit.md](quick-edit.md) says. Work with no issue is planned on its draft pull request, as [issue-tracker.md](../plan/issue-tracker.md)'s **The record** says, and no issue is filed for it.
