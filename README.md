# ipa-cli

Search, validate, format, and tune your [IPA](https://github.com/) Obsidian
vault from the terminal. The active runtime is the JS/TS workspace under
`packages/`.

Surface:

- `ipa --help` — concise everyday surface; `ipa help --all` shows advanced and administrative commands
- `ipa search / view / context / inbox / note / review` — everyday retrieval and note operations
- `ipa note finalize <notes...>` — format and validate raw Markdown edits in one call
- `ipa note delete <note> [--subgraph]` — preview (or `--apply`) deleting a note, or with `--subgraph` also the notes that only hang under it
- `ipa engine search / channels` — multi-channel weighted search
- `ipa convention check` — validate vault against active convention rules
- `ipa formatter plan / apply` — autofix issues that rules know how to fix
- `ipa tune / eval / list / use / analyze` — tpe-lite tuning on weights
- `ipa config init / show / profile list / use / current` — config bootstrap and introspection
- `ipa search / view / traversal / graph / validator / refactor` — legacy
  surface now backed by `runtime/*` modules built on the same service
  layer as `engine` / `convention` / `formatter` (see
  [Vault skill compatibility](#vault-skill-compatibility) below)
- `ipa list-channels / list-rules / list-refactors` — registry inspection
  (channels driving `engine search`, rules driving `convention/formatter`,
  refactor recipes for `refactor`)

## Install

IPA CLI is currently installed from this local JS/TS workspace. The package is
not published to npm yet.

### Prerequisites

- Bash-compatible shell on macOS or Linux.
- Node.js and npm.
- pnpm, or Corepack so the installer can activate the pinned pnpm version from
  `package.json`. If neither pnpm nor Corepack is available, the installer can
  install pnpm globally with npm when run with `--yes`.
- curl and tar for the no-clone GitHub archive install below.

### Install from GitHub without cloning

This downloads the GitHub source archive into a persistent local source
directory, then runs the normal workspace installer from there. The source
directory is kept because the installed `ipa` command links to the built
workspace entrypoint.

```sh
IPA_SRC_DIR="${IPA_SRC_DIR:-$HOME/.local/share/ipa-cli}"
mkdir -p "$IPA_SRC_DIR"
curl -fsSL https://github.com/HEO-hyunjun/ipa-cli/archive/refs/heads/main.tar.gz \
  | tar -xz --strip-components=1 -C "$IPA_SRC_DIR"
bash "$IPA_SRC_DIR/scripts/install.sh" --yes
```

To skip shell rc PATH changes:

```sh
IPA_SRC_DIR="${IPA_SRC_DIR:-$HOME/.local/share/ipa-cli}"
bash "$IPA_SRC_DIR/scripts/install.sh" --yes --no-rc
```

### Local workspace install

```sh
scripts/install.sh
```

The script checks for Node/npm/pnpm, installs workspace dependencies, builds
`packages/*/dist`, links `ipa` into `~/.local/bin`, and can add that directory
to your zsh/bash PATH.

Equivalent manual install:

```sh
pnpm install           # workspace install
pnpm run build         # build packages/*/dist

mkdir -p ~/.local/bin
ln -sf "$PWD/packages/cli/dist/main.js" ~/.local/bin/ipa
chmod +x packages/cli/dist/main.js
```

Make sure `~/.local/bin` is on your shell `PATH`:

```sh
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

Verify the command:

```sh
which ipa
ipa --help
```

If `ipa` is not found in the current shell after installation, reload your shell
config, for example:

```sh
source ~/.zshrc
```

The CLI entrypoint is `ipa` via `@ipa/cli`
(`packages/cli/dist/main.js` after build).

### Update

`ipa update` locates the git checkout behind the running `ipa` binary, fetches
upstream, and reports how many commits behind it is. `--apply` runs
`git pull --ff-only`, `pnpm install`, and `pnpm run build`; the `~/.local/bin/ipa`
symlink keeps pointing at the rebuilt output, so no relink is needed.

```sh
ipa --version        # e.g. ipa 0.1.0 (3e09d15)
ipa update           # show pending upstream commits and the commands to run
ipa update --apply   # fast-forward pull and rebuild
```

Apply refuses to run while the checkout has uncommitted changes or has
diverged from upstream. After a CLI update, run `ipa harness status`; if it
reports outdated components, refresh them with `ipa harness update <target>`.

### Obsidian plugin

`ipa obsidian` deploys the built Obsidian plugin bundle into the active vault's
`.obsidian/plugins/ipa-obsidian/`. `install` creates the plugin folder and copies
the built bundle (enable it in Obsidian afterwards); `sync` refreshes an existing
install with the current build and does nothing if the vault has no install.

```sh
ipa obsidian install   # first-time deploy into the active vault
ipa obsidian sync      # refresh an existing install with the current build
```

The file explorer's note menu and the command palette also offer **Delete with
subgraph**, which runs the same plan as `ipa note delete --subgraph`, lists every
note it will delete or unlink in a confirmation dialog, and trashes the notes
through Obsidian's "Deleted files" setting.

**Add ref** in the same menu (or on a file-explorer multi-selection, or the
palette command **Add ref to note(s)**) searches for a parent and adds it to the
ref list of every selected note, like `ipa note set <notes...> --field <refs>
--add "[[Parent]]" --apply`. Notes that already carry the ref are left untouched.

Only release assets are copied (`main.js`, `manifest.json`, `styles.css`,
`versions.json`); the plugin's `data.json` settings are never touched.
`ipa update --apply` rebuilds the bundle and runs the sync automatically when the
active vault already carries an install.

## Quickstart

```sh
# Register a default profile. `~` is expanded at runtime.
ipa profile init --vault ~/ipa

# Add another profile and make it the default.
ipa profile new work /Users/mac/Documents/workspace/sync/IPA --default

ipa profile current

# Search. Several quoted queries run in one call against one loaded vault.
ipa engine search "ipa cli" --explain --max 5
ipa search "ipa cli" "하네스" "벤치마크"

# Render a centered, depth-limited ASCII neighborhood from refs and wikilinks.
ipa graph "Alpha" --depth 2

# List the active search channels (builtin/profile + vault-local plugins).
ipa engine channels

# Show IPA concepts rendered with this vault's real field/folder names,
# plus vault operating rules from .ipa/harness/fragments/.
ipa convention

# Validate convention (per-note rules by default).
ipa convention check --summary

# Plan and apply formatter fixes.
ipa formatter plan
ipa formatter apply
ipa formatter apply --note "Alpha"
ipa formatter apply --note "Alpha" "Beta"

# Tune with the built-in tpe-lite optimizer, save best JSON, then optionally activate it.
ipa tune --trials 200
ipa tune list
ipa tune use 2026-05-04T09-12-44.json
```

Optional AI harness install:

```sh
ipa harness init codex
ipa harness install codex
ipa harness install claude
ipa harness install opencode
ipa harness update claude
ipa harness doctor
```

`harness init` is an alias for `harness install`. `install <target>` supports
`codex`, `claude`, and `opencode`; the default target is `codex`. A normal
install keeps only the global skill/prompt, vault prompt, session environment,
silent edit ledger, and Stop lint gate (plus Claude permissions).
Prompt evidence, call counting, path nudges, vault-local helper skills, and the
plugin authoring scaffold are opt-in components.

Component selectors adjust an install:

```sh
ipa harness install opencode --with hook:evidence
ipa harness install opencode --only skill,prompt
ipa harness install codex --only hook:formatter-gate
```

Harness install/init adds user-global IPA skills/hooks for Codex, Claude, or
OpenCode, a vault-local `AGENTS.md` guidance block, and
`.ipa/harness/*` metadata. Add `--with local-skills,plugin-scaffold` when the
vault also needs focused helper skills and the `.ipa/plugins` authoring
scaffold. For the `claude` target it also registers a
`Bash(ipa *)` allow rule in `~/.claude/settings.json` (the `permissions`
component) so `ipa` commands run without a per-call approval prompt; the
user-owned settings file is read-merge-written and never clobbered. Opt out
with `--without permissions`.

## Vault-local plugins

User plugins live inside the vault:

```text
{vault}/.ipa/plugins/
  search/              # *.js exporting search(query, notes)
  rules/               # *.js exporting rule(s) with check() and/or fix()
```

Load order is:

1. builtin defaults
2. `{vault}/.ipa/plugins/search/*.js`
3. `{vault}/.ipa/plugins/rules/*.js`

Vault-local plugins are trusted local code and are enabled by default.
`.ipa/config.yaml` can disable builtin/plugin behavior globally, by surface,
by kind, or by individual plugin path.

## Profiles and vault config

The machine-local profile registry lives at `~/.config/ipa/profile.yaml`:

```yaml
profiles:
  sample:
    vault_path: /Users/me/sync/IPA
    default: true
  work:
    vault_path: /Users/me/work/IPA
```

`default: true` is the fallback when a command has neither `--vault` nor
`--profile` and no project-local `.ipa-profile` / `.ipa-config` or
`IPA_PROFILE` selection. If there is no selected profile and no default, the
command fails.

For project-local selection, put one of these files in the working directory
or a parent directory:

```sh
printf "sample\n" > .ipa-profile
```

```yaml
# .ipa-config
profile: sample
# or
vault_path: /Users/me/sync/IPA
```

Bootstrap the file with `ipa config init` (refuses to clobber an existing
config unless `--force`). It writes the default `mapping` template below from
core's own defaults; `--inbox/--project/--archive` record an existing folder
layout at creation time. Match the folder/field names to the vault's real
structure, not the other way around — then `ipa doctor` to verify.

Vault-local portable config lives at `{vault}/.ipa/config.yaml`:

```yaml
mapping:
  fields:
    note_type: type
    refs: ref
    tags: tags
    created_at: date_created
    updated_at: date_modified
    aliases: aliases
  folders:
    inbox: "00 Inbox"
    project: "01 Project"
    archive: "02 Archive"
  date_format: "YYYY/MM/DD (ddd) HH:mm:ss"
test:
  file: .ipa/tune/testsets/testset.json
weights:
  file: .ipa/tune/results/2026-05-06T21-30-00.json
link:
  stopwords: [참여자, 요약]
  ignored_headings: [전사문, transcript]
convention:
  enabled: true
  builtin: true
rules:
  enabled: true
  builtin: false
  plugins: true
  only:
    - vault.frontmatter_order
  ignore:
    - vault.heading.start_h2
  items:
    vault.heading.start_h2: false
    vault.obsidian.inline_tags_to_yaml: false
files:
  exclude:
    - AGENTS.md
    - 90 Settings/Profile Fixtures/**
    - 99 Fixtures/**
```

`mapping` is the vault-local declarative mapping for IPA's semantic
fields/folders. In the JS/TS runtime, custom mapping must live in
`{vault}/.ipa/config.yaml`; profile-local code fallbacks are not loaded.

`rules.enabled` disables the whole validator/formatter rule engine.
`rules.builtin` controls builtin rules, `rules.plugins` controls vault-local
rule plugin files, and `rules.items` controls individual rule ids from either
builtin or plugin sources.

`convention` controls `ipa convention check`; `formatter` controls
`ipa formatter plan/apply`. `builtin: false` disables builtin rules for
that surface. `plugins` can be `true`/`false`, a list like
`["lint"]`, or a mapping of plugin directories. `only` and `ignore`
filter by rule code after loading.

`mapping.date_format` sets the timestamp format core writes into the mapped
date fields (tokens: `YYYY MM DD ddd HH mm ss`); the default is
`YYYY/MM/DD (ddd) HH:mm:ss`. `link.stopwords` and `link.ignored_headings` extend the
link-suggestion vocabulary: stopwords are dropped from semantic queries and
body text under ignored headings is skipped, so vault-specific formats
(meeting transcripts, boilerplate sections) stay out of link suggestions.

`files.exclude` removes Markdown files from the active note set for
search, traversal, validation, review, cache, and refactor operations.
Matching directories are pruned before traversal, so their contents are
not read or treated as link targets. Exclude patterns are vault-relative
paths or globs, and emoji characters can be used directly in those
patterns, for example `**/🏠 *` for emoji-prefixed utility notes.
Validation still recognizes individually excluded files as link targets,
so utility files can stay outside the IPA graph without creating link noise.

Portable runtime state stays in the vault:

```text
{vault}/.ipa/
  config.yaml
  plugins/
  tune/
    testsets/             # *.json eval sets used by ipa tune
    results/              # immutable tune artifacts
  cache/
    manifest.json
    files.jsonl
    graph.json
```

A working sample lives at [`examples/sample_profile/`](examples/sample_profile/) —
copy the directory and read [`examples/sample_profile/README.md`](examples/sample_profile/README.md).

## Authoring

Initialize the vault-local plugin workspace first:

```sh
ipa plugin init
```

This creates an IDE-friendly JavaScript authoring scaffold:

```text
{vault}/.ipa/plugins/
  jsconfig.json
  types/ipa-plugin.d.ts
  rules/_example-title-length.js
  search/_example-heading-search.js
```

Example files start with `_`, so IPA ignores them until you rename or copy
them to a non-underscore filename.

### Convention rule

Builtin validation is limited to IPA concepts and configured field/folder
mapping. Vault-specific title styles, prefix markers, and app metadata belong
in vault-local rule plugins. A rule can expose `check()` for validator output,
`fix()` for formatter patches, or both. The rule context carries the parsed
`.ipa/config.yaml` as `ctx.config`, so a rule can read its own settings from a
vault-owned config key instead of hard-coding thresholds.

A `fix()` must settle: run on its own output it returns no change. Otherwise
format-on-save and the Stop gate rewrite the note on every save. `ipa plugin
doctor` formats the vault twice in memory and warns (`rule.unstable_fix`) about
any fix rule that still changes a note on the second pass.

```js
// {vault}/.ipa/plugins/rules/short-note-title.js
// @ts-check

/** @type {import("../types/ipa-plugin").Rule[]} */
export const rules = [{
  code: "sample.short_note_title",
  severity: "info",
  check(note) {
    if ((note.id ?? "").trim().length >= 6) return [];
    return [{
      message: "note title is very short for this vault convention"
    }];
  }
}];
```

The rule context also exposes title-normalized graph counts:
`ctx.childCount(note)` returns how many notes point at `note` through the
mapped refs field (its children), and `ctx.backlinkCount(note)` counts inbound
references plus wikilinks. Both normalize titles the same way builtin matching
does (NFC + case-insensitive + emoji/whitespace) and each call scans the loaded
note set (O(N) per call), so cache the result instead of calling per candidate
inside a hot loop. The scaffolded `_example-overfull-index.js` rule uses
`ctx.childCount` to flag index notes that have grown past a vault-configured
child ceiling.

### Search channel

```js
// {vault}/.ipa/plugins/search/heading-match.js
// @ts-check

/** @type {import("../types/ipa-plugin").SearchPlugin} */
export async function search(query, notes) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return notes
    .filter((note) => note.body.toLowerCase().includes(`# ${q}`) || note.body.toLowerCase().includes(`## ${q}`))
    .map((note) => ({
      note: note.id,
      score: 1,
      reason: { matched: "heading" }
    }));
}
```

Search plugins return scored note hits. Lint plugins return issue objects.
Formatter plugins return patch-like objects consumed by `ipa formatter plan`
and `ipa formatter apply`.

A search plugin module may export any of three surfaces (see the generated
`.ipa/plugins/types/ipa-plugin.d.ts` for the full contract): a legacy
`search(query, notes, ctx)` whose scores are added after channel weighting; a
`channel = { name, defaultWeight, phase?, search(ctx) }` descriptor whose
scores are max-merged into a weighted, tunable channel (`phase` may target the
builtin `related`/`project` passes); and `postRank(hits, ctx)` which can
re-order or filter the weighted ranking before the result cap. The `ctx`
passed to all three carries `config` (vault config), `lookup` (O(1) note
resolution), and `prepared` (the same per-note precomputation — lowercased
body, token sets, keyword text — that builtin channels score against), so
plugins do not re-normalize note bodies per query.

Session gates (`.ipa/plugins/gates/*.js`) extend the harness Stop gate with
vault-owned policy: each gate exports `{ name, check(ctx) }`, receives the
notes this session created or edited (`ctx.session.edits`) plus the loaded
vault, and returns `{ block: true, message }` to hold the final response until
the condition is fixed — whatever "finished" means in that vault's own
operating policy (a companion note that must move together, a report that
must be linked before the session ends). The Stop hook consults
`ipa harness gate`, which combines the builtin formatter check with all
enabled gates; a gate that throws is reported but never blocks. Disable
individual gates via `gates.plugins` in `.ipa/config.yaml`.

Beyond the edited notes, a gate also receives `ctx.session.pending_mutations` —
the ipa mutation dry-runs this session previewed but never confirmed with
`--apply` (`ipa link`/`cascade` plans, `rename`/`move`/`refactor` dry-runs),
recorded directly by the CLI at command-name granularity. Returning
`{ block: false, message }` instead of `block: true` surfaces the message as a
non-blocking warning at session end rather than holding the response. The
scaffolded, disabled `_example-unapplied-mutation-gate.js` shows the idiom:
warn when a preview never got applied.

## Tune workflow

`ipa tune` saves the best params from each run as an immutable JSON under
`{vault}/.ipa/tune/results/{timestamp}.json`. `ipa tune --apply` saves the
same artifact and also rotates the active pointer:

```yaml
# {vault}/.ipa/config.yaml
weights:
  file: .ipa/tune/results/2026-05-06T21-30-00.json
```

The pointed-at JSON contains `threshold`, `max_results`, `weights`, plus a
`study` block. Search params merge in priority order
**default < profile registry < weights.file < env < cli**. A stale or
missing pointer falls back to registry/builtin values.

Useful subcommands:

| Command | What it does |
|---|---|
| `ipa tune eval [--testset NAME]` | Baseline loss/metrics with the *current* active params |
| `ipa tune` (run, with optional `--apply`) | Run tuning and save the best result JSON |
| `ipa tune analyze` | Threshold distribution diagnostics |
| `ipa tune replay [history.jsonl|result.json]` | Recompute trial losses against the current vault/testset |
| `ipa tune log` | Inspect recorded search events |
| `ipa tune testset init/list/show/validate/draft/add` | Create, inspect, validate, draft, or extend vault-local testsets |
| `ipa tune label [--query Q --target NOTE]` | Record or list labelled query outcomes |
| `ipa tune list` | History (newest first), ★ active marker |
| `ipa tune use <filename>` | Flip the pointer; rollback to a past result |

Tune evaluates the active query pack and stores immutable result artifacts
under `.ipa/tune/results`. The optimizer is fixed to `tpe-lite`; users keep
the existing `ipa tune --trials N` command shape. By default, tune reads the
vault-local testset declared at `.ipa/config.yaml` `test.file`; the bundled
`ipa-cli-core` pack is a sample fixture pack and is only used when explicitly
requested.

For tune-data collection, run searches with logging enabled:

```sh
IPA_SEARCH_LOG=1 ipa search "keyword"
ipa tune log
ipa tune testset draft --file testset.json
```

With the opt-in `hook:evidence` component, the Codex or Claude
`UserPromptSubmit` hook also
records user prompt events in the same JSONL log with `event_type: "prompt"`,
and writes the current prompt context under `.ipa/tune/logs/`. Subsequent plain
`ipa search "keyword"` commands are logged automatically from that prompt
context, even when the agent runtime does not propagate session env-file
exports. Logged `ipa search` events include `agent`, `session_id`, `turn_id`,
`prompt_event_id`, `source_prompt`, and `generated_query`. If an agent does not
run a search for a prompt, only the prompt event remains.

## Harness

`ipa harness` manages both user-global AI harness files and vault-local
metadata under `.ipa/harness/`. `install <target>` supports `codex`, `claude`,
and `opencode`; `init <target>` is the same bootstrap command. The default
target is `codex`. The lean default installs `skill`, `prompt`, `local-prompt`,
`hook:session-env`, `hook:markdown-nudge` (a silent edit ledger), and
`hook:formatter-gate` (the Stop lint gate); Claude also installs `permissions`, while OpenCode
adds its required plugin adapter. Component selectors adjust an install:
`--only <component...>` installs just the named components, `--with
<component...>` adds components to the default set, and `--without
<component...>` removes components from the default set.

Harness providers use a ports-and-adapters boundary under
`packages/core/src/harness/`: the common application service owns lifecycle,
manifest, managed-file, and doctor behavior, while each adapter owns its
paths, supported components, hook registration, plugin markers, permissions,
and hook output schema. Adding a provider requires an adapter plus a registry
entry and contract tests; common lifecycle code must not branch on provider
names.

```sh
ipa harness install opencode --with hook:evidence
ipa harness install opencode --only skill,prompt
ipa harness install codex --only hook:formatter-gate
```

Installed harness files are generated from templates inside the CLI. After a
CLI update, `ipa harness status` and `ipa harness doctor` compare the installed
files against the current templates and list any target with
`outdated_components` plus an update hint. `ipa harness update <target>`
preserves a custom component selection, while default-mode installs follow the
current version's lean defaults. Renamed or dropped hook scripts and managed
IPA skills recorded by the previous manifest are removed; marker-less
user-owned forks are preserved.

To fork a managed file (for example, to localize a vault-local skill), remove
the `IPA_HARNESS_MANAGED` marker from it. Marker-less files are user-owned:
install, update, and uninstall leave them untouched (install reports them as
`skipped_user_owned`), doctor stops flagging them as missing or outdated, and
`ipa harness status` lists them under `user-owned`.

Forking is the escape hatch; the primary way to add vault operating rules to
managed prompt surfaces is **fragments**. Drop a Markdown file under
`.ipa/harness/fragments/` named after the artifact it extends — `skill.md`
(global IPA skill), `prompt.md` (global prompt block), `local-prompt.md`
(vault prompt block), or a vault-local skill name such as `ipa-rule.md` — and
run `ipa harness update <target>`. The fragment is inlined into the rendered
artifact as a `## Vault Operating Rules` section. Because doctor and
`outdated_components` compare installed files against template **plus**
fragment, fragment-based customization is never flagged as a problem; editing
a fragment simply shows the component as outdated until the next
`harness update`. Unknown fragment names are flagged by doctor
(`harness.fragment_unknown`), and `ipa harness status` lists active fragments.

For the selected target, install writes:

- user-global IPA CLI skill: `~/.codex/skills/ipa/SKILL.md`,
  `~/.claude/skills/ipa/SKILL.md`, or `~/.config/opencode/skills/ipa/SKILL.md`
- user-global `SessionStart` environment hook that carries the harness session ID and exports `IPA_SEARCH_LOG=1`
- user-global silent post-write Markdown edit ledger
- user-global `Stop` lint gate that formats and validates edited vault notes
- vault-local manifest under `.ipa/harness/<target>/`
- vault-local system prompt block in `AGENTS.md`, shared by every target
  (Claude Code 2.1.277+ reads `AGENTS.md` when the vault has no `CLAUDE.md`;
  updating a Claude install from an older CLI moves the block out of `CLAUDE.md`)
- optional (`--with hook:evidence`) prompt evidence recorder
- optional (`--with local-skills`) vault-local `ipa-rule`, `ipa-config`,
  `ipa-tune`, `ipa-review`, and `ipa-consult` helper skills under the target's
  `.agents/skills`, `.claude/skills`, or `.opencode/skills` directory
- optional (`--with plugin-scaffold`) vault-local `.ipa/plugins` scaffold with JS types and disabled rule/search
  examples

OpenCode native locations differ from Codex/Claude. User-global files land
under `~/.config/opencode/`: `~/.config/opencode/AGENTS.md` (managed system
prompt), `~/.config/opencode/skills/ipa/SKILL.md` (IPA CLI skill), and
`~/.config/opencode/plugins/ipa-harness.js` (plugin that records prompt
events). Vault-local files are `AGENTS.md` and `.opencode/skills/...` helper
skills.

OpenCode evidence behavior has one limitation: the OpenCode plugin can record
prompt events, but unlike Claude's `UserPromptSubmit` hook it cannot inject
additional model context into the running turn. The IPA nudge instructions
reach the model only through the managed `AGENTS.md` and skill text, not via a
hook-injected context block.

The harness does not restrict where agents write: vault Markdown can be created
and edited directly in any folder. The inbox-first lifecycle stays a convention
taught by the prompts and `ipa convention`; a vault that wants to enforce it can
add a gate plugin under `.ipa/plugins/gates/`.

The opt-in call-counter hook (`--with hook:call-counter`) warns an agent that is making an
unusual number of `ipa` calls in a single session. Its thresholds are
vault-configurable:

```yaml
harness:
  call_counter:
    warn_at: 10        # first warning after this many ipa calls in a session
    repeat_every: 6    # re-warn every N calls after the first
```

Defaults are `warn_at: 10` / `repeat_every: 6`. These values are baked into the
generated hook script at `ipa harness install` / `update` time, so editing them
in `.ipa/config.yaml` leaves the installed script stale — doctor reports the
component as outdated (`component_outdated`) until you re-run
`ipa harness update <target>`.

Harness recall is explicit by default: self-contained coding or general
questions do not trigger a vault scan. The user must ask for IPA/vault/note
work, name a vault note/path, or invoke the `ipa` skill. A vault that wants the
older context-sensitive behavior can opt in and then refresh each installed
target:

```yaml
harness:
  recall: contextual
```

Use `ipa search`, `ipa view`, and `ipa context` only as needed, batching related
queries or titles in one command. `ipa help` is the concise everyday command
index, `ipa help --all` is the complete index, and `ipa <command> --help` is
the syntax source of truth.

When a vault note is edited through a raw editor tool, the post-write hook
silently records it under `.ipa/harness/formatter-pending.json`. At session end
the `Stop` gate finalizes those notes itself (formatter apply plus note-scoped
validation), so agents never call `ipa note finalize`. A note whose file
changed after the recorded edit (for example, another device synced a change
in) is validated but not rewritten, so the gate never races a sync into a
conflict. Only validator errors
block, and only once per edit: the linted notes leave the ledger, so an error
the agent cannot fix never locks the session, while a fix re-records the note.
Warnings are surfaced without blocking. Outside a harness session, run
`ipa note finalize "Note A" "Note B"` for the same postflight; core-backed
writes such as `inbox add`, `note set --apply`, and `note replace --apply`
perform it automatically.

The vault-local prompt stays pointer-level: it identifies the mapped folders,
`ipa convention`, CLI help, and the Stop lint. Exact plugin and
maintenance workflows remain in the CLI help and optional helper skills.

The optional helper skills split specialized IPA operations into focused workflows:
`ipa-rule` for rule plugins and formatter-backed conventions, `ipa-config` for
`.ipa/config.yaml` and profile registry work, `ipa-tune` for search-log
sampling, labelled testsets, tune result analysis, and activating selected
results, `ipa-review` for vault-wide or subtree structural health checks with approved fixes, and
`ipa-consult` for IPA concept Q&A and friction counseling — it explains design
intent from `ipa convention` and routes complaints ("search misses", "inbox
piles up", "I keep violating X") to the skill or mechanism that fixes the
cause. Vault-
specific policy for these workflows (naming conventions, thresholds, SoT
rules) belongs in matching `.ipa/harness/fragments/*.md` files, not in forked
skill copies. Inbox triage now uses `ipa inbox --help` and `ipa convention`
directly instead of shipping a dedicated `ipa-triage` skill.

## Vault skill compatibility

The vault skill at `~/ipa/.claude/skills/_shared/scripts/` ships its own
standalone vault scripts and runs them directly — **it does not invoke
`ipa`**. The CLI is now maintained as a JS/TS package workspace.

The legacy-compatible `ipa search` / `view` / `traversal` / `validator` /
`refactor` command surfaces now route through `@ipa/core` services. The
old in-package parity oracle has been removed.

| Command            | Routing                              | Internal logic                                                         |
|--------------------|--------------------------------------|------------------------------------------------------------------------|
| `list-channels`    | `packages/cli` → `@ipa/core.CHANNELS` | Registry inspection for the 9 builtin search channels.                 |
| `list-rules`       | `packages/cli` → `@ipa/core.RULES`    | Registry inspection for the 11 builtin validator rules.                |
| `list-refactors`   | `packages/cli` → `@ipa/core.REFACTORS`| Registry inspection for the 7 refactor recipes.                        |
| `view`             | `@ipa/core.viewNote`                 | Note rendering with context header, frontmatter, body/structure, footer. |
| `traversal`        | `@ipa/core.traversal`                | Ref-based up/down/siblings/root traversal.                             |
| `graph`            | `@ipa/core.graphTopology`            | Centered ref/wikilink topology rendered as a depth-limited ASCII tree. |
| `context`          | `@ipa/core.buildContext`             | Compact agent context pack with selected notes, excerpts, and local graph. |
| `validator`        | `@ipa/core.validateVault`            | Validator engine plus formatter-aware issue reporting; `--note` scopes output to edited notes. |
| `search`           | `@ipa/core.searchVault`              | Weighted builtin and vault-local JS plugin search.                     |
| `refactor`         | `@ipa/core.refactorVault`            | Parse-layer scan/filter plus frontmatter/body mutation.                |
| `note replace`     | `@ipa/core.replaceInNote`            | Core note lookup plus raw-note replacement; syncs `date_modified` and cleans consumed `.tmp` inputs on apply. |
| `note set`         | `@ipa/core.setNoteField`             | Frontmatter-only edits (scalar `--value`, list `--add`/`--remove`) without exact-match blocks. |
| `note finalize`    | `@ipa/core.finalizeNotes`             | One-call formatter apply plus note-scoped validation after raw editor changes. |
| `digest`           | `@ipa/core.digestNote`               | One-call index summary: children with modified dates, section titles, and snippets. |
| `note redirect`    | `@ipa/core.redirectNotes`            | Repoint every wikilink/ref from source notes to a target; optional archive of sources. |
| `note delete`      | `@ipa/core.deleteNote`               | Delete one note; `--subgraph` also deletes every ref descendant whose refs all point into the deleted set. A surviving note loses its refs into the set, except a child whose only parent is deleted, which keeps the ref and is reported as orphaned. Body links never pull a note in and are reported when left dangling. `--apply` moves the notes into `.trash/` (keep `.trash/**` in `files.exclude`). |
| `cascade`          | `@ipa/core.cascadeNote`              | Staged ripple for a note: appliable ref/link wiring plus report-only overlap candidates. |
| `update`           | `@ipa/core.selfUpdate`               | Git-checkout self-update: plan shows behind-count/commands, apply runs ff-only pull + rebuild. |
| `harness update`   | `@ipa/core.harnessUpdate`            | Uninstall + reinstall harness files with the current templates, preserving component selection. |

Compatibility is guarded by JS fixtures under
`packages/test-vaults/fixtures/` and the CLI/core regression tests.

## Layout

```text
packages/
  core/              # parser, graph, search, validation, cache, contract, plugin, tune
  cli/               # ipa command entrypoint and renderers
  builtin-rules/     # builtin registry metadata
  test-vaults/       # canonical JS runtime fixtures
```

## Testing

```sh
pnpm test
pnpm run test:contracts
pnpm run test:cli
pnpm run smoke
```

Behavioral benchmark (LLM sessions, on-demand — see [bench/README.md](bench/README.md)):

```sh
npm run bench -- --smoke   # 6 scenarios × sonnet
npm run bench -- --full    # full catalog
```

## License

Internal — see project owner.
