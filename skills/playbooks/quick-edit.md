# Quick edit

Use for a small change that adds no behavior of its own: a wording fix in a skill, prompt or doc, a renamed setting, a one-line bug fix with its test. When it grows past a few files, adds an interface or a state, or a reviewer asks for a design call, stop and move it to [plan-to-retro.md](plan-to-retro.md) in a new chat.

It is plan-to-retro with fewer stops: its plan is the pull request body, and one reviewer reads it. ✋ marks a stop for the owner.

1. Draft PR whose body says `Playbook: quick-edit`, what changes and why in a few lines, and its Verification check with a pass line. That body is its spec; the review skill reads it there.
2. The change, with the repo's check from AGENTS.md's **Agent skills** section passing on the head.
3. Verified on the head by the `verify` skill, which posts `### Verify of <short head>: pass`. A text-only change still names a check: an agent that loads the edited skill or prompt and shows the new behavior, or a script on the edited files.
4. Reviewed by one model from a family that didn't write it, as the `review` skill says, every finding fixed or answered. No architecture review.
5. Marked ready, so CI runs once.
6. ✋ A go for the head, asked as plan-to-retro's Build step 6 says. The agent that worked it merges it. No retro unless something in it cost more than it should.
