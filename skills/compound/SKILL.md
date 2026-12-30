---
name: compound
description: Keep what went well in a thread - turn each thing that worked into a script, a check or a step of a skill, so the next agent does it without being told. Use when the owner says compound, "learn from this thread" or "keep what worked".
---

# Compound

A retro asks what broke. This asks what **worked**, and builds it in. The result is a pull request with working scripts, checks and skill edits: a lesson that is only written up is not kept.

## 1. Read the thread

With none named, it is this one. Read it with the `read-thread` skill, to the end, the part a summary replaced included: what the owner said, what was answered, what took long, which scripts were typed by hand, and which were run again and again from a scratch folder. Done when you have read the timeline's last line.

## 2. List the wins

A **win** is a move that paid, with the line of the timeline that shows it:

- the owner said yes quickly, or picked straight away. What were they shown, and how?
- a run of corrections ended. What did the try that ended it do that the ones before it didn't?
- something came out right the first time that usually takes several tries.
- a script typed by hand worked, above all one that the timeline's last lines say was run more than once.
- a check, a comparison or a look at the real product caught something before the owner did.

Work on how something looks counts as much as code. What the owner liked about how it looks is a decision (step 3).

Done when every yes, every end of a run of corrections and every script typed twice is on the list or has a reason to be off it.

## 3. Give each win one home

Take the first that fits:

1. **A script**, when hands did it. Apply the `software-design` skill, and copy the model script AGENTS.md's **Agent skills** section names, or the repo's nearest existing tool when it names none: one job, a header with its usage, and a small interface. Before adding a flag to an existing tool, check whether an existing option covers it or the tool can infer it from its inputs.
2. **A check**, when a machine can tell whether it was done and it will come up again. It goes in the repo's check that AGENTS.md's **Agent skills** section names, with a test that fails on the real mistake. A check on taste (how something looks or reads) warns and never blocks a try.
3. **A step**, when it is an order of doing things or a way of showing them. It goes in the skill the next agent will be reading at that moment. A jstack skill's home is julsgud/jstack, never the installed copy.
4. **A decision**, when it is the owner's taste: in the owner's words, never your guess at them, where AGENTS.md's **Agent skills** section says the owner's decisions are kept.

`AGENTS.md` takes only the line that names a new script. Look first whether the win is already written somewhere: if it is, the question is why this thread had to find it again, and the fix is where it stands or how it is worded. A win that stands on luck, or that only fits this one piece of work, is left out. When other threads run this too, send each one (`t3_thread_send`) the list of what you will build before you start, and take theirs off yours.

## 4. Build them, and prove each on this thread

- Run each script on what the thread made by hand: it gives the same answer.
- Run it too on the worst it will meet, such as input that never ends or doesn't load.
- Run it with its arguments typed the way somebody types them who has only read its usage line.
- Run each check on the mistake: it fails.
- Read each edited step as an agent who knows nothing of this thread.
- Cut from the skills what the new script or step replaces.

Done when every win has a home that was run, or a reason to be left out.

## 5. Hand it over

Open one pull request in this repo. Its description lists each win, its evidence and its home, with a Verification check and its pass line: that description is its spec. A step for a jstack skill goes into a pull request on julsgud/jstack, never into this one: name it in the ask, and the owner merges it there.

1. Verify it with the `verify` skill on its head, with the repo's check from AGENTS.md's **Agent skills** section passing there.
2. Have it reviewed as the `review` skill says, and by the `review-architecture` skill too when it changes code. Fix or answer every finding.
3. Mark it ready, so CI runs once.
4. ✋ Ask for the go as the `review` skill's step 5 says, with the wins in a few plain lines, the most useful first. The agent that worked it merges it.
