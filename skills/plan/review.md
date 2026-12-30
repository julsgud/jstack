# Spec review (Plan step 4)

Two reviewers each review one spec version, separately: two of Opus, Sol and Grok, from the model families that didn't write the spec, as `review/SKILL.md` picks them. Run them the way that skill runs its reviewers, with the reviewer rules in the `review` skill's [reviewer.md](../review/reviewer.md) first and this brief instead of the code review brief. Inside agent-os, a chef de partie writes main's sha to `/workspace/.review-base` and starts the reviewer types it is offered. Anywhere else, a session without `claude`, `codex` and `grok` asks the coordinator to run them on the owner's Mac mini, with the commands in that skill's step 4.

## The brief

Reviewers have no network or issue access and see only the repo at their commit, so the brief carries the record's text inline, never a pointer to it. Give each reviewer:
- pasted whole, the record ([issue-tracker.md](issue-tracker.md)'s **The record**), read as in its **Read an issue**, with its `### Decisions` comment and the `### Spec v<k>` comment under review;
- every file the spec names, read from main, and pasted whole when it isn't in the reviewer's commit;
- `AGENTS.md`.

Leave out the author's reasoning and earlier review prose. A re-review gets the spec diff and the table of earlier findings with their status instead.

## The prompt

> You review spec v<k> of issue #<n>, not a diff. The goal, the Decisions comment and any approved design the spec cites are fixed: don't question them. Check each dimension:
>
> - **Solves it**: every part of the Problem has a step, and the steps add up to the Solution.
> - **Scope**: nothing that belongs in another issue; Out of scope is honest. Name any step, tool or mechanism that no line of the Problem or Decisions needs, as a cut.
> - **Fits the code**: the files and code each step relies on exist as the spec says, and new code reuses existing paths.
> - **Risk**: state across a failure or restart, replay, and anything that can't be undone.
> - **Checks**: each "Pass when" can fail, and each verification runs the real thing.
> - **Security**: keys, taint and the VM boundary stay as they are, or the spec says how they change.
>
> Each finding has an id, a severity (critical, high, medium or low), the dimension, the spec line, evidence (a spec quote or `file:line` on main), what goes wrong, and **BLOCK_PLAN** or **BUILD_CHECK**. BLOCK_PLAN means an implementation could follow this spec and still break a requirement, an interface, an invariant across restart, an irreversible step or a security boundary. Everything else is BUILD_CHECK and goes to Build. Don't ask for code bodies, lock order, ref names or test wiring unless they change one of those. Read the files the spec names, plus a caller when a claim depends on it: what you can't show from the tree isn't a finding. Zero findings is valid, and there is no quota. On a re-review, mark each earlier finding closed, still open or moot. Under 600 words. End with `READY`, `BLOCKED` or `INCOMPLETE`.

## Acting on it

- Post each reviewer's report on the issue as its own comment, headed `### <Opus|Sol|Grok> review of spec v<k>`. A re-review edits that reviewer's comment in place, so the issue holds only the latest report from each.
- Check every BLOCK_PLAN finding against the line it cites. Only one that holds up forces a new spec version; BUILD_CHECKs go into Build's checklist.
- **Rounds.** One review, then one re-review of the change, only when a BLOCK_PLAN changed the spec. Stop early when the re-review repeats the same issues. A BLOCK_PLAN you accept goes into the spec before the approval ask, even in the last round: that version skips a third round, and the ask shows the change and names the reviewer it answers. Anything still disputed goes to the owner at approval, not to a third round.
- Review is done when both reports are in and no BLOCK_PLAN that holds up is left. A dismissed or disputed BLOCK_PLAN is listed for the owner at approval, naming the reviewer still blocked.
