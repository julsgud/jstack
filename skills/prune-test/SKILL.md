---
name: prune-test
description: 'Find tests worth deleting: two of Opus, Sol and Grok, from the model families other than the session''s, each audit the suites on their own for config checks, duplicates, library tests and implementation details, and only cuts they both agree on (or the owner picks) are made, with coverage rechecked. Use when the user asks to prune, trim or slim the tests.'
---

A test earns its place by catching a behavior change nothing else catches. This skill finds the ones
that don't, and deletes them only after the owner says which.

## 1. Scope and count

- The suites are every test suite in the repo unless the user names some. Count tests per file so the report can say what it saves.

## 2. Two auditors, separately and read-only

The auditors are the two families other than the one running this skill, picked and prompted as the
`review` skill says, which a repo that starts reviewers its own way overrides: on the Mac mini, two of Opus
(`claude --print --model claude-opus-5-5 --permission-mode dontAsk --allowedTools 'Read,Grep,Glob' --no-session-persistence`),
Sol (`codex exec --model gpt-6.1-sol --sandbox read-only -`) and Grok
(`grok --model grok-4.7 --permission-mode dontAsk --no-subagents --disable-web-search --prompt-file <file>`).
Give both the same brief, after the `review` skill's [reviewer.md](../review/reviewer.md), in parallel: on stdin, or for Grok in the prompt file. A headless Grok run ends at
the first shell command it may not run, so its brief says to read with its own tools only.

> Audit these suites for tests to delete. Recommend a test only if it is: (1) a **config or constant
> check**, asserting a value written in source or config rather than behavior; (2) a **duplicate** of
> behavior another test proves at the same or a higher level (name it); (3) a test of **library or
> framework behavior**, not our code; (4) an **implementation detail** that breaks on a harmless
> refactor; or (5) **trivial**, restating a one-line function. Keep anything guarding a call AGENTS.md lists
> under **Review judgement calls**, or a fixed bug. Reply with a table: file, test name, category, covered by, confidence (high, medium, low). Be
> strict: list only what you'd defend.

## 3. Report, then wait

- Merge the two tables into three groups: cuts both agree on, cuts only one proposes (high
  confidence first), and disagreements, each with every reason. A cut needs both auditors, or the
  owner's pick.
- Bring the owner the counts and a recommendation, with the two tables attached. Delete nothing until
  they say which groups to cut.

## 4. Cut and prove

- Delete the chosen tests, and a whole file once it's empty.
- Rerun every affected suite, and any coverage gate AGENTS.md's **Checks** names that the change could touch. If a gate drops below its line, restore the test that held it and say so.
- Commit the cuts with the before and after counts and the coverage numbers.
