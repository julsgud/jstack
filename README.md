# jstack

Agent skills for planning, building, reviewing and verifying changes in a repo: one owner, agents
from several model families, and GitHub as the record. They work in Claude Code, Codex and any
agent that reads `.agents/skills/`.

## Install

From the repo you want them in, install jstack and the three skills it calls from other repos:

```sh
bunx skills add julsgud/jstack --skill '*' --agent codex claude-code -y
bunx skills add mattpocock/skills --skill grilling diagnosing-bugs writing-for-agents --agent codex claude-code -y
bunx skills add anthropics/skills --skill frontend-design --agent codex claude-code -y
```

`dive` asks in rounds with `grilling`, `writing-for-agents` is the style for editing a skill or `AGENTS.md`, and
`frontend-design` is there for UI work. The installer pins every skill in `skills-lock.json`.
Don't edit an installed copy: change a jstack skill here.

## Updates

A push to `main` that changes a skill updates every repo that installs jstack, within minutes:
[`update-consumers.yml`](.github/workflows/update-consumers.yml) runs
[`scripts/update-consumers.sh`](scripts/update-consumers.sh), which refreshes jstack's skills in each
repo and pushes the change to its `main`. It runs again daily, to catch up after a failed run.

- Only jstack's skills move. Skills from other repos stay at their pinned commit until someone runs
  `bunx skills update` in that repo by hand.
- Only `.agents/skills/` and `skills-lock.json` are committed, so a repo's own `.claude/skills/`
  stays as it is.
- The repos are listed, space-separated, in the `JSTACK_CONSUMERS` secret, and pushed to with the
  `JSTACK_SYNC_TOKEN` secret (a token with push access to each). To add a repo, install jstack in it
  and add it to that secret.

`machine-load` is about your machines, not a repo, so install it once per machine, for your user:

```sh
bunx skills add julsgud/jstack --skill machine-load -g --agent codex claude-code -y
```

## What each repo supplies

The skills hold no repo's facts. They read them from the **Agent skills** section of the repo's
`AGENTS.md`, which names:

- **Paths**: where plans, dives (`docs/plans/`, `docs/plans/dives/`), designs and research notes go.
- **Issue tracker**: the GitHub repo whose issues hold the work (see
  [`skills/plan/issue-tracker.md`](skills/plan/issue-tracker.md)).
- **Checks**: the repo's full check command, and any coverage gate, extra suites or verify run.
- **Its own agent runtime**, if it has one: how it starts reviewers and verifiers, and its page and
  ask tools. These win over the skills' defaults (Artifacts, and reviewer CLIs on the Mac mini).
- **For compound**: the script new tools copy, and where the owner's decisions are kept.
- Anything else a skill asks for there, such as design rules or review judgement calls.

## Skills

Skills with nothing under **From** are jstack's own. The two forks are kept here because they
differ from their originals on purpose.

| Skill | Use | From |
| --- | --- | --- |
| `playbooks` | Pick the steps for a piece of work, from plan to retro | |
| `plan` | Plan a change and get the owner's approval of a spec | |
| `plan-standard` | The format of plans, dives and decisions | |
| `dive` | Go deeper on one section of a plan | |
| `cut-plan` | Fold open dives back into the plan | |
| `system-design` | Design a concern that sets a precedent | |
| `software-design` | Design philosophy for modules and interfaces | |
| `ask-owner` | Ask the owner for a go, a pick or a review | |
| `review` | Code review of a pull request by two model families | |
| `review-architecture` | Architecture review of a pull request | |
| `verify` | Run a spec's verification checks | |
| `prune-test` | Find tests worth deleting | |
| `compound` | Build what worked in a thread into scripts, checks and skill steps | |
| `read-thread` | A Claude Code or Antigravity thread as a timeline, for retros and compound | |
| `retro` | Retrospective on a piece of work: a ranked list of proposed changes to the project, then to the skills | Started from [mattpocock/skills: retro](https://github.com/mattpocock/skills/tree/main/skills/engineering/retro), rewritten for the plan-to-retro playbook |
| `diagram-design` | Diagrams as self-contained HTML and SVG | Fork of [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design/tree/main/skills/diagram-design), reskinned |
| `machine-load` | CPU, memory, disk and pressure of this machine and every linked T3 Code environment | |

Installed from their own repos, not from here:

| Skill | From |
| --- | --- |
| `grilling` | [mattpocock/skills: grilling](https://github.com/mattpocock/skills/tree/main/skills/productivity/grilling) |
| `diagnosing-bugs` | [mattpocock/skills: diagnosing-bugs](https://github.com/mattpocock/skills/tree/main/skills/engineering/diagnosing-bugs) |
| `writing-for-agents` | [mattpocock/skills: writing-for-agents](https://github.com/mattpocock/skills/tree/main/skills/productivity/writing-for-agents) |
| `frontend-design` | [anthropics/skills: frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) |

## Tests

`bun test tests/` runs the tests of the skills' scripts. They live outside `skills/` so a repo installs
only the scripts.

## Licenses

jstack's own skills are MIT ([LICENSE](LICENSE)). The two forks carry their original MIT license
beside them: `retro` (Matt Pocock) and `diagram-design` (Cathryn Lavery).
