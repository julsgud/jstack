---
name: playbooks
description: Pick the playbook for a piece of work and copy its steps into your todo list. Use at the start of any work in a repo, or when you resume one and need its next step.
---

# Playbooks

A playbook is one kind of work's steps, in order, with its ✋ stops for the owner. Skills say how a step is done; a playbook says which steps run and when. Each playbook is the only place its steps and their order live.

## Pick one

| Work | Playbook |
| --- | --- |
| Any other change to a repo, from an idea or an issue to a closed retro | [plan-to-retro.md](plan-to-retro.md) |
| A small change that adds no behavior: a wording fix, a rename, a one-line fix with its test | [quick-edit.md](quick-edit.md) |
| Work that ends at the owner's decision, not a merge | [design-only.md](design-only.md) |
| A question answered by reading, with nothing committed | [answer.md](answer.md) |
| An open pull request's verification, run again on a new head | [verify-again.md](verify-again.md) |
| A retro and compound together on a finished thread, ending in one pull request | [retro-and-compound.md](retro-and-compound.md) |

When nothing fits, use plan-to-retro and say so: a retro that finds work which doesn't fit it proposes a new playbook here.

## Run it

1. Copy the playbook's steps into your todo list word for word. A step you skip stays there as `skip: <reason>`.
2. Do the steps in order. Stop at each ✋, and sooner when something fails or is unclear.
3. A step counts as done only when its evidence is where the step says.
4. One chat runs one playbook for one pull request. Work that needs a second pull request, or another playbook, goes to a new chat: ask whoever started you for it.
