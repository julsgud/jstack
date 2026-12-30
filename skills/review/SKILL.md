---
name: review
description: "Code review of a pull request once the repo's check, and its verification when the spec has one, pass on its head: two of Opus, Sol and Grok, from the model families that didn't write it (Sonnet stands in for one that fails), each judge the diff on two axes, Standards (does it follow this repo's documented standards?) and Spec (does it do what its spec issue asked?), each report is posted on the PR, and the review-architecture skill runs beside it. Use when a PR is ready for review, or the user asks for a review."
---

The reviewers are Opus (`claude-opus-5-5`), Sol (`gpt-6.1-sol`) and Grok (`grok-4.7`), and the
model family that wrote the change doesn't review it, so every review gets the other two. The one
exception is a reviewer that fails: Sonnet stands in for it, whoever wrote the change (step 4). A change
written on Opus (a Claude session) gets Sol and Grok; one written on Sol (a Codex session, or agent-os
on its default model) gets Opus and Grok. The two review the same diff on the same two axes,
separately, and each report goes on the pull request as its own comment. The architecture review is
its own skill, `review-architecture`, with the same reviewers: run it on the same head once this
review's reports are posted. The two kinds stay apart so each reviewer keeps one point of view per
pass.

Both routes give a reviewer the same words: [reviewer.md](reviewer.md), then this skill's brief.
Inside agent-os the reviewer type's prompt already holds those rules.

- **Inside agent-os**, a chef de partie starts the reviewer types it is offered, which agent-os
  already narrows to the two other families, as its type prompt says; `sonnet-reviewer` is offered
  too, and waits for Grok to fail. Each starts at its commit, with
  the local branch `base` at the commit in `/workspace/.review-base`, and has no network. Read
  `origin/<base>` below as `base`, and `origin` as the remote `github`.
- **Anywhere else**, the session runs the two CLIs below on the owner's Mac mini.

## 1. Pin the change

- Every agent gets its own pull request reviewed. Outside agent-os, the reviewers run on the owner's
  Mac mini, where `claude`, `codex` and `grok` are signed in, so a session missing them, such as a
  cloud session, asks the project's coordinator session (`send_message` to `@parent`) to run this
  review in a session on the mini, naming the pull request and the family that wrote it, and waits
  for the two reports. A reviewer whose
  CLI is missing or signed out is named in the report back, never installed or signed in. It never asks the owner to move or paste anything.
- The pull request is the one named, or else the current branch's:
  `gh pr view [<number>] --json number,baseRefName,headRefOid,body`. Pass `<number>` to every later
  `gh` command.
- The review follows this skill as it stands on the base branch: `git fetch origin <base>`, then
  `git show origin/<base>:.agents/skills/review/SKILL.md`. The reviewers' prompt is built from that
  copy, so a stale checkout can't drop an axis.
- On the mini, work in a worktree of your own, never in the owner's checkout: don't check out, pull
  or switch branches there. A session that already has its own worktree on the pull request's
  branch reviews from it. Otherwise `git fetch origin <branch>`, then
  `git worktree add ../<repo>-review-<number> <head>` and install its dependencies, and push a fix
  from it with `git push origin HEAD:<branch>`. Remove a worktree you added
  (`git worktree remove --force ../<repo>-review-<number>`) once this round is done with it: every
  report posted, and every finding fixed and pushed from it or answered. Remove it before your
  session ends in any case, even when the pull request stays open: each one is hundreds of
  megabytes, and a session that ends before the merge leaves it behind for good. Add it again for a
  later round.
- Confirm the repo's check passed on that head commit, without running it again, in a form AGENTS.md's
  **Agent skills** section says a pass shows.
  Run it in the worktree only when there is none. If anything is red, stop and fix it; a review of
  a red build is wasted. The pull request is still a draft, so CI hasn't run.
- Run the design check AGENTS.md's **Agent skills** section names, on the head in the worktree, even
  when the repo's check already ran it, and keep its whole output for the brief: what each rule
  checked, what failed and the known exceptions it allows. A repo that names none has no design
  check, and the brief says so.
- When the spec has a Verification check, confirm a `### Verify of <short head>: pass` comment for
  that head is on the pull request. Without one, stop: verification comes first, as Build step 3 in the
  `playbooks` skill's [plan-to-retro.md](../playbooks/plan-to-retro.md) says, and a review of an unverified head is
  done again after the fixes verify brings.
- The diff is `git diff origin/<base>...<head>` with `git log origin/<base>..<head> --oneline`. Stop if
  it is empty.
- Tier the change before the reviewers start. Read the door from the body's Merge Danger
  (`**Door:** one-way` or `two-way`; leave it out when the body names none), run
  the tier command AGENTS.md's **Agent skills** section names with `origin/<base> <head> [--door <door>]`,
  and post its output as a comment headed `### Tier of <short head>`. With no tier command, judge it
  yourself and say so. **Sensitive** means the owner may read the whole diff;
  **sets a pattern** means the owner signed off its design with the spec, and the architecture
  review checks the change against it. The agent that worked the pull request marks it ready once every
  finding is answered, which runs CI once, and merges it only on a go, as step 5 says.

