#!/usr/bin/env node
// Packs every package as release.yml publishes it, installs each one outside
// the workspace, and starts its bins. Core installs from its own tarball: on
// a bumped tree the pinned version may not be on the registry yet.
import { execFile } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

const CORE = 'packages/core';
const START_TIMEOUT_MS = 30_000;

const exec = promisify(execFile);
const homes = globSync('packages/*/package.json')
  .map(path => path.replace('/package.json', ''))
  .sort();
const scratch = mkdtempSync(join(tmpdir(), 'agentic-install-'));

function publishFace(...args) {
  return exec('node', ['.github/scripts/publish-face.mjs', ...args]);
}

async function pack(home) {
  await publishFace(home);
  try {
    const { stdout } = await exec(
      'npm',
      ['pack', '--silent', '--pack-destination', scratch],
      { cwd: home },
    );
    return join(scratch, stdout.trim());
  } finally {
    await publishFace('--revert', home);
  }
}

function binNames({ bin, name }) {
  return typeof bin === 'string' ? [basename(name)] : Object.keys(bin ?? {});
}

async function installAndStart(home, tarball, coreTarball) {
  const prefix = join(scratch, basename(home));
  await exec('npm', [
    'install',
    '--prefix',
    prefix,
    '--no-audit',
    '--no-fund',
    coreTarball,
    tarball,
  ]);
  const manifest = JSON.parse(readFileSync(join(home, 'package.json'), 'utf8'));
  for (const bin of binNames(manifest)) {
    const start = exec(join(prefix, 'node_modules/.bin', bin), ['--help'], {
      timeout: START_TIMEOUT_MS,
    });
    start.child.stdin.end();
    await start;
    console.log(`${manifest.name}: installs, ${bin} starts`);
  }
}

function reportFailures(subjects, results) {
  results.forEach(({ reason }, index) => {
    if (reason) {
      const message = `${subjects[index]}: ${reason.stderr || reason.message}`;
      console.error(
        process.env.CI
          ? `::error::${message.trim().replaceAll('\n', '%0A')}`
          : `error: ${message}`,
      );
      process.exitCode = 1;
    }
  });
}

try {
  const packed = await Promise.allSettled(homes.map(pack));
  reportFailures(homes, packed);
  if (!process.exitCode) {
    const tarballs = packed.map(({ value }) => value);
    const coreTarball = tarballs[homes.indexOf(CORE)];
    const consumers = homes.filter(home => home !== CORE);
    reportFailures(
      consumers,
      await Promise.allSettled(
        consumers.map(home =>
          installAndStart(home, tarballs[homes.indexOf(home)], coreTarball),
        ),
      ),
    );
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
