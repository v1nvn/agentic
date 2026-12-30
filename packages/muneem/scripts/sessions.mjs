#!/usr/bin/env node
// Reads and waits on Claude Code sessions, background or interactive.
//
// Usage: node sessions.mjs list
//        node sessions.mjs read <session> [--since <message>]
//        node sessions.mjs context [session]
//        node sessions.mjs wait <session> [--seen <message>]...
//        node sessions.mjs watch <muneem session> [--seen <message>]...
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const POLL_MS = 15_000;
const IDLE_MS = 5 * 60_000;
const SILENT_MS = 45 * 60_000;
const OVERDUE_MS = 5 * 60_000;
const STARTING_MS = 30_000;
const LISTING_FAILURES_ALLOWED = 5;
const COMMAND_SHOWN = 4000;
const ENDING = /^MUNEEM: (done|handed over|needs the owner)$/;
const MUNEEM_COMMAND = /<command-name>\/(?:muneem:)?muneem<\/command-name>/;
const WAITED_ON = /sessions\.mjs["']?\s+wait\s+["']?([\w-]+)/g;
const USAGE =
  'usage: sessions.mjs list | read <session> [--since <message>] | context [session] | wait <session> [--seen <message>]... | watch <muneem session> [--seen <message>]...';
const PROJECTS = join(
  process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'),
  'projects',
);

function agents() {
  return JSON.parse(
    execFileSync('claude', ['agents', '--json', '--all'], { encoding: 'utf8' }),
  );
}

function resolve(ref, rows) {
  const exact = rows.filter(r => r.sessionId.startsWith(ref) || r.name === ref);
  const hits = exact.length ? exact : rows.filter(r => r.name?.includes(ref));
  if (hits.length > 1)
    throw new Error(
      `"${ref}" names ${hits.length} sessions: ${hits.map(r => `${r.sessionId.slice(0, 8)} ${r.name}`).join(', ')}`,
    );
  const id = hits[0]?.sessionId ?? ref;
  const [path] = /^[\da-f-]{8,}$/.test(id)
    ? globSync(join(PROJECTS, '*', `${id}*.jsonl`))
    : [];
  if (!path) throw new Error(`no session matches "${ref}"`);
  return { path, sessionId: basename(path, '.jsonl') };
}

// A session just started has no transcript yet.
async function resolveStarting(ref) {
  const giveUpAt = Date.now() + STARTING_MS;
  for (;;) {
    try {
      return resolve(ref, agents());
    } catch (error) {
      if (Date.now() > giveUpAt) throw error;
    }
    await sleep(1000);
  }
}

function records(path) {
  return readFileSync(path, 'utf8')
    .split('\n')
    .flatMap(line => {
      try {
        return [JSON.parse(line)];
      } catch {
        // A live session's last line can be half written.
        return [];
      }
    })
    .filter(r => !r.isSidechain);
}

function textOf(content) {
  if (typeof content === 'string') return content.trim();
  return (content ?? [])
    .filter(block => block.type === 'text')
    .map(block => block.text)
    .join('\n')
    .trim();
}

// Claude Code marks a background session's opening message as typed by a
// human even when another session started it.
function speaker(record, text, opening) {
  if (record.type === 'assistant') return 'session';
  if (record === opening && record.sessionKind === 'bg') return 'opening brief';
  if (record.origin?.kind === 'human') return 'OWNER';
  if (record.origin?.kind === 'peer') return 'another session';
  if (record.isCompactSummary) return 'summary of what was compacted';
  return text.startsWith('<command-name>') ? 'command' : undefined;
}

function entries(recs) {
  const opening = recs.find(
    r => r.type === 'user' && textOf(r.message.content),
  );
  return recs.flatMap(record => {
    if (record.type !== 'user' && record.type !== 'assistant') return [];
    const { content } = record.message;
    const text = textOf(content);
    const who = text && speaker(record, text, opening);
    const said = who
      ? [{ at: record.timestamp, id: record.uuid, text, who }]
      : [];
    const ran =
      record.type === 'assistant'
        ? content
            .filter(block => block.type === 'tool_use')
            .map(({ input, name }) => ({
              at: record.timestamp,
              id: record.uuid,
              text: `${name} ${input.command ?? JSON.stringify(input)}`,
              who: 'ran',
            }))
        : [];
    return [...said, ...ran];
  });
}

const lastSaid = recs => entries(recs).findLast(e => e.who === 'session');

function contextTokens(recs) {
  const usage = recs.findLast(r => r.type === 'assistant' && r.message.usage)
    ?.message.usage;
  return usage
    ? usage.input_tokens +
        usage.cache_read_input_tokens +
        usage.cache_creation_input_tokens
    : 0;
}

// A session with a background wait running reads as busy between its turns.
const turnIsOver = recs =>
  recs.findLast(r => r.type === 'assistant')?.message.stop_reason ===
  'end_turn';

const isMuneem = recs =>
  recs.some(
    r => r.type === 'user' && MUNEEM_COMMAND.test(textOf(r.message.content)),
  );

function clock(iso) {
  const d = new Date(iso);
  const two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

function endingOf(message) {
  return message?.text.split('\n').at(-1).trim().match(ENDING)?.[1];
}

function deathOf(row) {
  if (!row) return 'gone';
  return ['failed', 'stopped'].includes(row.state) ? row.state : undefined;
}

// `state` is Claude Code's guess from the last message, so an ending line
// outranks it: a session that has ended can still read as working.
function verdict({ message, quietMs, row, seen }) {
  if (deathOf(row)) return deathOf(row);
  if (seen.includes(message?.id)) return undefined;
  const ending = endingOf(message);
  if (ending) return `ended: ${ending}`;
  if (row.state === 'blocked' || row.status === 'waiting') return 'blocked';
  if (row.state === 'done') return 'stopped without an ending';
  const working = row.state === 'working' || row.status === 'busy';
  if (!working && quietMs > IDLE_MS) return 'idle';
  if (working && quietMs > SILENT_MS) return 'busy but silent';
  return undefined;
}

const cache = new Map();
function snapshot({ path, sessionId }, rows) {
  const { mtimeMs } = statSync(path);
  if (cache.get(path)?.mtimeMs !== mtimeMs) {
    const recs = records(path);
    cache.set(path, { message: lastSaid(recs), mtimeMs, recs });
  }
  return {
    ...cache.get(path),
    quietMs: Date.now() - mtimeMs,
    row: rows.find(r => r.sessionId === sessionId),
  };
}

// A reason counts once two looks in a row agree on it: a goal check can send a
// session on right after an ending, and a restart drops its row briefly.
async function until(look) {
  let before;
  let failures = 0;
  for (;;) {
    let rows;
    try {
      rows = agents();
      failures = 0;
    } catch (error) {
      if (++failures > LISTING_FAILURES_ALLOWED) throw error;
    }
    if (rows) {
      const found = look(rows);
      if (found && found.reason === before) return found;
      before = found?.reason;
    }
    await sleep(POLL_MS);
  }
}

function report({ message, quietMs, reason }) {
  console.log(`${clock(Date.now())} ${reason}`);
  console.log(`quiet for ${Math.round(quietMs / 60_000)} min`);
  console.log(`message ${message?.id}\n${message?.text ?? ''}`);
}

function list() {
  for (const row of agents()) {
    const [path] = globSync(join(PROJECTS, '*', `${row.sessionId}.jsonl`));
    const muneem = path && isMuneem(records(path)) ? 'MUNEEM ' : '';
    console.log(
      `${row.sessionId.slice(0, 8)} ${row.kind} ${row.state ?? row.status} ${muneem}"${row.name}" ${row.cwd}`,
    );
  }
}

function read(ref, since) {
  const { path, sessionId } = resolve(ref, agents());
  const recs = records(path);
  const all = entries(recs);
  const from = since ? all.findLastIndex(e => e.id === since) + 1 : 0;
  if (since && !from) throw new Error(`no message ${since} in ${sessionId}`);
  const last = recs.findLast(r => r.type === 'assistant');
  console.log(
    `${sessionId}\ncwd ${last?.cwd}\nbranch ${last?.gitBranch}\nmodel ${last?.message.model} ${last?.effort ?? ''}\ncontext ${contextTokens(recs)}\ntranscript ${path}`,
  );
  for (const { at, id, text, who } of all.slice(from)) {
    const shown = who === 'ran' ? text.slice(0, COMMAND_SHOWN) : text;
    if (who !== 'ran' || since)
      console.log(`\n--- ${clock(at)} ${who} (${id})\n${shown}`);
  }
}

function context(ref) {
  console.log(contextTokens(records(resolve(ref, agents()).path)));
}

async function wait(ref, seen) {
  const session = await resolveStarting(ref);
  report(
    await until(rows => {
      const now = snapshot(session, rows);
      const reason = verdict({ ...now, seen });
      return reason && { ...now, reason };
    }),
  );
}

function workersOf(recs) {
  const commands = entries(recs)
    .filter(e => e.who === 'ran')
    .map(e => e.text)
    .join('\n');
  return [...new Set([...commands.matchAll(WAITED_ON)].map(m => m[1]))];
}

async function watch(ref, seen) {
  const muneem = await resolveStarting(ref);
  report(
    await until(rows => {
      const now = snapshot(muneem, rows);
      if (deathOf(now.row))
        return { ...now, reason: `the muneem is ${deathOf(now.row)}` };
      if (turnIsOver(now.recs) && !seen.includes(now.message?.id))
        return { ...now, reason: 'the muneem spoke' };
      if (now.quietMs < OVERDUE_MS) return undefined;
      for (const worker of workersOf(now.recs)) {
        const its = snapshot(resolve(worker, rows), rows);
        const answered = Date.parse(now.message?.at) > its.mtimeMs;
        const reason = !answered && verdict({ ...its, seen });
        if (reason && its.quietMs > OVERDUE_MS)
          return { ...its, reason: `unanswered: worker ${worker} ${reason}` };
      }
      return undefined;
    }),
  );
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      seen: { default: [], multiple: true, type: 'string' },
      since: { type: 'string' },
    },
  });
  const [verb, ref] = positionals;
  if (verb === 'list') return list();
  if (verb === 'context')
    return context(ref ?? process.env.CLAUDE_CODE_SESSION_ID);
  if (ref && verb === 'read') return read(ref, values.since);
  if (ref && verb === 'wait') return wait(ref, values.seen);
  if (ref && verb === 'watch') return watch(ref, values.seen);
  throw new Error(USAGE);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
