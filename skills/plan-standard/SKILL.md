---
name: plan-standard
description: The house standard for plans, dives and decisions. Use when reading, writing or reviewing a plan in docs/plans/, or a dive note, or when another planning skill needs the formats.
---

# Plan standard

Planning here grows a system top-down: a short **plan** names the whole system in sections, **dives** go deep on one section at a time, and a **cut** folds what the dives found into a fresh plan. Each plan is **one file**, rewritten whole by every cut and never patched; git holds its earlier versions. **Decisions** live on their issue's `### Decisions` comment and approved spec.

## Where things live

| Thing | Path | Lifecycle |
|---|---|---|
| Plan | `docs/plans/<slug>.md` | One file. Only a cut changes it, by rewriting it whole from the skeleton. Earlier versions live in git. |
| Dive | `docs/plans/dives/YYYY-MM-DD-<slug>-<section>-<topic>.md` | Feeds the next cut, which deletes it once folded in. Git keeps it. |
| Design | `docs/designs/<concern>.md` | One file per precedent-setting concern, from `/system-design`. Rewritten whole per version; approved by merging. |
| Decision | the issue's `### Decisions` comment, or plan text | There are no ADRs. |
| Terms | `GLOSSARY.md` | Living, terms only. |
| Phase work | an issue planned with `/plan`, then built and reviewed | Closed after its Retro. |

When AGENTS.md names other places, AGENTS.md wins.

## Plan skeleton

Under 200 lines. Each section is a part of the system or a phase, small enough to dive into.

```markdown
# <System> plan
Date: YYYY-MM-DD · State: draft | approved

## Intent
Purpose: <why>. End state: <what is true when the whole plan is done>.

## Sections
| Id | Section | Outcome | Depth | Next |
|---|---|---|---|---|
| P2 | Export | notes export to Google Drive | outline / dived / settled / specced | dive: <topic> or spec: <issue> |

## P2: <section name>
<what it is, the decisions it rests on (issue links), how we know it works. Settled detail only.>

## Out of scope
- <feature or area>: <one clause why>

## Open questions
- Q<n> <question>? Default: <answer>. Answerer: owner | agent.

## Sources
- <dive or research file, by name>
```

**Depth** is the plan's hill chart: `outline` (named, not explored), `dived` (at least one dive folded in), `settled` (no open questions left), `specced` (a planned issue exists; the plan links it and keeps one paragraph).

## Dive skeleton

```markdown
# Dive: <section> / <topic>
Date: YYYY-MM-DD · Plan: <plan file>, <section id, or "new: <name>"> · Parent: <dive file or none>

## Answer
<a few lines: what this dive settled>

## Findings
- <claim> [V] verified / [I] inferred, with its source

## Proposed section
<the section as the next plan should read, written whole>

## Proposed decisions
- <decision, one line> (becomes plan text at the cut)

## Questions
- <question>? Default: <answer>. Answerer: owner | agent.

## Deeper
- <topic worth its own child dive>, one line why
```

## Rules

1. **Rewrite, not patch.** A cut rewrites the plan whole; nothing else edits it. History lives in git.
2. **State what to do.** A plan says what is true and what to build. Rejected options and their reasons stay in dives and issues. Out of scope lists features and areas only.
3. **Settled detail only in the plan.** Exploration, alternatives and evidence stay in dives.
4. **Every question has a default** and an answerer. Facts are looked up by an agent, never asked of the owner.
5. **One id scheme.** A section's id is any unique token starting with `P` (`P2`, `P0b`, `PT`, `P4L`), and a step named in a section's text, with no Sections row of its own, adds a lowercase letter (`P3c`); a new section takes the next `P<n>` above the plan's highest. Questions are `Q<n>`, numbered within one plan; at the cut a dive's questions take numbers above the plan's highest. Once the plan gives an id, it never changes.
6. **Dates in dive filenames and headers,** never in plan filenames or section headings. No version numbers anywhere. Dated plans from before keep their names.
