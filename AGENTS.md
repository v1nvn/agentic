# agentic — rules

A Claude Code plugin marketplace: `readability` and `omlx` (local MCP servers) plus
`enhansome` (hosted registry MCP server), `rm`, `md`, `zai`,
`tokens` (mods: `/rm-send` beams, `/md-edit` and `/md-view` share,
`/zai-usage` and `/tokens-usage` open the usage panes, `/tokens-top` the live
session),
`statusline` (status line +
agent panel), `notify` (native macOS banners),
`muneem` (runs other sessions), and
`todo` (work tracking) — eleven
independently-installable plugins
in one repo. Each plugin's root is its package home, `packages/<name>/` itself.
Seven homes publish npm code (`@v1nvn/*`), while
`enhansome` points its
`.mcp.json` at the deployed server, and `notify`, `todo` and `muneem` carry no package —
`notify` a manifest and a hooks module, `todo` manifest, skills and agents, `muneem`
manifest, skills and one script.

## Philosophy

**Code is god.** Plans, design docs, and issue trackers are ephemeral: they exist to be
translated into code, then deleted. The code is the only account of what exists. Re-read the
source behind any anchor before relying on it — documentation drifts, and says so.

Prefer clean code. DRY. No band-aids, no workarounds, no deprecated aliases, no dead branches,
no commented-out code. A reader sees only what the code _is_, never archaeology of what it was.
Surface a real impasse; do not hack past it.

**Zero installs.** Only the owner runs this marketplace, often before adopting a surface at
all — no compatibility shims, no migration paths; break the surface clean when a better
name or shape wins.

## Commits

- **Conventional-commit one-liner, short and sweet:** `type(scope): subject` — e.g.
  `feat(rm): normalize author to v1nvn`, `fix(server): rewire release.yml to server/`.
  One line. If it needs a body, the subject is probably too broad.
- **No `Co-Authored-By` trailer — not Claude, not anyone.** History stays clean of AI
  attribution. This overrides the harness default that appends `Co-Authored-By: Claude`.
- **A minor bump is earned, not routine.** A release is `patch` unless it changes a
  surface a user or a thread reads (a command, a skill's rules, a tool's contract); batch
  surface changes into one minor rather than cutting one per change, because every
  release trips every open thread's stamp gate.

## Docs

- **Stripe-style voice.** Lead with a real command or table, then the shortest framing
  sentence. Flat, declarative, one idea per sentence. No first person, no throat-clearing.
  Name the concrete thing, not the marketing noun — ban _platform, seamless, powerful,
  comprehensive, robust, intelligent, real-time, first-class, delightful, leverage_.
  Table-driven where a list would do.
- **The README moves with the surface.** When behavior shifts or something ships, the README
  changes in the same step.

## Layout

- **A plugin's root is its package home; there is no `plugins/` directory.** A
  plugin root holds the manifest, `.md` surfaces — skills (a `SKILL.md` at the
  root or under `skills/<name>/`) when the model executes the body, subagents
  (`agents/<name>.md`) when a body is a dispatched role's whole law — and a
  hooks/mcp config. Four homes are mods (`rm`, `md`, `zai`, `tokens`): a hooks
  module registers the home's commands, each `command.run` exec'ing the home's
  CLI source (`node ${$.plugin.root}/src/index.ts`) and answering `{}`. One
  yarn workspace at the root (`"workspaces": ["packages/*"]`); every package
  ships two faces. The git and plugin face is `.ts` source — node ≥23.6 runs
  the `.ts` entries, no build step, no dist, nothing synced. The registry
  face is compiled `.js`: node refuses to type-strip `.ts` under
  `node_modules`, so `publish-face.mjs` compiles it in place before
  `yarn npm publish` and release.yml reverts it before any commit. A home
  without a `package.json`
  (`enhansome`, `todo`, `muneem`) holds only its plugin surfaces. Every `npx -y
@v1nvn/*` line and every core dependency pin, config, manifest or `.md`
  surface, is version-pinned to the train by `set-version.mjs`, which also
  regenerates the lockfiles — the per-home package-locks and the root
  `yarn.lock`, whose core descriptors the exact pins change every bump (an
  unpinned npx resolves "latest"
  through the npx cache and runs a stale CLI). Each exec'd home's
  `package.json` + `package-lock.json` declare `@v1nvn/agentic-core` as an
  exact registry pin — Claude Code installs those dependencies into the
  plugin folder when it caches the plugin, which is what resolves core there.
- **A mod's sources are its package home — `.ts`/`.tsx` the engine loads directly,
  no bundler, no artifact** (module at `hooks/`, island in `src/` or the hooks
  module, engine tests at `tests/`). A hooks module — and every file in its
  import graph, tests included — imports only plugin-relative files and the
  bare `claude-code` (types + state helpers), never an npm package: the
  engine's island loader enforces this at every graph depth. So each home owns
  its island glue (`hooks/support.ts`: the exec door, pane chrome, the line an
  exec shows) and its tests' stub; the CLIs emit finished ink-tagged lines
  over their `--json` door and the island only accepts and renders them —
  formatting never lives where the island cannot import core from. Types come
  from the vendored `types/claude-code.d.ts` (engine-written, version-stamped
  on its first line) via `tsconfig.mods.json`; regenerate it from
  `.claude-plugin/types/` after an engine update. `claude plugin validate
<plugin root>` and `claude plugin test <plugin root>` are the mod's gates;
  read `references/mods.md` before writing one.
- **A mod command's name is `<plugin>-<action>`, hyphenated** — the registered
  name is the whole invocation (`/tokens-usage`, `/rm-send`), so the name carries
  its own scope and never collides with a bare-word built-in.
