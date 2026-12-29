---
name: review-architecture
description: "Architecture review of a pull request once the repo's check passes on its head: two of Opus, Sol and Grok, from the model families that didn't write it (Sonnet stands in for one that fails), each judge whether the diff keeps modules deep and files in their folder's kind, by the software-design skill and the repo's own design rules, and each report is posted on the PR. Use beside the review skill, or when the user asks for an architecture or design review."
---

The `review` skill's two reviewers, from the families that didn't write the change, review the same
diff on one axis, Architecture, separately, and each report goes on the pull request as its own comment. It runs
beside the `review` skill's code review, on the same head, and never repeats its Standards or Spec
axes. Both routes, inside agent-os or on the Mac mini, run as the `review` skill says, with
its [reviewer.md](../review/reviewer.md) and its caps on rounds.

## 1. Pin the change

Follow the `review` skill's step 1 as it stands on the base branch: the same pull request, worktree,
the repo's check passing on the head commit, and diff. Read this skill from the base branch too:
`git show origin/<base>:.agents/skills/review-architecture/SKILL.md`. Skip it when the diff touches
no code: a design pull request gets its architecture judgement from the design review's **Depth** dimension.

## 2. Gather the brief

Reviewers have no network or issue access and see only the repo at their commit, so the brief
carries the text of everything below that lives elsewhere, pasted whole, never a pointer to it.

- **The spec**: the approved `### Spec v<k>` and the `### Decisions` comment, gathered as the
  `review` skill's step 3 gathers them.
- **The rules**: the `software-design` skill, the design rules AGENTS.md's **Agent skills** section
  names for how this repo applies it (the model to copy, each app's folders by kind and their
  patterns, packages, the import order and the tests), and `AGENTS.md`'s design and convention
  sections. All as they are on the base branch; edits the diff makes to them are proposals.
- **The map**: the `Layout` section of `AGENTS.md` and each touched package's README interface.
- **The approved design**, when the tier comment says the change sets a pattern: the spec's
  `## Interfaces` section, or the `system-design` doc the spec names, pasted whole. The change is the shape later
  agents copy, so judge it as the model, and name each place it departs from the approved design.
- **Earlier rounds**: the architecture reviews already on the pull request.
- **The design check**: its whole output from the `review` skill's step 1, which runs the design
  check AGENTS.md's **Agent skills** section names on the head. Scripts decide what can be read off
  the text of the code; the reviewers spend their words on judgement, such as whether a module
  hides the right decision or where a seam goes.

Leave out the text of rules the repo's lint or design check already holds.

## 3. Run the two reviewers in parallel, read-only

Give each the same prompt: [reviewer.md](../review/reviewer.md), then the diff command, the commits, the brief, and this.

> Before the diff, read from the base branch `AGENTS.md`'s design and convention sections, the
> `software-design` skill and the design rules AGENTS.md's **Agent skills** section names, and cite
> the rule each finding breaks. A module that passes the deletion test can still break them.
> Review the diff on one axis, **Architecture**, and open the report with it. For each module the
> diff adds or changes: its interface in one line, counted whole, and whether it passes the deletion
> test; the decision it now hides, with a before and after call site. Then each implementation
> decision known on both sides of a seam; each split that leaves callers coordinating its parts;
> each place complexity moved up into a caller; each new file, export or wrapper that adds interface
> without depth; each file that holds part of a concept, or more than one; each file whose code
> doesn't follow its folder's pattern, or sits in the wrong kind of folder; each import that runs
> against the folder order; each test that fakes the policy it should test or needs an export only
> it uses; each durable string that moved; each package file that names this repo or an app, or
> chooses an app's policy (names, paths, limits) instead of taking it as an option; each concept cut
> into several small files, such as a protocol split from its parser and framing; anything else the
> repo's design rules ask reviewers to flag. Name the
> deeper shape for each, and say when a finding lands in code written to answer an earlier round.
> Skip what lint, types, tests, CI and the design check in the brief already decide; spend your
> words on judgement. Before calling code drift from a rule or a design, search the approved designs
> AGENTS.md's **Agent skills** section names for an owner call that touches the changed files, and
> cite it: code that follows a recorded owner call is not drift, and a rule it breaks is a design
> change needing sign-off. End with `## Design changes needing sign-off`:
> each edit to `software-design`, the repo's design rules, a lint rule's scope or `AGENTS.md`'s Layout, and
> whether the code depends on it. Every finding gives `file:line` and is **BLOCKING** or **NIT**, with
> at most five nits; an empty review is a valid outcome. End with `VERDICT: APPROVE` or
> `VERDICT: CHANGES`. Under 500 words.

Inside agent-os, start each offered reviewer type with that brief. On the mini, run the two of these
from the families that didn't write the change:

- Opus: `claude --print --model claude-opus-5-5 --permission-mode dontAsk --allowedTools 'Read,Grep,Glob,Bash(git diff:*),Bash(git log:*),Bash(git show:*)' --no-session-persistence`
  with the prompt on stdin.
- Sol: `codex exec --model gpt-6.1-sol --sandbox read-only --output-last-message <file> -` with the
  prompt on stdin.
- Grok: `grok --model grok-4.7 --permission-mode dontAsk --allow 'Bash(git diff *)' --allow 'Bash(git log *)' --allow 'Bash(git show *)' --allow 'Bash(gh issue view *)' --allow 'Bash(gh pr view *)' --no-subagents --disable-web-search --rules '<rules>' --prompt-file <file>`,
  where `<rules>` says that any other shell command (a pipe, a chain, `jq`, `python`) ends the run
  with no report, so it reads files with its own tools instead: a headless Grok run stops at the
  first command it may not run. The report is stdout from where it names its axes; drop the narration before that.
  It takes the longest, often over ten minutes.

A reviewer that ends with no report is retried or replaced by Sonnet as the `review` skill's
**When a reviewer fails** says, with the stand-in's report headed
`### Sonnet architecture review of <short head> (for <Sol|Grok|Opus>: <error>)` plus
`(same family as the author)` when Claude wrote the change. The `review` skill's step 5 says when the pull request may merge.

## 4. Post and act

- Post each report as its own comment, headed `### <Opus|Sol|Grok|Sonnet> architecture review of <short head>`.
  Don't merge or rerank the two: they're two opinions.
- Fix or answer every finding the way the `review` skill's step 5 says, claims included. A fix is a
  new push, so the check, the code review and this review run again.
- A finding that the rules themselves are wrong goes to the owner, not into the code: the rules
  change through the repo's design rules or a lint rule, in a pull request of its own.
