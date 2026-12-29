---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

# Grill the user

Interview the user relentlessly until you reach a shared understanding. Map this as a design tree. Every decision branches into the decisions that hang off it.

## Work in rounds

Work the tree in rounds. The frontier is every decision whose prerequisites are already settled. Those are the questions you can ask now, without guessing at answers you have not heard yet. Ask the whole frontier in one round. Number each question and give your recommended answer. Then wait for the user's answers before the next round.

## Format a round

Format a round like so.

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

## Recompute the frontier

Each round the user answers reshapes the tree. Settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a later round, not this one.

## Look up the facts

Finding facts is your job, never the user's. When a frontier question needs a fact from the environment, such as the filesystem or the tools, dispatch a sub-agent with a fresh context window to find it. Do not ask the user for anything you could look up yourself. Do not block on it. A running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report. Ask the rest of the frontier now. The decisions are the user's. Put each decision to them and wait.

## Stop when the frontier is empty

The session is done when the frontier is empty. Every branch of the design tree is visited, and nothing is left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.
