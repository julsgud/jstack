# jstack

Agent skills for planning, building, reviewing and verifying changes in a repo: one owner, agents
from several model families, and GitHub as the record. They work in Claude Code, Codex and any
agent that reads `.agents/skills/`.

## Install

From the repo you want them in:

```sh
bunx skills add julsgud/jstack --skill '*'
```

Name skills with `--skill <name>...` to take only some. The installer pins each one in
`skills-lock.json`; refresh them with `bunx skills update`. Don't edit an installed copy: change it
here, then update.

## What each repo supplies

The skills hold no repo's facts. They read them from the **Agent skills** section of the repo's
`AGENTS.md`, which names:

- **Paths**: where plans, dives (`docs/plans/`, `docs/plans/dives/`), designs and research notes go.
- **Issue tracker**: the GitHub repo whose issues hold the work (see
  [`skills/plan/issue-tracker.md`](skills/plan/issue-tracker.md)).
- **Checks**: the repo's full check command, and any coverage gate, extra suites or verify run.
- Anything else a skill asks for there, such as design rules or review judgement calls.

## Skills

Skills with nothing under **From** are jstack's own.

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
| `grilling` | Stress-test a plan or idea | Adapted from [mattpocock/skills: grilling](https://github.com/mattpocock/skills/tree/main/skills/productivity/grilling) |
| `review` | Code review of a pull request by two model families | |
| `review-architecture` | Architecture review of a pull request | |
| `verify` | Run a spec's verification checks | |
| `prune-test` | Find tests worth deleting | |
| `diagnosing-bugs` | Diagnosis loop for hard bugs and regressions | Adapted from [mattpocock/skills: diagnosing-bugs](https://github.com/mattpocock/skills/tree/main/skills/engineering/diagnosing-bugs) |
| `retro` | Retrospective on a session | Adapted from [mattpocock/skills: retro](https://github.com/mattpocock/skills/tree/main/skills/engineering/retro) |
| `writing-for-agents` | Writing skills, `AGENTS.md` and `CLAUDE.md` | Adapted from [mattpocock/skills: writing-for-agents](https://github.com/mattpocock/skills/tree/main/skills/productivity/writing-for-agents) |
| `diagram-design` | Diagrams as self-contained HTML and SVG | Vendored from [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design/tree/main/skills/diagram-design), reskinned |
| `frontend-design` | Visual design for new or reshaped UI | Vendored from [anthropics/skills: frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) |

## Licenses

jstack's own skills are MIT ([LICENSE](LICENSE)). These carry their own license beside them:

- `diagnosing-bugs`, `grilling`, `retro` and `writing-for-agents` are adapted from
  [mattpocock/skills](https://github.com/mattpocock/skills) (MIT).
- `diagram-design` is vendored from [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)
  (MIT), reskinned to agent-os's web app.
- `frontend-design` is vendored from [anthropics/skills](https://github.com/anthropics/skills)
  (Apache 2.0).
