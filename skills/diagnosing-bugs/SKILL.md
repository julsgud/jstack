---
name: diagnosing-bugs
description: Diagnosis loop for hard bugs and performance regressions. Use when the user says "diagnose"/"debug this", or reports something broken/throwing/failing/slow.
---

# Diagnose a hard bug

A discipline for hard bugs. Skip phases only when explicitly justified.

When exploring the codebase, read `GLOSSARY.md` if it exists, to get a clear mental model of the relevant modules. Check ADRs in the area you are touching.

## Redact secrets

This skill has you show commands, outputs, and captured artifacts. Redact every secret first. Write `<REDACTED>` in its place. Build loops against env vars, so the credential stays in the environment rather than in what you show. Captured artifacts carry auth headers. Quote only the lines that carry the signal.

If the redacted output is not enough to diagnose the bug, say so and ask the user.

## Phase 1. Build a feedback loop

This is the skill. Everything else is mechanical. If you have a tight pass or fail signal for the bug, one that goes red on this bug, you will find the cause. Bisection, hypothesis-testing, and instrumentation all just consume that signal. If you do not have one, no amount of staring at code will save you.

Spend disproportionate effort here. Be aggressive. Be creative. Refuse to give up.

### Construct a loop

Try these ways, in roughly this order.

1. **Failing test.** Put it at whatever seam reaches the bug. Unit, integration, or end to end.
2. **Curl or HTTP script.** Run it against a running dev server.
3. **CLI invocation.** Use a fixture input, and diff stdout against a known-good snapshot.
4. **Headless browser script.** Use Playwright or Puppeteer. Drive the UI and assert on the DOM, the console, or the network.
5. **Replay a captured trace.** Save a real network request, payload, or event log to disk. Replay it through the code path in isolation.
6. **Throwaway harness.** Spin up a minimal subset of the system, one service with mocked deps, that exercises the bug code path with a single function call.
7. **Property or fuzz loop.** If the bug is sometimes wrong output, run 1000 random inputs and look for the failure mode.
8. **Bisection harness.** If the bug appeared between two known states, a commit, a dataset, or a version, automate boot at state X, check, and repeat, so you can `git bisect run` it.
9. **Differential loop.** Run the same input through the old version and the new version, or through two configs, and diff the outputs.
10. **HITL bash script.** Last resort. If a human must click, drive them with `scripts/hitl-loop.template.sh` so the loop is still structured. Captured output feeds back to you.

Build the right feedback loop, and the bug is 90% fixed.

### Tighten the loop

Treat the loop as a product. Once you have a loop, tighten it.

- Can you make it faster? Cache setup, skip unrelated init, and narrow the test scope.
- Can you make the signal sharper? Assert on the specific symptom, not "didn't crash".
- Can you make it more deterministic? Pin time, seed the RNG, isolate the filesystem, and freeze the network.

A 30-second flaky loop is barely better than no loop. A 2-second deterministic one is tight, a debugging superpower.

### Raise the rate of a non-deterministic bug

The goal is not a clean repro but a higher reproduction rate. Loop the trigger 100 times. Parallelise, add stress, narrow timing windows, and inject sleeps. A bug that flakes 50% of the time is debuggable. A bug that flakes 1% of the time is not. Keep raising the rate until it is debuggable.

### Stop when you cannot build a loop

Stop and say so explicitly. List what you tried. Ask the user for one of these. Access to whatever environment reproduces it. A redacted captured artifact, such as a HAR file, a log dump, a core dump, or a screen recording with timestamps. Permission to add temporary production instrumentation. Do not proceed to hypothesise without a loop.

### Finish phase 1 on a tight red loop

Phase 1 is done when the loop is tight and red-capable. You can name one command, a script path, a test invocation, or a curl, that you have already run at least once. Show the invocation and its output, redacted. That command meets all four bars.

- [ ] **Red-capable.** It drives the actual bug code path and asserts the user's exact symptom, so it can go red on this bug and green once fixed. It is not enough that it runs without erroring. It must be able to catch this specific bug.
- [ ] **Deterministic.** It returns the same verdict every run. For flaky bugs, use a pinned, high reproduction rate, as above.
- [ ] **Fast.** Seconds, not minutes.
- [ ] **Agent-runnable.** You can run it unattended. A human is in the loop only via `scripts/hitl-loop.template.sh`.

