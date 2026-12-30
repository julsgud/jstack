---
name: ask-owner
description: Write the one ranked list that asks the owner for a go, a pick, a review or an approval, so they can act on it cold. Use before every such message, and when the owner sounds lost or something you did went wrong. An agent started by another agent asks that agent instead.
---

# Ask the owner

The owner runs three or four threads at once. They open yours after an hour on something else and
remember none of it. If they can't act within two minutes, they wave it through or stall. Write
for that reader.

## One list at a time

Whoever asks the owner brings them one list at a time, and waits for the answer before the
next. Everything that needs the owner goes in that list; nothing else goes beside it. This rule
wins over any older one that says to ask one question at a time, or everything at once. A grilling
the owner asked for is the one exception.

## The list

Gather every ask still open into one message, ranked by impact: what unblocks the most work comes
first. Five items at most; the rest wait for the next list.

1. **Re-check each item** against its thread's newest ask, and drop the ones settled or replaced. An
   ask that adds to an earlier one keeps both.
2. **One line per item:** the work, named as if they've never heard of it, then its page chip (the
   page link from the thread's ask, or from a page you drew), then a try-it link when there is one.
   Name an agent inside that line as `agent <id>`.
3. **Its calls under it,** lettered, one line each, phrased so yes is your recommendation.
4. **One question** for the top call, ending the turn. The owner answers the rest in words.

```
1. Page links in chats [Page links](https://…) · [try it](https://…)
   a. Merge it?
2. A name for the bot [Names](https://…)
   a. Name the bot Ara?
   b. Keep the old name for a week?
```

The list holds only what the owner acts on: status, settled items and GitHub links stay out.

## Each page and the card

Every item has its page, and the list one card:

1. **A page** (an Artifact, or the page tool AGENTS.md's **Agent skills** section names) with the context, top to bottom:
   - **One picture** of what changes: a screenshot, a before and after, or a small diagram. Draw a
     diagram with the `diagram-design` skill, but skip its **Confirm before drawing** pause and its
     rule of thumb to pick a table instead: the page always has one picture, and the owner is never
     asked about it. The picture carries the explanation, and the words only label it.
   - **Four labels**, eight words each at most:
     - **Need:** the reply that settles it: yes to the question below.
     - **What:** the thing, named as if they've never heard of it.
     - **Why:** what gets better for them.
     - **Agreeing to:** what they get, and "easy to undo" or "hard to undo".
   - A link to the full page or the thread's page.
2. **The question**, for the list's top call: ten words at most, phrased so yes is your
   recommendation ("Merge the page links?", "Name the bot Ara?"), and up to three answers
   for No, three words each at most ("Wait a day", "Use Rex"). The owner taps Yes, or No and then an
   answer or their own words.

Beside the card, write only the list. Review findings, spec versions and commits go on the full
page. A fix you can make is not a question: make it and say so.

Post it with Yes and No buttons where you can: the ask tool AGENTS.md's **Agent skills** section
names, or a card widget in a Claude thread. Without buttons, end with the question and say "yes or no".

## When something went wrong

The owner asks what something is ("what adapter?", "?"), sounds lost or annoyed ("bro", "-_-"),
or a merge was reverted, a deploy broke, or the result wasn't what they approved. Stop the work
and brief them again from zero, in the same card, with these labels in place of the four:

- **What happened:** one line, in plain words, owning any mistake.
- **Where it stands:** what works now and what doesn't.
- **What it is:** the thing, named as if they've never heard of it.
- **Need:** the one reply that moves it on.

Answer what they asked first, in that card, and don't defend what you did before.

## Rules

1. **Name things fresh.** Any name not in the owner's own last message gets a few plain words
   the first time: "the add-on that lets the editor load plugins", not "the adapter".
2. **Settle with words, not ids.** "merge the page links", not "go 6f5ac1e". "approve the spec", not
   "approve v3". You record which commit or version the ask showed, in the PR or the Decisions
   comment, where agents check it.
3. **Show the product, not the process.** Say what changes for the owner. Review rounds,
   reviewer names, finding counts, fixes along the way and spec versions stay out.
4. **Taste calls get seen, not read.** When the ask is about how something looks, sounds or feels,
   give a screenshot or a playable page and ask them to try it before the build or merge, never a
   description of it.

## Check before sending

Read the list and its card as someone who saw only them and the threads' titles. Every name means
something to that reader, each line says what changes, each call says what to reply, each page's
picture alone shows what changes, and the list reads in under thirty seconds. If not, rewrite it.
