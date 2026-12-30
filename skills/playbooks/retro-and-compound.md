# Retro and compound

Use when the owner asks for a retro and compound together on a finished thread. `retro` finds what cost more than it should and proposes where each lesson belongs. `compound` builds in what worked. Both run on one reading of the thread. What gets built in this repo goes into one pull request, and a step for a jstack skill into a pull request on julsgud/jstack. ✋ marks a stop for the owner.

1. **Read the thread once, for both.** With none named, it is this one. Load `retro` and `compound` with the Skill tool for their questions only. Neither runs whole: `retro` stops before its step 6 and `compound` before its step 5, and this playbook's steps 3 and 4 take their place. Read the thread with the `read-thread` skill to the end. Read the record (the issue and the pull request) as `retro` step 1 says. Note what went wrong and what worked, each with its time, counting from the timeline, never from memory. Done when you have read the timeline's last line, and each place in `retro` step 2 and each kind of win in `compound` step 2 has a note or "nothing".
2. **Work through both.** Follow `retro` steps 2 to 5, then `compound` steps 2 to 4, except for these:
   - The thread is read already.
   - **Has it come back?** `retro` step 3 also reads the descriptions of the five newest merged `Keep what` pull requests: `gh pr list --state merged --search 'Keep what in:title sort:created-desc' --limit 5 --json number,title,body`.
   - **What another thread's retro leaves open belongs to that thread.** Before you build it, message that thread (`t3_thread_send`) and ask whether it is on it.
   - `retro` builds nothing: its ranked lists wait for the owner at step 4.

   Done when every finding has a proposed home or a reason, and every win has a home that was run, or a reason to leave it out.
3. **One pull request.** Title it `Keep what <the piece> taught: <the main win>`, so the next retro finds it. In plain words, its description gives the evidence, not a verdict:
   1. **What went wrong**: the retro's ranked lists, worded as its comment template words them, each marked proposed.
   2. **What worked**: each win with its evidence, and where it lives now.
   3. **What it costs from now on**: the time a new check or tool adds to a run, and the lines it adds to what every agent reads.
   4. **What is left**, and what waits for the owner.

   A step for a jstack skill, the retro's or compound's, goes into a pull request on julsgud/jstack, never into this one; name it in step 4's ask, and the owner merges it there. When the work has an issue, post the retro's comment on it too, in the template `retro` gives. Then take the pull request through `compound` step 5's items 1 to 3: verify, review, mark ready. Done when it is ready and its description holds all four parts.
4. ✋ **Ask the owner** as the `ask-owner` skill says, in one list: which of the retro's proposed changes to build, and the go for the pull request.
   - Build each change they pick into this pull request while it is open, unless another thread is on it (step 2), or it is a jstack skill's, which goes to julsgud/jstack as step 3 says. Its new head goes through `compound` step 5's items 1 to 3 again and needs a new go.
   - Once the pull request has merged, a picked change goes into a new pull request, taken through `compound` step 5 the same way.
   - After a go for the head, the agent that worked it merges it.
5. **Before the thread closes**, give every open question an issue that asks it, with its picture, labeled `needs-you`, and put its number in the description. These issues are this playbook's, not the retro's: each asks a question, and none files a proposed change. A question that stands only in a merged description, or at the end of a closed thread, is lost.
