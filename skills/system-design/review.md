# Design review

The reviewers and how they run are the ones `../plan/review.md` names for a spec review, with this brief and prompt instead. Post each report on the design's pull request.

## The brief

Reviewers have no network or issue access and see only the repo at their commit, so the brief carries the text of everything below that lives elsewhere, pasted whole, never a pointer to it. Give each reviewer:

- the design file at the pull request's head, and the issue's `### Decisions` comment;
- every file and library source its Findings cite, read from the base branch and `node_modules` (installed library source is never in the reviewer's commit);
- `AGENTS.md`, the `software-design` skill and the design rules AGENTS.md's **Agent skills** section names, the plan sections its Precedent names, and the earlier reviews with how each finding was marked.

## The prompt

> Review design v<k> of `<concern>`. Read the code and library source its Findings cite before judging; a claim you can't confirm is a finding. For each dimension, list findings, each with an id, a severity (critical, high, medium or low), the dimension, the section and what to change. A choice the Decisions comment already made is not a finding unless the evidence contradicts it.
>
> - **Framing**: the forces are complete and each is checkable; the precedent is the right size, neither one feature nor the whole system.
> - **Alternatives**: a structurally different option that beats the recommended one on the forces, if one exists; the strongest case against the recommendation.
> - **Failure**: crash, restart, replay, a duplicate or lost request, a partial result, an expired sign-in; the owner can see each one.
> - **Trust**: keys, taint and the VM boundary; what text is stored, where, and for how long.
> - **Fit**: the design uses the real APIs of the code and libraries it names, and the repo's existing patterns.
> - **Shown, not told**: Parts and interfaces draws each new or changed module with its constructor, fields and method signatures, and who holds or calls whom; each option and owner call quotes the source line it rests on, with its `path:line` or link.
> - **Consumers**: each later consumer the Precedent names fits without bending the design.
> - **Depth**: by the `software-design` rules, each module's interface counted whole; each member the top-level object shows, and the outside reader that reads it; each order, index or layout known on both sides of a seam; each split that leaves a caller coordinating parts.
> - **Simplicity**: name each part no force needs, as a cut. A finding that adds machinery names the force that needs it.
>
> Check each earlier finding: closed, still open or moot. End with a verdict: approve, changes requested, or owner call needed (a choice between sound options the design can't make for the owner). Under 800 words.

## Acting on it

- Post each report as its own pull request comment, headed `### <reviewer> review of design v<k>`.
- Mark each finding **act**, **dismiss** or **owner**, each with a one-line reason. Check a critical or high finding against the code before it changes the design.
- An act finding means a new version and the one re-review. Owner findings join the owner calls.
