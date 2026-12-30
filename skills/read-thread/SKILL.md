---
name: read-thread
description: Read a Claude Code or Antigravity thread back as a timeline, the part a summary replaced included - what the owner said, each long wait, each failed command and why, and each script typed by hand. Use for a retro or compound, to save what delegates reported, or when asked what happened in a thread.
---

# Read a thread

```sh
bun .agents/skills/read-thread/scripts/thread.ts <session id | transcript.jsonl> [--slow 60] [--reports <folder> | --answer [<file>]]
```

The path is this skill's folder: `.agents/skills/read-thread/` in a repo that installs jstack. It prints one thread as a timeline:

- every message of the owner's, and what scheduled tasks, context handoffs, other agents, launched threads and watched pull requests sent, each marked as such;
- the start of every answer, and each wait longer than `--slow` seconds (60 by default);
- each command that failed, with one line of why, and each script typed into a command instead of kept as a file;
- how often a command slept and looked again instead of being told, and for how long;
- last, the tools nobody has written yet: lines that five or more typed scripts share, and scripts run again and again from a scratch folder.

It reads the whole thread, the part a summary replaced included. It finds a session id under `~/.claude/projects/` and in Antigravity's logs (`~/.t3/userdata/providers/antigravity/<profile>/antigravity-acp/brain/<id>/.system_generated/logs/`). This session's id is in the path of its scratch folder. Codex sessions aren't read yet: read `~/.codex/sessions/` directly. For a T3 Code thread whose session id you don't have, use `t3_thread_read`.

- `--reports <folder>` prints no timeline. It saves each report a delegate sent, whole, as a file named after its task, and prints the paths, so you can answer each one or post it on the pull request.
- `--answer [<file>]` prints a session's final answer, or saves it to the file. It prefers a subagent's `send_message` over its closing summary. It can't be combined with `--reports`.

Reports and answers have this machine's paths cut down to the repository's own, since the paths name the owner. The timeline leaves out short commands that passed: open the transcript where a finding needs one.
