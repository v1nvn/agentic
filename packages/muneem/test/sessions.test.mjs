import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, expect, test } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../scripts/sessions.mjs', import.meta.url),
);
const ID = '1a2b3c4d-0000-4000-8000-000000000000';
const TWO_LOOKS_MS = 40_000;
const homes = [];

const record = (type, uuid, content, rest = {}) => ({
  message: { content, stop_reason: 'tool_use' },
  timestamp: new Date().toISOString(),
  type,
  uuid,
  ...rest,
});

async function sessions(args, { row, transcript }) {
  const home = mkdtempSync(join(tmpdir(), 'muneem-'));
  homes.push(home);
  mkdirSync(join(home, 'projects', 'repo'), { recursive: true });
  writeFileSync(
    join(home, 'projects', 'repo', `${ID}.jsonl`),
    transcript.map(r => JSON.stringify(r)).join('\n'),
  );
  const rows = JSON.stringify([{ kind: 'background', sessionId: ID, ...row }]);
  writeFileSync(join(home, 'claude'), `#!/bin/sh\necho '${rows}'\n`, {
    mode: 0o755,
  });
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [SCRIPT, ...args],
    {
      env: {
        ...process.env,
        CLAUDE_CONFIG_DIR: home,
        PATH: `${home}${delimiter}${process.env.PATH}`,
      },
      timeout: TWO_LOOKS_MS,
    },
  );
  return stdout;
}

afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true });
});

test('read shows what the owner typed mid-turn and answered to a question', async () => {
  const shown = await sessions(['read', ID], {
    row: {},
    transcript: [
      record('user', 'u1', 'do the work', { origin: { kind: 'human' } }),
      {
        attachment: {
          origin: { kind: 'human' },
          prompt: 'do not merge',
          type: 'queued_command',
        },
        timestamp: new Date().toISOString(),
        type: 'attachment',
        uuid: 'u2',
      },
      record('user', 'u3', [{ type: 'tool_result' }], {
        toolUseResult: { answers: { 'Merge PR 12?': 'No' } },
      }),
    ],
  });
  expect(shown).toMatch(/OWNER \(u2\)\ndo not merge/);
  expect(shown).toMatch(/OWNER \(u3\)\nMerge PR 12\?\nNo/);
});

test(
  'wait reports a prompt met after the ending already dealt with',
  async () => {
    const shown = await sessions(['wait', ID, '--seen', 'a1'], {
      row: {
        state: 'blocked',
        status: 'waiting',
        waitingFor: 'permission prompt',
      },
      transcript: [
        record('assistant', 'a1', [
          { text: 'All good.\nMUNEEM: done', type: 'text' },
        ]),
        record('user', 'u1', 'one more thing', { origin: { kind: 'peer' } }),
      ],
    });
    expect(shown).toContain('blocked: permission prompt');
  },
  TWO_LOOKS_MS,
);
