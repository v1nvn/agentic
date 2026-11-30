# todo — asks audit: review verifies, a consult before a stop, goal-first brainstorm, proof in the gate log

**Todo:** 0.56.0

## Goal

Four things the owner types by hand are carried by the plugin at the point of use:

- `/todo:review <pr>` reports each finding as verified or refuted, and each verified
  finding with the fix derived under the repo's rules.
- A run's stop goes to a consult first; the owner sees only what the consult cannot
  settle.
- A brainstorm's notes open with the goal and the hard constraints, stated back before
  any proposal.
- A blind review reads proof: a new test's failing run is in the gate log, and the
  group review checks for a new type, field or name where an existing one does the job.

## Current state

Minted from an audit of the owner's typed messages. Nothing is built. The three open
picks in Design wait on the owner.

## Next step

Owner rules the three open picks in Design, then `/todo:run progress/asks-audit.md`.

## Steps

| id | unit | model | review | consult | close criteria |
| --- | --- | --- | --- | --- | --- |
| A1 | `/todo:review` verifies each finding and derives its fix | session | | | On one of the owner's open PRs the report lists every finding as `verified` or `refuted` with the `file:line` the check read, and every verified finding with its derived fix and whether that differs from the reviewer's; `skills/review/SKILL.md` no longer says the session reads no source |
| A2 | A run's stop reaches a consult before the owner | | | | `skills/run/SKILL.md` §Deviations routes a stop to one `todo:reviewer` consult before any message to the owner; on a real run a builder's stop is followed by that dispatch, only the consult's unsettled questions are posted, and the veto table lists what the consult ruled |
| A3 | `/todo:brainstorm` opens goal-first | session | | | A new brainstorm's notes file holds `owner:` entries for the goal — what a caller can or cannot do — and each hard constraint before its first `proposed:` entry, and the session's first reply states them back |
| A4 | Blind review reads proof | | | | A unit that adds a test has that test's failing run, taken before the fix, in `progress/.scratch/<slug>/gate-<unit id>.log`, and the group review cites it for "a test that could not fail"; `agents/reviewer.md`'s group-review list carries a check for a new type, field, mechanism or name where an existing one does the job |

## Plan

- **Files per unit.** A1: `packages/todo/skills/review/SKILL.md`. A2:
  `packages/todo/skills/run/SKILL.md` §Deviations and §Owed work,
  `packages/todo/skills/rules/SKILL.md` (the `**Run:**` bullet). A3:
  `packages/todo/skills/brainstorm/SKILL.md` §Open. A4: `packages/todo/agents/builder.md`
  §Build and §Report, `packages/todo/agents/reviewer.md` §Jobs.
- **Gate.** `yarn format:check` and `claude plugin validate packages/todo`. Each unit's
  behavior criterion is proven on the owner's next real use of that surface, never on a
  staged one.
- **How the numbers were taken.** Regex counts over the owner's typed messages in the
  transcripts under `~/.claude/projects` touched 20 Oct – 11 Nov 2026: 2,447 typed
  messages in 324 sessions.
- **Neighbours.** `progress/grill.md` rules an interview at unit authoring; A3 is the
  brainstorm's open, before a thread exists. `progress/single-loop.md` S2 builds the
  per-unit ledger with classed findings; A1's verified and refuted counts feed it, and
  no second ledger is built here.

## Design

Decisions, each on the owner's words:

- The five items are wanted — "Yeah do it." answering the pick that named them.
- Point-of-use text is the mechanism — "I am afraid the initial part of the context
  might be lost or won't be weighted that heavily. My repeated asks are primarily for
  emphasis". A skill body enters the context when it is invoked, so it is the recent
  text whether the session is fresh or deep.
- A review's findings are checked before they are acted on, and their fixes re-derived
  — "When you recieve the findings from the code review subagent, Then You need to
  double check the issues yourself first. I don't want band-aids or hacks. I want
  clean fixes. Does it change the recommended fixes for all these issues."
- A consult comes before the owner — "Before coming to me for rulings, ask fable. If
  fable can't rule, then come to me".
- The goal is stated back before design — "Stepping back. First tell me do you
  understand the goals. Please state them".

Evidence:

- The review paste opens 48 sessions in 8 repos; `/todo:review` was typed 0 times in
  the same sessions. `skills/review/SKILL.md` §Gather says "The session reads no source
  and no diff itself", the opposite of the paste.
- Of 109 messages carrying the no-band-aids line, 58 were typed into a fresh context
  and 51 with 50k or more tokens used (median 138,067).
- Subagent transcripts since 1 Nov whose opening holds the owner's global CLAUDE.md:
  general-purpose 172 of 172, `todo:builder` 52 of 52, `todo:reviewer` 36 of 36, Plan 2
  of 10, Explore 0 of 8.
- "then come to me" after a consult: 8 messages in 8 sessions. `standing-pick: all`
  already spells "Go with all your own recommendations going forward in this thread";
  the `**Run:**` line has no spelling for the consult.
- One constraint reached the testril payments design over three days — "I dont' want to
  spend any real money or even testnet money", then "WE DON'T HAVE THE USDC TO GIFT
  PEOPLE", then "usage credits need to work with totally empty wallets" — and the
  middle session ended as "it became a spaghetti". The step-back ask appears in 35
  messages, 26 sessions. `/todo:brainstorm` was typed once since it shipped; the three
  longest testril sessions after it (52, 45 and 42 typed messages) were payments design
  in raw chat.
- `agents/reviewer.md` judges "a test that could not fail" by reading, and no worker
  records a new test's failing run. HN 50438318: "comment out the 'when' code and check
  if the tests fail" (50439296); ten review runs give ten issue sets (50445231).
- A reader agent quoted five owner corrections in testril for a new name beside an
  existing one; not re-counted.

Open picks, proposed and unruled:

1. Who checks a review finding (A1).
   - (a) The session reads the cited lines of each `blocking` finding — recommended:
     it is what the paste asks for, and the read is bounded to the cited lines.
   - (b) A third fresh `todo:reviewer` at `sonnet` — keeps the session's context clean,
     costs one more dispatch per review.
2. Where the consult-first route lives (A2).
   - (a) The default for every stop, money and caller-visible names included —
     recommended: the owner's words carve no exception.
   - (b) A `**Run:**` departure, `consult-first` — the default stays as it is.
3. Whether `/todo:review` also takes a PR's human review comments as findings (A1).
   - (a) Yes — recommended: the "comments Paul left on PRs N" paste opens 12 sessions
     and ends in the same two sentences.
   - (b) No — one input door, the reviewers' findings only.