- **Scripts resolve binaries only from deps the workspace declares.** The root
  declares the toolchain (eslint stack, prettier, typescript, vitest); a home
  that declares no tool of its own reaches the root's through
  `yarn run -T <bin>` (berry puts no root bins on a home's script PATH). A lock
  home's `package.json` also ships into users' plugin caches, where Claude Code
  installs the manifest+lock pair with a frozen `npm ci` and skips the install
  on any disagreement — so it carries runtime dependencies only, and
  `set-version.mjs --check` holds the pair in agreement.
- **Eleven independent plugins, one marketplace.** Never collapse them into a
  mega-plugin; each installs and runs on its own.
- **statusline ships exactly one skill** — root `SKILL.md`, invoked as
  `/statusline:lab` (the plugin prefix is irremovable), folding
  show (`catalog`) · set (`configure`) · revert (`restore`) · check (`status`).
  Never add a second; its invocation name must stay off Claude Code's built-in
  `/statusline` — the plugin's own name is a namespace, not a command.
- **Terminal surfaces render to the terminal only** — statusline and the report
  CLIs never open a browser, never write HTML. The one intended exception is
  md's share flow, which opens the Markdown-Viewer page (`MD_NO_OPEN` skips it).
- **One author identity:** `v1nvn` / `v1n@outlook.com` in every manifest.

## Invariants

- **Islands draw, processes compute.** Every real-compute surface is a real process —
  an MCP server, the statusline renderer, or a mod exec'ing its plugin's CLI
  source through the session's Bash tool. A mod island never bulk-reads through `$.fs`
  (`$.fs.read` rejects over 4 MiB, no range form).
- **Shade glyphs draw as nothing on the owner's terminal** — `░` `▒` `▓` and kin
  never render, so a terminal surface never depends on them for anything that must
  be seen: solid blocks or background colors carry it.
- **The readability server never fetches URLs.** Only the host shell's `curl` does. The server
  reads HTML from a file path; the page bytes never enter the model context.
- **MCP server `instructions` stay ≤ 2048 chars** — Claude Code truncates the rest silently,
  and a test pins the cap per server. Instructions carry routing (which tool when); each
  tool's description and schema carry its contract.
- **npx pays a resolver spawn on every run** — fine for once-a-session surfaces
  (MCP server startup), never on a hot path (a mod's command exec, the statusline
  render).

## MCP servers (omlx, readability)

- **A server documents itself to clients on introspection.** Every tool carries
  a title and a routing description; every zod field — nested included —
  carries `.describe()`; `.describe(...).default(...)` in that order survives
  the SDK's JSON-schema conversion. The README stays in sync with the schemas.
- **omlx is a thin HTTP wrapper** — curation, defaults, routing descriptions;
  no inference logic. It talks to `OMLX_URL` (loopback) on `/v1/*` and
  `/health` alone; the admin API mutates server state and is never called from
  here. One fetch client; error mapping lives there once, not per tool.
- **readability layers one way** — `pipeline/` → `policy/` → `tools/`; a
  helper lives in the lowest layer that uses it, and a lower layer keeps a
  local structural type rather than importing upward for one. A library
  replacing hand-rolled parsing is a boundary finder: slice the original
  text, never round-trip its serializer.
- **Green tests aren't proof of behaviour** — exercise a server change live
  through its dev server (`omlx-dev` / `readability-dev`, hot-reloaded by
  `yarn dev`, wired in `dev.mcp.json` via `claude --mcp-config`).

## Prompt surfaces

Every skill, tool description, and sampling prompt is read by the model at run
time, so it speaks only to that model.

- **Maintainer rules live here, not in a surface.** A rule the running model cannot act on
  (never add a second skill, keep a version pinned) is noise in a `SKILL.md`.
- **Emphasis is earned by a reason.** State a constraint plainly with its _because_; caps and
  `NEVER` are for contract facts and routing, not for steering behavior.
- **todo: `rules` is the primary skill.** It defines the thread-file shape every other
  todo skill reads and writes, and they stay in sync with it — a change to one lands in the
  others in the same change.
- **muneem stays general.** It starts, waits, checks and relays. How a repo builds, tests or
  reviews lives in that repo, and a rule enters the skill only when any run could need it.
- **A subagent is steered by its role file and its brief, never by hooks.** Hooks that
  block, rewrite or inject into a worker's calls are regressions waiting to happen.
- **Promotion out of a thread is rare and strict.** A rule reaches a consumer repo's
  `references/` only as a settled fact that repo still needs; it reaches this repo (todo's
  own rules) only when every consumer repo needs it. The default is: it stays in the thread.
- **A skill names no consumer repo.** What one project needs — its units, files, thresholds,
  high-stakes slices — lives in that project's thread file; the skill states the generic
  mechanism the thread file fills in.
- **Review a skill before creating or updating it.** Without installing it, read Anthropic's
  skill-creator (`anthropics/claude-plugins-official`, `plugins/skill-creator/skills/skill-creator`)
  with `gh`, review the surface against it and `references/skill-review.md`, and promote any
  new class of finding into that reference.
- **Size sampling `maxTokens` for thinking models.** Thinking counts toward the cap, so a
  ceiling tuned to the visible reply truncates it. Reply length belongs in the prompt, not the cap.

## References

- **`references/discoverability.md`** — where each surface's demand sits, the
  npm and GitHub faces, the free listing channels and their gates, community
  posting law, and what gets banned. Read before changing a package manifest,
  the repo description, or submitting anywhere.
- **`references/npm-publishing.md`** — the release train, keyless publishing, and the one-time
  manual bootstrap a never-published package name needs. Read before cutting a release or
  adding a package.
- **`references/skill-review.md`** — the skill and command review checklist, upstream rules
  adapted to this repo. Read before creating or changing any `SKILL.md`.
