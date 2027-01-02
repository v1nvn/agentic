---
name: review
description: Blind review of one pull request, or of every PR a thread landed, read against the thread's plan and the owner's rulings — finds bugs, needless code and departures from the plan, checks each finding, prints them with their fixes and stops.
argument-hint: <pr | thread> [rulings]
disable-model-invocation: true
---

Load `/todo:rules` first — the thread shapes this review reads live there.

Review blind, print the findings, and stop. Never edit a tracked file in this checkout, commit,
push or post: the owner routes each finding — fixing it in this session, or pasting it into the
session building the group.

## Gather

- **A PR** — a number, a URL or a branch:
  `gh pr view <pr> --json number,state,baseRefOid,headRefOid,mergeCommit`, then
  `git fetch origin <baseRefOid> refs/pull/<number>/head`. The head commit is `headRefOid`; the
  base commit is `git merge-base <baseRefOid> <headRefOid>`. Work from these commits, never
  from branch names: a merged PR's branch may be deleted, and the default branch already
  holds its changes, so a diff against it is empty.
- **A thread** — a `progress/<slug>.md` path or its slug, live or in `archive/`: every group's
  PR, found by its branch `<slug>-<group id>`
  (`gh pr list --state all --head <slug>-<group id> --json number`) and gathered as above. The
  base commit is the first PR's. The head commit is the last PR's, or, once all have merged, the
  last one's `mergeCommit`, fetched the same way.
- **The diff** is `git diff <base commit>...<head commit>` — for a thread, its whole range at once.
  A commit in that range from some other PR is context, and a finding on it is dropped.
- **Rulings** — text after the PR or thread is the owner's, and newer than the plan: what
  follows from it is asked for, not a deviation.
- **Earlier rulings** — what was already decided about the code and mechanisms the diff
  touches: `git grep -n <name> <base commit> -- TODO.md progress archive references`, once per
  name, then read the passage around each hit. They bind like the plan.
- A PR or thread that does not resolve, or a commit that cannot be fetched: say so and stop.

The review is blind. Its plan is the thread file as it stood at the base commit
(`git show <base commit>:progress/<slug>.md`), because the building session writes into the
thread. A thread's first PR can bring the file in itself: then the plan is the file as the first
commit to add it left it
(`git log --reverse --format=%H <base commit>..<head commit> -- progress/<slug>.md`, top line).
Never read the thread at the head, the PR's description or comments, or the building session or
its report. A PR no thread built has the diff and the rulings as its whole context.

## Review

Two passes look for findings: a separate reviewer, and you.

**The reviewer.** Once the commits are known, start the `code-review` skill, which runs as a
separate subagent, with exactly these arguments, the commits written out:

```
high <base commit>...<head commit> --max-findings all --include-nits --include-pre-existing

Look for:
- regressions and critical issues
- simplification, DRY, YAGNI, at two levels: lines of code, and whether each piece of the diff is
  still needed under the current design
- consistency with how the codebase already does the same job
```

Pass every flag, because the skill reuses the last run's value for one left out, and the list,
because the reviewer sees little else of this session. Where it runs in the background, make your
own pass meanwhile, and write no report until its findings arrive; where the call returns them at
once, still make your own pass in full. It checks nothing it finds, and knows neither the plan
nor the rulings. If the skill is missing or fails, make its pass yourself and open the report
with that.

**Your pass.**

- Run every unit's close criteria — its greps and counts — with raw output.
- Check the core:
  - everything under `Look for` above;
  - an unasked deviation from the thread's plan, or an earlier ruling the diff reverses;
  - a test that could not fail: green with the behavior it names reverted, or crossing a seam
    only with a value where two readings coincide. Find out by breaking the code, not by reading:
    in a worktree (see Check), change each new rule or constant that decides money, stored data or
    what is refused, one at a time, and run its tests. What stays green is unguarded, and a finding;
  - money and seams: both ends agree on unit and meaning;
  - the one-way rule: the old path deleted in the same change;
  - a new type, field or name where an existing one does the job;
  - a migration, registry entry, route or config key nothing reaches;
  - a test weakened to pass;
  - comments that restate the code; tracking references (unit ids, thread names) in code;
  - files the thread does not name;
  - what the units do together that no single unit shows.
- A thread review adds what one PR does to another's code, re-runs the Goal's measure the
  thread's Plan names on the final head against its bar, and runs the Plan's end checks.

## Check

Verify every finding, the reviewer's and your own, against the code before it is printed: what
it claims, what sets it off, whether the diff brought the fault in or made it worse, and whether
its fix works. Then work the fix out again from what you saw, because a proposed fix is a guess
until someone has read the code it lands in. It lands where the fault starts and does the job the
way the codebase already does: no band-aid, no hack.

What the diff did to a fault is settled at the base commit: read the same code there
(`git show <base commit>:<file>`) and follow what sets the fault off. An old fault that now
happens in more cases, or with a worse result, was made worse. The reviewer labels some findings
`pre_existing`; the label is a guess, and faults a diff caused have carried it, so a finding gets
the same look with or without it.

Throw a finding out for three reasons only: the code proves it false, the plan or a ruling asks
for what it faults, or the base commit has the same fault and the diff did not make it worse.
Every other fault is printed, however small, rare or well documented. Where what the plan or a
ruling asks for gives a wrong result, print that too, with the line that asks for it, for the owner
to rule. A reviewer's finding about the thread file cannot be checked, because you may not read
that file at the head: print it as an unsettled `nit`.

Where reading cannot settle it — memory held, a race, a retry, a byte budget — reproduce it: a
test or the Plan's measure, every command under a `timeout`, a probe still running at ten
minutes stopped and reported as unsettled. A reproduction runs on the head in its own worktree
(`git worktree add --detach <dir from mktemp -d> <head commit>`), removed before the report, so
the tree this session started in ends as it began. Add the worktree in a command that does nothing
else, because a command refused for one of its parts takes the worktree with it.

## Report

Findings only, most severe first, each

`file:line — finding — read | ran | unsettled: evidence — commit — fix — fix kept | changed: why | mine — blocking | nit`

- **evidence** is what the read showed, the reproduction's output, or why neither could settle it.
- **commit** is the one in the diff that brought the fault in or made it worse.
- **fix kept | changed | mine** says what the check did to the reviewer's fix: left it as it was,
  changed it and why, or there was none because the finding is yours.
- **`blocking`** is every core check above, a missed close criterion, a Goal measure past its bar,
  and a whole piece of the diff the current design does not need — except lines that can go,
  consistency, a fault no caller would notice, such as a misleading log line, a wrong result that
  nothing shipped can set off yet, and a comment that restates the code. **`nit`** is those, and
  what the thread's or the repo's standing rules flag in naming or docs — never taste. A test that
  could not fail is rated as the fault it would let through.

A finding outside every unit says so. Close with what the check threw out, one line each with
the reason, so the owner can overrule it: the reviewer's findings, and your own that are older than
the diff. No praise, no summary of what is fine. Then stop.
