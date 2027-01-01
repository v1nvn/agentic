#!/usr/bin/env node
// Reads and waits on Claude Code sessions, background or interactive.
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const POLL_MS = 15_000;
const IDLE_MS = 5 * 60_000;
const SILENT_MS = 45 * 60_000;
const STARTING_MS = 30_000;
const LISTING_FAILURES_ALLOWED = 5;
const COMMAND_SHOWN = 4000;
const ENDING = /^MUNEEM: (done|handed over|needs the owner)$/;
const MUNEEM_COMMAND = /<command-name>\/(?:muneem:)?muneem<\/command-name>/;
const USAGE =
  'usage: sessions.mjs list | read <session> [--since <id>] | context [session] | wait <session> [--seen <id>] | watch <muneem session> [--seen <id>]';
const PROJECTS = join(
  process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'),
  'projects',
);

function agents() {
  return JSON.parse(
    execFileSync('claude', ['agents', '--json', '--all'], { encoding: 'utf8' }),
  );
}

const transcriptOf = id =>
  /^[\da-f-]{8,}$/.test(id)
    ? globSync(join(PROJECTS, '*', `${id}*.jsonl`))[0]
    : undefined;

function find(ref) {
  const rows = agents();
  const exact = rows.filter(r => r.sessionId.startsWith(ref) || r.name === ref);
  const hits = exact.length ? exact : rows.filter(r => r.name?.includes(ref));
  if (hits.length > 1)
    throw new Error(
      `"${ref}" names ${hits.length} sessions: ${hits.map(r => `${r.sessionId.slice(0, 8)} ${r.name}`).join(', ')}`,
    );
  const path = transcriptOf(hits[0]?.sessionId ?? ref);
  return path && { path, sessionId: basename(path, '.jsonl') };
}

function resolve(ref) {
  const session = find(ref);
  if (!session) throw new Error(`no session matches "${ref}"`);
  return session;
}

// A session just started has no transcript yet.
async function resolveStarting(ref) {
  const giveUpAt = Date.now() + STARTING_MS;
  while (Date.now() < giveUpAt) {
    const session = find(ref);
    if (session) return session;
    await sleep(1000);
  }
  return resolve(ref);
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

const isTurn = r => r.type === 'user' || r.type === 'assistant';

// Claude Code keeps what the owner types mid-turn in an attachment, and their
// answer to a question in the tool result.
function spoken(record) {
  const { attachment, origin, toolUseResult } = record;
  if (attachment?.type === 'queued_command')
    return { origin: attachment.origin, text: textOf(attachment.prompt) };
  if (toolUseResult?.answers)
    return {
      origin: { kind: 'human' },
      text: Object.entries(toolUseResult.answers).flat().join('\n'),
    };
  return { origin, text: isTurn(record) ? textOf(record.message.content) : '' };
}

// Claude Code marks a background session's opening message as typed by a
// human even when another session started it.
function speaker(record, { origin, text }, opening) {
  if (record.type === 'assistant') return 'session';
  if (record === opening && record.sessionKind === 'bg') return 'opening brief';
  if (origin?.kind === 'human') return 'OWNER';
  if (origin?.kind === 'peer') return 'another session';
  if (record.isCompactSummary) return 'summary of what was compacted';
  return text.startsWith('<command-name>') ? 'command' : undefined;
}

function entriesOf(record, opening) {
  const entry = { at: record.timestamp, id: record.uuid };
  const words = spoken(record);
  const who = words.text && speaker(record, words, opening);
  const said = who ? [{ ...entry, text: words.text, who }] : [];
  const ran =
    record.type === 'assistant'
      ? record.message.content
          .filter(block => block.type === 'tool_use')
          .map(({ input, name }) => ({
            ...entry,
            text: `${name} ${input.command ?? JSON.stringify(input)}`,
            who: 'ran',
          }))
      : [];
  return [...said, ...ran];
}

// Claude Code records an API error as a reply with no usage.
const lastReply = recs =>
  recs.findLast(
    r => r.type === 'assistant' && r.message.model !== '<synthetic>',
  );

function contextTokens(recs) {
  const usage = lastReply(recs)?.message.usage;
  return usage
    ? usage.input_tokens +
        usage.cache_read_input_tokens +
        usage.cache_creation_input_tokens
    : 0;
}

const isMuneem = recs =>
  recs.some(
    r => r.type === 'user' && MUNEEM_COMMAND.test(textOf(r.message.content)),
  );

function clock(iso) {
  const d = new Date(iso);
  const two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

// A session with a background wait running reads as busy between its turns, and
// one whose stop hook gave up on it ends on that hook's words, not its own.
const isResting = ({ last, row }) =>
  row.status !== 'busy' ||
  (last?.type === 'assistant' && last.message.stop_reason !== 'tool_use');

function reasonFor(now, seen, whenResting) {
  const { last, quietMs, row } = now;
  if (!row) return 'gone';
  if (['failed', 'stopped'].includes(row.state)) return row.state;
  if (seen && last?.uuid === seen) return undefined;
  if (row.status === 'waiting') return `blocked: ${row.waitingFor}`;
  const resting = isResting(now) && whenResting(now);
  if (resting) return resting;
  return quietMs > SILENT_MS ? 'busy but silent' : undefined;
}

// `state` is Claude Code's guess from the last message: a session that has
// ended can still read as working.
function howItEnded({ quietMs, row, said }) {
  const ending = said.split('\n').at(-1).trim().match(ENDING)?.[1];
  if (ending) return `ended: ${ending}`;
  if (row.status === 'busy' || row.state === 'working') return undefined;
  if (row.kind === 'background') return 'stopped without an ending';
  return quietMs > IDLE_MS ? 'idle' : undefined;
}

const cache = new Map();
function snapshot({ path, sessionId }, rows) {
  const { mtimeMs } = statSync(path);
  if (cache.get(path)?.mtimeMs !== mtimeMs) {
    const recs = records(path);
    const said = recs.findLast(
      r => r.type === 'assistant' && textOf(r.message.content),
    );
    cache.set(path, {
      last: recs.findLast(isTurn),
      mtimeMs,
      said: textOf(said?.message.content),
    });
  }
  const { last, said } = cache.get(path);
  return {
    last,
    quietMs: Date.now() - Date.parse(last?.timestamp),
    row: rows.find(r => r.sessionId === sessionId),
    said,
  };
}

// A reason counts once two looks in a row agree on it: a goal check can send a
// session on right after an ending, and a restart drops its row briefly.
async function until(session, seen, whenResting) {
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
      const now = snapshot(session, rows);
      const reason = reasonFor(now, seen, whenResting);
      if (reason && reason === before) return { ...now, reason };
      before = reason;
    }
    await sleep(POLL_MS);
  }
}

