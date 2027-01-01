---
name: handoff
description: Produce the handoff that lets this session's work continue in a fresh session (here or in another repo), and check that nothing the next session needs is known only to this one. Updates this sitting's thread file and emits a short pointer prompt when the work is a tracked thread; otherwise emits a self-contained paste-into-fresh-session block. Use when the user says "handoff", "handoff prompt", "fresh new session", is ending a session to continue the work elsewhere, or asks, with or without a handoff, whether what is written is complete - "is the thread self contained?", "ensure the threads you touched are self contained", "did you skip anything that is only in your context or scratchpad?". Where a thread stands is `/todo:status`; whether its file follows the rules is the `todo:auditor`.
---

Load `/todo:rules` first — the thread-file and index shapes this handoff updates live there.

End the session with a handoff: write it by the one case that applies, check it, then print
it. Asked only whether the written record is complete, skip the cases and run the check.

## Case 1 — this sitting's work is a thread in this repo

The sitting worked on a `TODO.md` entry. When that entry has no file yet and now needs
one, mint it first via `/todo:new`. The thread file is then the durable home for session
state — do not write a parallel handoff document; that is a second home for the same
facts.

1. Run the rules' stamp gate, then fold the sitting's scratch notes into the thread file
   per the rules. A stamp ahead of the running version folds nothing — the install is
   older than the thread: leave the scratch files in place, name them in the pointer
   prompt's last line, and the fresh session folds them once its plugin catches up. A
   decision that outlives the thread goes to `references/`, not the thread file.
2. Update the `TODO.md` index entry only if the title, priority or areas changed.
3. Write a short pointer prompt the user can paste into the fresh session:

   ```
   Continue <thread> in this repo: read progress/<slug>.md first, then pick up at
   <next step>. <One line: anything a fresh session would otherwise get wrong.>
   ```

   A group still building names its branch `<slug>-<group id>` in that line; the fresh
   session resumes there.

## Case 2 — no thread (throwaway work, cross-repo handoff, or a non-repo cwd)

Write a self-contained block the user pastes into the fresh session. Include only what
a cold session cannot reconstruct from the target repo in under a minute:

- What this session was trying to do — one line.
- Where things stand: what changed, what is committed/PR'd vs working-tree-only, what is verified.
- The next concrete step.
- Constraints and decisions learned this session that the target repo does not record:
  commands that work, the trap that was hit, the approach that was rejected and why.
- Open questions for the user.

Keep it tight. Never invent next steps that were not agreed — if the next step is
undecided, say so and list the options with a recommendation.

## Check the handoff

Writing a handoff records what the next step needs; what a later step or another thread
needs is missed until it is looked for. So this is a separate pass, made once the handoff is
written, over every thread and reference the session touched, and over the block when there
is one.

1. **What only this session has.** Print a table that walks the session from its first
   message to its last, one row per fact, before any edit of this pass: a sentence saying
   that all is written down checks nothing. The facts are the owner's rulings in their words,
   measurements, rejected options and why, traps, commands, scripts in the scratchpad,
   unfinished findings, and every line in the repo that the session showed to be wrong or out
   of date. They count whether or not the next step needs them. Beside each goes the line
   that holds it now, looked up in the file and not remembered; or `missing`; or why it is
   dropped. Then write in what is missing. A script goes in whole, because the scratchpad
   ends with the session.
2. **What a fresh reader lacks.** Start one agent on `sonnet`. Give it the repo's path and
   the pointer prompt or block, and nothing else you know: anything you add hides a gap. Ask
   it to change nothing and to list what it would have to ask or guess to take the next
   step. Write the answers this session has into the handoff. A question that is a choice
   for the owner goes to them, and into the handoff, as an open question, never as an answer
   you made up; what nobody knows is written down as unknown.

When no agent can be started, do the first part alone and say that no fresh reader has
checked the handoff.

End with what the table had as missing or dropped, what the reader asked and where each
answer went, and the pointer prompt or the block as it stands after the check.

## Always

- Say which case you used and where the durable state now lives.
- Cross-repo handoff: name the target repo/dir at the top of the block.
- If a background agent or verification run is still in flight, say what it is and how
  to check it, so the fresh session does not redo it.
