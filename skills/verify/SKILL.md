---
name: verify
description: Runs the spec's Verification checks in one fresh session, on Opus, Sol or Grok from a family that did not write the change. Use when Build checks the spec's verification, or the user asks to verify a change.
---

One verifier runs the checks under the spec's Verification heading. It comes from a model family that did not write the change. It reports pass or fail. It leaves style, depth, and the wording of the spec to the review skills.

## Who starts it

Inside agent-os, the chef de partie commits and pushes, writes the pull request base's sha to `/workspace/.review-base` after `git fetch github <base>`, and starts one verifier type it is offered, without `background`. The task is the brief below, plus the spec's Verification section.

A browser check is a browser commis the chef de partie starts. A verifier starts no agents.

Anywhere else, a fresh session runs the brief below. Reviewer types have no network and do not run the build or the tests, so they cannot run these checks.

## The brief

Run only the checks in the spec's Verification section.

For each check, run the scenario. A check on the real system runs the way AGENTS.md's **Agent skills** section says, never against production: inside agent-os, call the `verify` tool. Record pass or fail. Quote the "Pass when" line. Quote the output that meets it or misses it. Save that output under `/workspace/outbox`.

Do not edit, commit, or push.

The answer is one block per check.

```
Check: <the check's name>
Result: pass or fail
Pass when: <the line from the spec>
Output: <what the command printed>
```

A check you could not run is a fail. Put the reason in Output.

## The report on the pull request

The record is the `verify` commit status the host posts on the head after a full check: production
agent-os after a castle verify run with no scenarios named, or `bun run verify` with none named on the
host. CI reads that. The comment below is the
readable summary, and stands in for the status only while statuses roll out.

Whoever started the verifier posts its answer on the pull request as one comment headed
`### Verify of <short head>: <pass|fail|incomplete>`: `pass` when every check passed, `fail` when one
failed, and `incomplete` when one could not be judged. The `review` skill looks for a `pass` on the
head before it starts.
