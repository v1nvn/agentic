# muneem

Runs other Claude Code sessions for you. Say what you want in your own words:

```
/muneem when 2243d86c finishes, do the final check and open the PR. I'm away for 10 hours
/muneem take progress/benchmarks.md to the end, ask me before any merge
/muneem
```

With nothing after it, the conversation so far is the ask.

| Skill           | What it does                                                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/muneem`       | Works out what is wanted, when it is done, what is allowed and where progress is recorded. Starts background sessions, waits, reads their reports and brings you what needs you. |
| `/muneem:watch` | Run it in another terminal. Watches the muneem, not the workers: checks its claims and decisions, speaks only when something is wrong, and proposes the fix to the skill itself. |

Both run only when typed. The muneem only manages sessions: checking a worker's claim is work
too, and goes back to that worker or to a fresh one. It merges, releases, deploys, deletes or
spends only where your own words allow it for that run.

Workers are full background sessions: `claude agents` lists them, `claude attach <id>` opens
one. Each ends on one of three lines, which is what the muneem waits for:

| Line                      | Meaning                                              |
| ------------------------- | ---------------------------------------------------- |
| `MUNEEM: done`            | The work is finished, with its proof above the line. |
| `MUNEEM: handed over`     | Its context is full; a fresh session takes the rest. |
| `MUNEEM: needs the owner` | It has a question. You answer it in the muneem.      |

The first `done` or `handed over` is not acted on yet. The muneem asks that worker once more
whether the threads it touched are self-contained, and acts on the ending that follows. Work
without a thread is asked about its PR or issue, and with neither, for a handoff prompt.

`scripts/sessions.mjs` does the reading and waiting for both skills, and works in a shell:

```sh
node scripts/sessions.mjs list                 # all sessions, every muneem marked
node scripts/sessions.mjs read <session>       # what was said, and by whom
node scripts/sessions.mjs wait <session>       # returns when it ends, needs someone or dies
```

## Install

```sh
claude plugin marketplace add v1nvn/agentic
claude plugin install muneem@agentic
```

Needs Node.js 22 or later. A repo has to be opened once in Claude Code, and trusted, before
sessions can start in it.