If you catch yourself reading code to build a theory before this command exists, stop. Jumping straight to a hypothesis is the exact failure this skill prevents. No red-capable command, no Phase 2.

## Phase 2. Reproduce and minimise

Run the loop. Watch it go red as the bug appears.

Confirm all three.

- [ ] The loop produces the failure mode the user described, not a different failure that happens to be nearby. Wrong bug means wrong fix.
- [ ] The failure is reproducible across multiple runs. For non-deterministic bugs, it is reproducible at a high enough rate to debug against.
- [ ] You have captured the exact symptom, the error message, the wrong output, or the slow timing, so later phases can verify the fix actually addresses it.

### Minimise the repro

Once it is red, shrink the repro to the smallest scenario that still goes red. Cut inputs, callers, config, data, and steps one at a time. Re-run the loop after each cut, and keep only what is load-bearing for the failure.

A minimal repro shrinks the hypothesis space in Phase 3, because fewer moving parts are left to suspect. It becomes the clean regression test in Phase 5.

You are done when every remaining element is load-bearing. Removing any one of them makes the loop go green.

Do not proceed until you have reproduced and minimised.

## Phase 3. Hypothesise

Generate 3 to 5 ranked hypotheses before testing any of them. Single-hypothesis generation anchors on the first plausible idea.

Each hypothesis must be falsifiable. State the prediction it makes.

> Format: "If <X> is the cause, then <changing Y> will make the bug disappear / <changing Z> will make it worse."

If you cannot state the prediction, the hypothesis is a vibe. Discard it or sharpen it.

Show the ranked list to the user before testing. They often have domain knowledge that re-ranks instantly, such as "we just deployed a change to #3", or they know hypotheses they have already ruled out. It is a cheap checkpoint and a big time saver. Do not block on it. Proceed with your ranking if the user is AFK.

## Phase 4. Instrument

Each probe must map to a specific prediction from Phase 3. Change one variable at a time.

Prefer tools in this order.

1. **Debugger or REPL inspection**, if the env supports it. One breakpoint beats ten logs.
2. **Targeted logs** at the boundaries that distinguish hypotheses.
3. Never "log everything and grep".

Tag every debug log with a unique prefix, for example `[DEBUG-a4f2]`. Cleanup at the end becomes a single grep. Untagged logs survive. Tagged logs die.

For performance regressions, logs are usually wrong. This is the perf branch. Establish a baseline measurement first, with a timing harness, `performance.now()`, a profiler, or a query plan, then bisect. Measure first, fix second.

## Phase 5. Fix and add a regression test

Write the regression test before the fix, but only if there is a correct seam for it.

A correct seam is one where the test exercises the real bug pattern as it occurs at the call site. If the only available seam is too shallow, a regression test there gives false confidence. A single-caller test is too shallow when the bug needs multiple callers. A unit test is too shallow when it cannot replicate the chain that triggered the bug.

If no correct seam exists, that itself is the finding. Note it. The codebase architecture is preventing the bug from being locked down. Flag this for the next phase.

If a correct seam exists, do these in order.

1. Turn the minimised repro into a failing test at that seam.
2. Watch it fail. If you forced the red by mutating code or a fixture, `diff` against a pristine copy to prove the mutation landed before you trust it.
3. Apply the fix.
4. Watch it pass.
5. Re-run the Phase 1 feedback loop against the original, un-minimised scenario.

## Phase 6. Clean up

Do these before declaring done.

- [ ] The original repro no longer reproduces. Re-run the Phase 1 loop.
- [ ] The regression test passes, or the absence of a seam is documented.
- [ ] All `[DEBUG-...]` instrumentation is removed. Grep the prefix.
- [ ] Throwaway prototypes are deleted, or moved to a clearly marked debug location.
- [ ] The hypothesis that turned out correct is stated in the commit or PR message, so the next debugger learns it.