function report({ last, quietMs, reason, said }) {
  console.log(`${clock(Date.now())} ${reason}`);
  console.log(`quiet for ${Math.round(quietMs / 60_000)} min`);
  console.log(`seen ${last?.uuid}\n${said}`);
}

function list() {
  for (const row of agents()) {
    const path = transcriptOf(row.sessionId);
    const muneem = path && isMuneem(records(path)) ? 'MUNEEM ' : '';
    console.log(
      `${row.sessionId.slice(0, 8)} ${row.kind} ${row.state ?? row.status} ${muneem}"${row.name}" ${row.cwd}`,
    );
  }
}

function read(ref, since) {
  const { path, sessionId } = resolve(ref);
  const recs = records(path);
  const opening = recs.find(
    r => r.type === 'user' && textOf(r.message.content),
  );
  const from = since ? recs.findIndex(r => r.uuid === since) + 1 : 0;
  if (since && !from) throw new Error(`no message ${since} in ${sessionId}`);
  const last = lastReply(recs);
  console.log(
    `${sessionId}\ncwd ${last?.cwd}\nbranch ${last?.gitBranch}\nmodel ${last?.message.model} ${last?.effort ?? ''}\ncontext ${contextTokens(recs)}\ntranscript ${path}`,
  );
  const entries = recs.slice(from).flatMap(r => entriesOf(r, opening));
  for (const { at, id, text, who } of entries) {
    const shown = who === 'ran' ? text.slice(0, COMMAND_SHOWN) : text;
    if (who !== 'ran' || since)
      console.log(`\n--- ${clock(at)} ${who} (${id})\n${shown}`);
  }
}

function context(ref) {
  console.log(contextTokens(records(resolve(ref).path)));
}

async function wait(ref, seen) {
  report(await until(await resolveStarting(ref), seen, howItEnded));
}

async function watch(ref, seen) {
  report(await until(await resolveStarting(ref), seen, () => 'spoke'));
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      seen: { type: 'string' },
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
