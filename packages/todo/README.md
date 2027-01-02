# todo

Work tracking: `TODO.md` → `progress/` → `references/` → `archive/`. The plugin carries
the rules and the verbs; every repo carries data only.

| Skill           | Args                       | What it does                                                                                                                                                                                                                                       |
| --------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/todo:rules`   | —                          | The tracking rules, the single copy. Loads on any touch of `TODO.md`, `progress/`, `references/`, or `archive/`.                                                                                                                                   |
| `/todo:init`    | —                          | Fresh setup only: creates `TODO.md`, `progress/`, `archive/`, `archive/completed.md`. No repo arg, no migration.                                                                                                                                   |
| `/todo:new`     | `[title]`                  | Start a thread the moment it is picked up. Title given: used. Skipped: derived. A thread file is folded from the sitting's notes.                                                                                                                  |
| `/todo:review`  | `<pr \| thread> [rulings]` | Blind review of one PR, or of every PR a thread landed against its Goal: runs `/code-review` beside its own pass, reads the thread as it stood at the base and the owner's rulings, verifies each finding, prints them with their fixes and stops. |
| `/todo:status`  | `[thread]`                 | Read-only projection: the board (no arg), or one thread's state · next step.                                                                                                                                                                       |
| `/todo:handoff` | —                          | Continue this session in a fresh one: update the thread file and emit a pointer, or a self-contained block when none exists.                                                                                                                       |

The verbs auto-invoke on their triggers — handoff asks, what's-next
asks, thread starts, fresh-repo setup. `/todo:review` runs only when typed; an audit runs when the owner asks — the repo, a thread, a unit — or when the rules' stamp gate fires the auditor, whose script restamps a rules-unchanged lag in place.

The owner opens each session, or has `/muneem` run them. A thread is built one group at a time, in a fresh session per group under the rules' build habits — a branch per group, one commit per unit, a draft PR it never merges; `/todo:review <pr>` in a fresh session per PR, `/todo:review <thread>` before the last group's PR merges, then the close. The owner routes review findings — fixing them in the review session or pasting them into the session building the group.

An audit — the owner's ask or the stamp gate — dispatches the one agent:

| Agent          | Default      | Does                                                                                                                                                    |
| -------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `todo:auditor` | `sonnet/low` | Checks tracking against the rules — repo, thread or unit — fixes mechanical drift, proposes judgment calls; the stamp gate's audit when the rules moved |

Each `progress/<slug>.md` carries a `**Todo:** <version>` stamp: the plugin version that last minted, folded or audited it. A stamp behind the running version, or none, trips the rules' stamp gate on every verb that works or folds a thread: rules unchanged since the stamp, the gate restamps in place; rules changed, the auditor checks the thread against the clauses that moved, then restamps. A stamp ahead of the running version means the install is older: the stamp stays, no audit runs, and work stops until the plugin is updated. `/todo:status` names the lag; `/todo:review` is not gated.

## Install

```sh
claude plugin marketplace add v1nvn/agentic
claude plugin install todo@agentic
```
