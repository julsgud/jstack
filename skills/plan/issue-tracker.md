# Issue tracker: GitHub

Issues and specs live as GitHub issues, on the repo AGENTS.md's **Agent skills** section names. Use the `gh` CLI for all operations.

## Lifecycle

Every issue is in one of five phases, shown by one label. Done is a closed issue.

| Phase   | Label     | Meaning                                                 |
| ------- | --------- | ------------------------------------------------------- |
| Backlog | `backlog` | Captured, not being worked on. Most issues live here.   |
| Plan    | `plan`    | Deciding what to build.                                 |
| Build   | `build`   | Building what the owner approved.                       |
| Retro   | `retro`   | Merged; learning from how it went.                      |
| Done    | closed    | Closed as completed, as not planned, or as a duplicate. |

Two flags sit beside the phase:

- `next`: the few backlog issues the owner wants soon. Only the owner sets or clears it.
- `needs-you`: the issue is waiting on the owner. Set it whenever you stop at a ✋ or are stuck on a decision; clear it when the owner answers.

### Priority

Phase labels say where an issue is; one priority label says how much it matters. Every open issue has exactly one.

| Label | Meaning                                                           |
| ----- | ----------------------------------------------------------------- |
| `P0`  | Broken now: something the owner uses every day fails.             |
| `P1`  | Unblocks the owner's daily use of what this repo builds.          |
| `P2`  | Makes it nicer to use.                                            |
| `P3`  | Later.                                                            |

Give a new issue the priority you judge; the owner can change it. A priority orders the backlog and never starts work.

The phases' ordered steps, their ✋ stops and the rules that move an issue between phases live in the `playbooks` skill's [plan-to-retro.md](../playbooks/plan-to-retro.md). The issue holds the work itself (the `### Decisions` comment, the spec, the reviews, the PR) and its label says the phase.

### The record

The record of a piece of work is its issue, or, with no issue, its draft pull request, whose description then says `Spec: this pull request`. Either way it holds the same comments: one `### Decisions` comment, one `### Spec v<k>` comment with only the latest version, and one comment per reviewer. Read it as in **Read an issue**. Every step, skill and review that reads "the issue" reads the record.

### Queries

- Backlog: `gh issue list --label backlog --state open`
- Next: `gh issue list --label next --state open`
- By priority: `gh issue list --label P0 --state open`, then `P1`, `P2`, `P3`
- Waiting on the owner: `gh issue list --label needs-you --state open`

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments --jq '{number, title, body, labels: [.labels[].name], comments: [(.comments[] | select(.body | test("^### (Decisions|Retro)"))), ([.comments[] | select(.body | startswith("### Spec v"))] | last // empty) | .body]}'`. It keeps the Decisions and Retro comments and the spec, which holds only its latest version (the `plan` skill edits it in place); `last` covers older issues that still have one comment per version. Once the Decisions comment names an approved version, the spec is that `### Spec v<k>` comment, not the body, and the `### Decisions` comment holds the owner's calls. Drop the `--jq` only when the task needs the reviews. For work with no issue, read the pull request the same way: `gh pr view <number>` with the same `--json` and `--jq`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (the database id, `gh api repos/<owner>/<repo>/issues/<child> --jq .id`). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Edit a pull request's description**: `gh pr edit <number> --body-file <file>`. An old `gh` (Debian's 2.46) fails here on GitHub's retired classic projects; there, use `gh api -X PATCH repos/<owner>/<repo>/pulls/<number> -F body=@<file>`.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.
