---
name: verify
description: Runs the spec's Verification checks in one fresh session, on Opus, Sol or Grok from a family that did not write the change. Use when Build checks the spec's verification, or the user asks to verify a change.
---

One verifier runs the checks under the spec's Verification heading. It comes from a model family that did not write the change. It reports pass or fail. It leaves style, depth, and the wording of the spec to the review skills.

## Who starts it

The agent that built the change commits and pushes, then starts one fresh session that runs the brief below, plus the spec's Verification section. Where AGENTS.md's **Agent skills** section says this repo starts verifiers its own way, start it that way. A verifier starts no agents.

## The brief

Run only the checks in the spec's Verification section.

For each check, run the scenario. A check on the real system runs the way AGENTS.md's **Agent skills** section says, never against production. Record pass or fail. Quote the "Pass when" line. Quote the output that meets it or misses it.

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

When AGENTS.md's **Agent skills** section names a commit status that records verification, that
status is the record CI reads, and the comment below is its readable summary.

Whoever started the verifier posts its answer on the pull request as one comment headed
`### Verify of <short head>: <pass|fail|incomplete>`: `pass` when every check passed, `fail` when one
failed, and `incomplete` when one could not be judged. The `review` skill looks for a `pass` on the
head before it starts.
