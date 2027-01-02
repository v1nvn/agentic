# npm publishing — the release train

## The train

The version lives in `.claude-plugin/marketplace.json`; every package
manifest, plugin manifest, and npx pin — config files and `.md` surfaces —
mirrors it.
`node .github/scripts/set-version.mjs <version>` bumps all mirrors in one
command; CI runs `--check` and fails any missed mirror.

Cut a release by dispatching the workflow with a bump step:

```sh
gh workflow run release.yml -f bump=<patch|minor|major>
```

The `prepare` job bumps the mirrors (`--no-locks`), publishes core at the new
version, waits for the registry to serve it, regenerates the lockfiles against
it, pushes
`chore(release): vX.Y.Z`, and the release job publishes the remaining packages
at that sha to npm (trusted publishing, `--provenance`) and creates the GitHub
release `v<version>`. Core publishes first because the per-home lockfiles pin
the
train's own version with its registry integrity hash — they cannot resolve
before it exists. Every publish compiles the registry face first
(`publish-face.mjs`): node will not type-strip `.ts` under `node_modules`, so
the npm artifact's entries are `.js` while the git and plugin face stays `.ts`
source. A dispatch with
`bump=none`, like any plain push to `main`, skips `prepare` and publishes the
current version. `node .github/scripts/set-version.mjs <version>` remains for
local cuts.

## Keyless publishing

The publish door is npm's CLI — berry's publish body omits the `readme`
field, so every npm page it publishes renders bare
(`references/discoverability.md`). npm ≥ 11.5 (bundled with Node 26)
exchanges the Actions OIDC token itself — **no npm token may ever sit in
CI env on the publish path.** Trusted publishers are added with
npm ≥ 11.15.0:

```sh
npm trust github @v1nvn/<name> --file release.yml --repo v1nvn/agentic --allow-publish --yes
```

Exactly one trust config exists per package — a second create errors. Verify
with `npm trust list @v1nvn/<name>`; a typo'd or never-published name 404s
exactly like a missing entry.

## A never-published package name

npm has no pre-registration for new names — `npm trust` and the docs both
require the package to exist (npm/cli#8544). One-time manual pass, then every
later release is keyless:

1. Current checkout, `yarn install`.
2. Compile the registry face, publish from a **real terminal** — npm needs a
   logged-in session; `npm login` itself is interactive — then revert the
   face. Browser 2FA **per publish**; `--otp <code>` works for exactly one
   publish; reusing a code trips a 429 OTP rate limit.

   ```sh
   node .github/scripts/publish-face.mjs packages/<name>
   (cd packages/<name> && npm publish)
   node .github/scripts/publish-face.mjs --revert packages/<name>
   ```

3. Add the trusted publisher (command above). The first call browser-2FAs —
   take the 5-minute skip it offers.
4. Re-run the release workflow.

A laptop publish carries no provenance, permanently — cosmetic, same as the
bootstrap publishes.

## Partial release failures

- The known keyless failure is Rekor/tlog `409 — equivalent entry already
exists`: the publish exits red with the version on npm. After a red publish
  the job polls `npm view <name>@<version> --prefer-online` for ten minutes
  and continues once the registry serves it; a version that never appears
  fails the run — recover with `gh run rerun <id> --failed`.
- Reruns are per-package idempotent — versions already on npm are skipped and
  the remainder publishes. A version that landed before a failure keeps its
  state: provenance cannot be retro-fitted.
- A bump whose core version is already on npm with different content moves to
  the next free patch: after a failed `0.61.0`, a changed core releases as
  `0.61.1`.
- Any push to `main` while a package is unpublished or untrusted re-fails
  `release.yml`. Finish the bootstrap before pushing again.

## Registry visibility

Two layers serve pre-publish state after a publish. npm's local cache honors
the registry's `cache-control: max-age=300` — `--prefer-online` busts that
one. The registry's own propagation is asynchronous and unaffected by any
client flag: the per-version URL answers within seconds while the packument
route npm resolves through has served pre-publish state for over four minutes
past a publish. A green light from any URL other than the packument itself
proves nothing about what `npm install` sees.

- Query current state with `npm view <pkg>@<version> --prefer-online` — the
  same client, URL, and cache the install resolves through. The per-version
  curl (`registry.npmjs.org/<escaped-name>/<version>`) answers origin state
  faster, but npm never reads that route; it suits skip guards, never a wait
  guarding a resolution.
- The train polls `npm view` until the just-published core resolves, then
  regenerates the lockfiles — the per-home npm locks with `--prefer-online`,
  the root `yarn.lock` against the workspace (the exact pins change its core
  descriptors every bump, and no publish is needed to refresh it). The poll
  budget is minutes because the propagation itself takes minutes.
- `npm view pkg@version --json` returns an array. Query by the name in
  `package.json`, never the directory — `packages/core` publishes as
  `@v1nvn/agentic-core`.
