---
name: retro
description: Retrospective on a piece of work, ending in a ranked list of proposed changes to the project (its code, checks, docs and AGENTS.md) and to the shared skills it ran on. Use for /retro, an issue's Retro phase, or when the owner asks what went wrong.
---

# Retro

A retro reads one session to the end and finds what cost more than it should: minutes, review rounds, failed runs, messages from the owner. Each finding is a **lesson**, and the retro proposes a **home** for it: the place that would make the next piece of work go right without anyone being told. Most homes are in the **project**: its code, its checks, its docs. The rest are in the **shared skills** the work ran on. The result is a ranked **list** for the owner. The retro changes nothing itself: no fix, no commit, no issue filed.

It runs the Retro steps in the `playbooks` skill's [plan-to-retro.md](../playbooks/plan-to-retro.md) and stops at its ✋. A `/retro` on work with no issue posts on its pull request, or answers in the chat when there is none.

## Steps

Copy these into your todo list word for word. A skipped step stays there as `skip: <reason>`.

1. **Read the session to the end.** With none named, it is this one. Read its transcript, not your memory of it or a summary: a summary drops the turns where things went wrong. Read it with the `read-thread` skill; for a T3 Code thread whose session id you don't have, `t3_thread_read`; for a Codex session, `~/.codex/sessions/`. Read every message whole, skim the tool calls, and open each **turning point** (a failure, a correction, a wait, a message from the owner) far enough to see what happened. Then read the record as [issue-tracker.md](../plan/issue-tracker.md)'s **Read an issue** says, without the `--jq`, the pull request with its comments and checks (the reviews and verify reports live there), and what the owner was shown when they answered: the ask, and the page it linked, as the transcript holds them. Done when you have read the last message, opened every turning point, and every finding has the time (UTC) or line it stands on.
2. **Find what cost more than it should.** Go through each place below. Done when each has a finding or "nothing", and every finding has its cost, counted from the transcript.

   **The project:**
   - **The code**: a bug, a wrong assumption or a design flaw that review, verify or the owner found late; a part the change had to fight or work around; a risk the change leaves in the product, or one a reviewer noted that it left alone.
   - **Checks**: a mistake a machine could have caught, caught instead by review, CI or the owner; a test that is slow or flaky; a local check that runs less than CI. Read the repo's check first (AGENTS.md's **Agent skills** section, its scripts, its CI): a check that exists but isn't wired, or passes when it shouldn't, is the finding. A repo with no **guardrail** (no pre-commit hook and no CI job running its check) is a finding of its own.
   - **Docs**: an `AGENTS.md` line, README, design, plan or runbook that was stale, wrong, missing or hard to find; a fact the agent had to dig out of an old thread.
   - **Tools and access**: a command typed by hand more than once, a slow call, output that flooded the context; a log, service or machine the agent couldn't see.

   **How the work ran:**
   - **The plan**: where the spec was wrong or silent. A call the owner turned down at approval, a step Build changed, a check that couldn't be met.
   - **Review**: a finding that came back after its fix, a round a check would have saved, a reviewer that failed or reported noise.
   - **The owner's time**: each time the owner repeated, corrected or asked what something was; an ask they couldn't act on cold; a question the agent could have answered by looking.
   - **The skills**: a skill or playbook step the agent broke, misread or skipped, even when it cost nothing this time.
3. **Has it come back?** Read the five newest finished retros in this repo: the `### Retro` comments of `gh issue list --label retro --state closed --limit 5`, and the descriptions of the five newest merged `Keep what` pull requests that the `playbooks` skill's [retro-and-compound.md](../playbooks/retro-and-compound.md) opens. A finding already there means its home didn't hold: mark it a repeat, naming that retro. Its new home sits nearer the top of step 4's list than the one that failed, and says why the old one failed. When the earlier home was proposed but never built, say so and propose it again. Done when every finding is marked new or repeat.
4. **Propose each lesson's home.** Read main as it is now: a home built since the session is no change, naming its commit. Look in the project first, whatever place the finding came from: a plan that promised a check main can't pass is a fact about the project before it is a lesson for the `plan` skill. When a project change prevents this case and a skill change prevents the kind, propose both. Take the first that fits:
   1. **The code**: the fix, or a change that makes the mistake impossible: one owner for each piece of state, one supported way to do the task, the old way deleted.
   2. **A check**, when a machine can tell: a type that can't hold the bad state, a lint rule whose error names the fix, a test, or a step added to the repo's check command. A mechanical mistake (a banned API, an import shape, a file in the wrong place, a fixed pattern) always gets one. Each proposed check names the mistake from this session it must fail on.
   3. **The project's docs**: an `AGENTS.md` line (a pointer, or a standing rule for reviewers in its design or convention sections, where the `review` skill reads them; every agent reads it on every turn, so it holds nothing else), the README, a design, a plan, or one of the repo's own skills. A proposed rule says what enforces it, or that it is a judgement call no check can make.
   4. **A shared skill**, only when no project change would prevent it: the step in the skill the agent was reading at that moment. A jstack skill's home is julsgud/jstack, never the copy here, which `bunx skills update` overwrites.

   A change bigger than a quick edit is proposed as a `backlog` issue for it. Look first whether the lesson is written down already: then the lesson is why this session missed it, and the home is where it stands or how it's worded, unless it is a repeat, which moves up as step 3 says. A cost outside every repo (the harness, a model's outage, billing) stays in What happened as `outside this repo: <where it lives>`. A lesson that stands on luck, or fits only this one piece of work, changes nothing and says why. Done when every finding has a home or a reason.
5. **Rank the lists.** Order each What changes list by what it would save the next piece of work, most first, repeats ahead of the rest. Done when every lesson is on one, as a change or as no change with its reason.
6. **Post it and ask.** Post the comment below on the record, then ask the owner, as the `ask-owner` skill says, which changes to take. Stop at the ✋: what gets built, and where, is the owner's call.

## The comment

Plain words, for an owner who wasn't there, with times in UTC. A cause goes in only when you looked it up; until then, write what was seen.

```markdown
### Retro

**Summary.** <the problem, what was delivered with its pull request, whether the goal was met, and the owner's words on the result, if any>

**What happened.** <worst first, repeats before the rest>
- **<the finding, in a few words>.** <what was seen, with its time, and what it cost>. <"Again: first in #<n>." when it is a repeat>

**What changes in <the repo>.** Proposed, nothing built or filed yet.
1. **<the change>.** <its home: the code, a check, or a doc, as a quick edit or a `backlog` issue>. <what it would have saved this time>.
2. **No change: <the lesson>.** <why>.

**What changes in the shared skills.** <"None." when the project took every lesson>
1. **<the change>.** <the skill and its step, in julsgud/jstack or where the skill comes from>. <what it would have saved this time>.
```