## 2. Run the repo's extra suites

- AGENTS.md's **Agent skills** section may name suites that CI skips, each with the paths that
  trigger it. When the diff touches those paths, run the suite in the worktree as it says.
- Put the outcome in the pull request, as a comment headed `### <suite> on <short head>` with its
  summary. A suite passes only when every test passed and none skipped.

## 3. Gather the brief

Reviewers have no network or issue access and see only the repo at their commit, so the brief
carries the text of everything below that lives elsewhere, pasted whole, never a pointer to it.
Paste the spec directly, never through a substitution step, so the reviewer reads its words.

- **The spec**: the issue the description names (`Spec: #<n>`), read as in the `plan` skill's
  [issue-tracker.md](../plan/issue-tracker.md) **Read an issue**: the `### Spec v<k>` comment the `### Decisions` comment names as approved, and the
  `### Decisions` comment. With `Spec: this pull request`, the same two comments on the pull
  request itself (the tracker doc's **The record**). A description that says `Playbook: quick-edit` is its own spec, as the
  `playbooks` skill's [quick-edit.md](../playbooks/quick-edit.md) says: review against it, with no
  approval needed. Otherwise, when the description names neither, or the record it names has no approved
  `### Spec v<k>`, the review stops before step 4 and posts one comment saying the pull request has
  no spec: run `/plan` first. A change that weakens or deletes a check the spec approved is a Spec
  finding; added tests are fine. The plans in `docs/plans/` and
  `GLOSSARY.md` count as they are on the base branch. Edits the diff makes to them are proposals.
- **The standards**: `AGENTS.md` whole, as it is on the base branch (its design, documentation and
  convention sections are the owner's standing rules), the rules and smells below, and nothing a
  tool already enforces. Module depth and folders belong to `review-architecture`, not to this brief.
- **The design check**: its output from step 1, whole. Scripts decide what can be read off the text
  of the code; the reviewers judge only what a script can't.
- **Earlier rounds**: the review comments already on the pull request, so a reviewer can tell when a
  finding lands in code written to answer one of them.

## 4. Run the two reviewers in parallel, read-only

Give each the same prompt: [reviewer.md](reviewer.md), then the diff command, the commits, the spec, the
standards, the earlier rounds, and this brief.

> You review a change another agent wrote, on two axes kept separate, and open the report with the
> axes you ran. Before the diff, read from the base branch `AGENTS.md` whole
> (`git show origin/<base>:AGENTS.md`), the `software-design` skill and
> the design rules AGENTS.md's **Agent skills** section names, and cite the rule each Standards finding breaks. Report a problem only if this change introduced it and it isn't the intended change;
> problems that were already there go under **Noted**. **Standards**: each place the diff breaks a
> documented standard, citing it, and each smell from the list, labelled a judgement call. Leave
> module depth, seams and folder placement to the architecture review. **Spec**: requirements
> missing or partial, behavior nobody asked for, and requirements that look implemented but wrong,
> each quoting the spec. A requirement missing or partial, a spec step marked done that the diff
> doesn't do, or a spec check absent from the tests is always **BLOCKING**. Every finding gives `file:line`, the input that triggers it, and what is
> expected against what happens, and is **BLOCKING** or **NIT**, with at most five nits. A **BLOCKING** finding on behavior also names the test or command that would show it fail. Skip what
> lint, types, tests, CI and the design check in the brief already decide, and skip style, praise and
> "worth confirming": what you can't show stays out. Before calling code drift from a rule or a
> design, search the approved designs AGENTS.md's **Agent skills** section names for an owner call
> that touches the changed files, and cite it: code that follows a recorded owner call is not drift,
> and a rule it breaks is a design change needing sign-off. Say when a finding lands in code written to answer an earlier round. An empty
> review is a valid outcome. End with `## Spec changes needing sign-off` (each edit to a plan or the
> glossary, what changed and whether the code depends on it), then `## What I checked`, then
> `VERDICT: APPROVE` or `VERDICT: CHANGES`. Under 600 words.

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

### When a reviewer fails

A reviewer fails when it ends with no report: a limit or credit error (402, balance exhausted, 429),
a `model_error`, a crash, a timeout, or a CLI that is missing or signed out. Nothing waits on a
limit, a balance or the owner: each failed reviewer is replaced or dropped at once, as below.

- **On the mini**, take each failed reviewer on its own. A limit or credit error, or a missing or
  signed-out CLI, gets no retry; any other failure gets one. If it still has no report, Sonnet stands
  in for it with the same prompt: the Opus command with `--model claude-sonnet-5-5`. It stands in
  even when Claude wrote the change: a review from the author's family beats a pull request waiting
  on credit. A stand-in that fails is not retried, and that reviewer's place stays empty.
- **Inside agent-os**, a reviewer is restarted only as the chef de partie's prompt says. When Grok
  still has no report, `sonnet-reviewer` stands in for it, once. Sonnet stands in only for Grok, so
  any other reviewer with no report leaves its place empty.
- **Enough reports.** One report, the reviewer's own or a stand-in's, is enough for each review
  (code, and architecture) of that head. With none for a review, the pull request doesn't merge: tell the owner (inside agent-os, your parent) which
  reviewers failed and why.
- **The record.** A stand-in's report is headed
  `### Sonnet code review of <short head> (for <Sol|Grok|Opus>: <error>)`, plus
  `(same family as the author)` when Claude wrote the change. Every failure, on either route, adds
  one line to the spec's `### Decisions` comment (the pull request's own, when the spec is the pull
  request) naming the reviewer that failed, its error, and who stood in or that its place stayed
  empty.

## 5. Post and act

- A pull request merges only once both code review reports and both `review-architecture` reports
  are posted for its head commit, or as many as step 4's **When a reviewer fails** leaves (a
  stand-in's report counts), and, when step 2 applies, each suite's comment shows it passing on that commit.
- **A go before every merge.** Nothing merges on CI or reviews alone. Once CI is green on
  the head and every finding is answered, set `needs-you`, ask for the go (a chef de partie asks its sous chef, as its prompt says; anyone else asks the owner as the `ask-owner` skill says), and draw a page of the code (a
  `show` widget in agent-os, an Artifact elsewhere): every changed line of the diff, file by file with
  a one-line caption each, a sensitive change's sensitive files first, and lockfiles, generated
  files, binaries and files over 3000 changed lines named but not shown. Above the code it says what
  the change does, its tier, CI on the head, and each blocking finding with how it was answered. In
  agent-os, draw the code with `show`'s `diff` rather than pasting it: `base` the sha in
  `/workspace/.review-base`, `head` the head sha, and `files` a caption for each file, sensitive files
  first; `html` holds only the part above the code. Never send a GitHub link in its place. Merge only
  after a go for that head from the owner, or from the sous chef or the chef above you (outside
  agent-os, the coordinator session), and record `Go: <short head> (<who>)` in the `### Decisions`
  comment with a link to their words. A push after the go needs a new page and a new go.
- Post each report as its own comment, headed `### <Opus|Sol|Grok|Sonnet> code review of <short head>`. Don't
  merge or rerank the two: they're two opinions, and each keeps its two axes apart.
- Check each blocking finding against the code yourself before acting on it, merging duplicates. A
  finding only one reviewer raised stays if it holds up: there is no majority vote.
- **A run settles a blocking finding, not an argument.** When a test, a script or a command could
  show it, run that on the head before you fix or answer it (writing it yourself when the reviewer
  named none, and never against production), and paste the output in the answer: a run that shows
  the failure keeps it blocking until a fix makes the same run pass, and a run that doesn't answers
  it. Answer in words only a finding no run can show, such as a standards or design judgement, and
  ask its reviewer to read the answer in the re-review. One its reviewer still holds after that
  goes to the owner as a call.
- Fix or answer every finding on the pull request. Before changing code, in whichever checkout:
  - Read the pull request's comments. If another session's `Taking` claim covers your files and no
    push has come after it, wait for that push or take other files.
  - Bring your checkout to the branch's latest head: `git fetch origin <branch>`; when `HEAD`
    differs from `origin/<branch>`, push or drop your own commits first, then
    `git checkout --detach origin/<branch>` and install its dependencies.
  - Comment `Taking <what> on <branch> from <sha>` with that head.

  A fix is a new push, so the check runs again and the reviewers re-review the fix commits.
- **Rounds.** One review, then one re-review of the fix commits. A second re-review runs only when
  the first found a new blocking finding, and nits never open a round. What is still open after that
  goes to the owner.
- **Stop the loop on churn.** When two rounds running, of either kind, find problems in code
  written to answer earlier rounds, stop patching: take the design to the owner, and review again once they've decided.

## What to judge

These are the judgement calls no tool checks. The repo's own calls, listed in AGENTS.md's
**Agent skills** section, come first.

- **The tests.** Do they prove what the description claims, and would they fail if the change were
  reverted? A test waits on the event it needs, never on time. Code shaped to keep a test passing
  is a finding under `software-design` rule 11.
- **Credentials.** They come from the environment only and are never logged.
- **Plans change only through a cut.** A diff that edits `docs/plans/<slug>.md` in a pull request that
  doesn't say it's a `/cut-plan` cut is a hand edit. Only a rename of the file, or a fix to a link
  that no longer resolves, skips the cut.

Smells, always judgement calls, and overridden by any documented standard: a name that hides what it
holds; duplicated logic; a function more interested in another module's data than its own; fields
that always travel together; a primitive standing in for a domain concept; the same switch in several
places; one change scattered across many files; one file changed for unrelated reasons; abstraction
for a need the spec doesn't have; a function that only delegates.
