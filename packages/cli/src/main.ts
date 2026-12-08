#!/usr/bin/env node
import { readFile, unlink } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import Table from "cli-table3";
import { Command } from "commander";
import * as colors from "yoctocolors";
import {
  REFACTORS,
  buildContext,
  cacheClean,
  cascadeNote,
  cacheDoctor,
  cacheInspect,
  cacheStatus,
  cliVersionInfo,
  configInit,
  contractExportFixtures,
  contractList,
  contractValidate,
  contractValidateOutput,
  conventionShow,
  createProfile,
  deleteNote,
  digestNote,
  doctor,
  formatVault,
  finalizeNotes,
  graphTopology,
  harnessDoctor,
  harnessInstall,
  harnessStatus,
  harnessUninstall,
  harnessSessionGate,
  obsidianPluginSync,
  harnessUpdate,
  inboxAdd,
  inboxTriage,
  initProfileRegistry,
  linkApply,
  linkPlan,
  listPlugins,
  listProfiles,
  listRules,
  listSearchChannels,
  loadNotes,
  loadNotesForView,
  moveNote,
  pluginDoctor,
  pluginDryRun,
  pluginInit,
  readVaultConfig,
  recordHarnessMutation,
  rebuildCache,
  redirectNotes,
  refactorVault,
  replaceInNote,
  renameNote,
  resolveSettings,
  reviewVault,
  searchVault,
  searchVaultMany,
  selfUpdate,
  suggestLinks,
  setDefaultProfile,
  setNoteField,
  traversal,
  tuneAnalyze,
  tuneEval,
  tuneLabel,
  tuneList,
  tuneLog,
  tuneReplay,
  tuneRun,
  tuneTestsetAdd,
  tuneTestsetDraft,
  tuneTestsetInit,
  tuneTestsetList,
  tuneTestsetShow,
  tuneTestsetValidate,
  tuneUse,
  validatePlugin,
  validateVault,
  viewNote
} from "../../core/dist/index.js";

const PRETTY = Boolean((process.stdout.isTTY || process.env.IPA_FORCE_PRETTY === "1") && !process.env.NO_COLOR);

const COMMAND_GROUP_BY_NAME = {
  search: "Core commands",
  view: "Core commands",
  convention: "Core commands",
  digest: "Core commands",
  cascade: "Core commands",
  traversal: "Core commands",
  graph: "Core commands",
  validator: "Core commands",
  context: "Core commands",
  formatter: "Operations",
  refactor: "Operations",
  note: "Operations",
  rename: "Operations",
  move: "Operations",
  inbox: "Operations",
  link: "Operations",
  review: "Operations",
  add: "Legacy aliases"
};

const DEFAULT_COMMANDS = ["search", "view", "context", "inbox", "note", "review", "doctor", "help"];
const DEFAULT_COMMAND_SET = new Set(DEFAULT_COMMANDS);

const COMMAND_DESCRIPTIONS = {
  help: "Show help for any registered command path",
  search: "Search notes with active weights and plugins",
  view: "Show note overviews, sections, or full content",
  digest: "Summarize an index or root note and its children",
  cascade: "Plan or apply refs, links, and overlap discovery for a note",
  traversal: "Walk refs, backlinks, siblings, and roots in one direction",
  graph: "Render a depth-limited ASCII graph around one note",
  validator: "Validate IPA invariants and vault-local rules",
  doctor: "Run basic vault setup checks",
  context: "Build note context for an agent prompt",
  rename: "Rename a note and update links",
  move: "Move a note and update links",
  note: "Apply core-backed scripted note edits",
  "note replace": "Replace an exact text block in one note",
  "note set": "Set or update a mapped frontmatter field",
  "note redirect": "Redirect references from source notes to a target note",
  "note finalize": "Format and validate raw Markdown edits in one call",
  "note delete": "Delete a note, or with --subgraph the notes that only hang under it",
  add: "Import a draft into the configured inbox (legacy alias)",
  refactor: "Plan or apply refs, tags, and wikilink rewrites",
  config: "Initialize or inspect vault configuration",
  "config init": "Create the vault's .ipa/config.yaml",
  "config show": "Show the resolved vault and profile context",
  profile: "Manage machine-local vault profiles",
  "profile init": "Initialize the profile registry",
  "profile new": "Add or update a named profile",
  "profile list": "List configured profiles",
  "profile current": "Show the default profile",
  "profile use": "Set the default profile",
  engine: "Inspect low-level search engine behavior",
  "engine channels": "List active search channels",
  "engine search": "Run a search with diagnostic output",
  convention: "Show IPA concepts or run active convention checks",
  "convention show": "Show IPA concepts rendered through the active mapping",
  "convention check": "Run active convention checks",
  formatter: "Plan or apply fixes from active rules",
  "formatter plan": "Preview formatter patches",
  "formatter apply": "Apply formatter patches",
  inbox: "Create or triage inbox notes",
  "inbox add": "Import a draft into the configured inbox",
  "inbox triage": "Suggest or apply refs and tags for inbox notes",
  update: "Update the ipa CLI from its git checkout",
  obsidian: "Install or sync the Obsidian plugin bundle",
  "obsidian install": "Install the built plugin bundle into the active vault",
  "obsidian sync": "Refresh an existing vault plugin installation",
  harness: "Install and inspect AI harness integrations",
  "harness status": "Show installed harness component state",
  "harness init": "Initialize harness components",
  "harness install": "Install harness components",
  "harness uninstall": "Remove managed harness components",
  "harness update": "Update installed harness components",
  "harness doctor": "Validate installed harness files",
  "harness gate": "Run the session-end lint gate",
  cache: "Inspect and maintain the vault-local parsed cache",
  "cache status": "Show stale cache entries",
  "cache rebuild": "Rebuild manifest, files, and graph cache",
  "cache clean": "Remove cache artifacts",
  "cache inspect": "Inspect cache data for one note",
  "cache doctor": "Diagnose cache and plugin fingerprints",
  link: "Suggest, persist, and apply wikilink edits",
  "link suggest": "Suggest links for one note",
  "link plan": "Write a guarded link plan",
  "link apply": "Apply a saved link plan",
  review: "Audit IPA convention, inbox lifecycle, and duplicate basenames",
  contract: "Validate runtime contract fixtures and command output",
  "contract list": "List known runtime contracts",
  "contract validate": "Validate a contract fixture",
  "contract validate-output": "Validate serialized command output",
  "contract export-fixtures": "Export current contract fixtures",
  plugin: "Create, inspect, and test vault-local plugins",
  "plugin init": "Create the vault-local plugin authoring scaffold",
  "plugin list": "List enabled vault plugins",
  "plugin doctor": "Validate all vault plugin contracts",
  "plugin validate": "Validate one plugin file",
  "plugin dry-run": "Run one plugin without installing changes",
  tune: "Evaluate search quality and run the tpe-lite optimizer",
  "tune help": "Show tune command help",
  "tune eval": "Evaluate active search parameters",
  "tune list": "List saved tune result files",
  "tune use": "Activate a saved tune result",
  "tune analyze": "Inspect threshold candidates and target scores",
  "tune replay": "Replay saved trials against the current vault",
  "tune label": "Record a labeled search event",
  "tune log": "Show recorded search events",
  "tune testset": "Manage vault-local search testsets",
  "tune testset list": "List vault-local testsets",
  "tune testset init": "Create and optionally activate a testset",
  "tune testset show": "Show a testset",
  "tune testset validate": "Validate testset targets",
  "tune testset draft": "Draft test cases from search logs",
  "tune testset add": "Add one labeled test case",
  "tune pack": "Inspect built-in query packs",
  "tune pack list": "List built-in query packs",
  "tune pack eval": "Evaluate a built-in query pack",
  "list-channels": "List active search channels",
  "list-rules": "List active builtin and vault-local rules",
  "list-refactors": "List registered refactor recipes"
};

const COMMAND_EXTRAS = {
  search: {
    examples: [
      ["ipa search \"ipa cli\"", "Search the active vault"],
      ["ipa search \"Alpha\" --json", "Print structured results"]
    ],
    notes: [
      "Quote multi-word queries; multiple arguments run as separate queries unless --join is set.",
      "Text output lists a note once, under the first query that found it, and names the other matching queries after also:. --json keeps every query's full list."
    ]
  },
  graph: {
    examples: [
      ["ipa graph \"Alpha\"", "Render two hops around Alpha"],
      ["ipa graph \"Alpha\" --depth 3", "Expand to three hops"]
    ]
  },
  refactor: {
    notes: ["This command is vault-wide. Preview first; use `ipa note replace` for note-scoped literal edits."]
  },
  update: {
    notes: [
      "With --apply, ipa runs git pull --ff-only, installs dependencies, rebuilds, and syncs an existing Obsidian plugin install.",
      "After updating, run `ipa harness status` and `ipa harness update <target>` if managed components are outdated."
    ]
  }
};

async function settings(global) {
  return resolveSettings(global);
}

function print(payload, json = false) {
  if (json) console.log(JSON.stringify(payload, null, 2));
  else if (typeof payload === "string") console.log(payload);
  else console.log(render(payload));
}

function commandPath(command) {
  const names = [];
  for (let current = command; current?.parent; current = current.parent) names.unshift(current.name());
  return names.join(" ");
}

function commandRegistry(program) {
  const entries = [];
  const visit = (parent) => {
    for (const command of parent.commands) {
      entries.push({
        command,
        path: commandPath(command),
        name: command.name(),
        description: command.description()
      });
      visit(command);
    }
  };
  visit(program);
  return entries;
}

function optionTerm(option) {
  return option.flags;
}

function argumentTerm(argument) {
  const suffix = argument.variadic ? "..." : "";
  return argument.required ? `<${argument.name()}${suffix}>` : `[${argument.name()}${suffix}]`;
}

function commandUsage(command) {
  const path = commandPath(command);
  const argumentsText = command.registeredArguments.map(argumentTerm).join(" ");
  const subcommandText = command.commands.length ? "[COMMAND]" : "";
  return ["ipa [OPTIONS]", path, argumentsText, subcommandText].filter(Boolean).join(" ");
}

function formatHelp(program, options = {}) {
  const lines = [
    styleTitle("Usage: ipa [OPTIONS] COMMAND [ARGS...]"),
    "",
    program.description(),
    "",
    styleSection("Options:"),
    formatRows(program.createHelp().visibleOptions(program).map((option) => [optionTerm(option), option.description])),
    ""
  ];
  const groups = new Map();
  const rootEntries = commandRegistry(program).filter((item) => item.command.parent === program);
  const visibleEntries = options.all
    ? rootEntries
    : rootEntries
      .filter((item) => DEFAULT_COMMAND_SET.has(item.name))
      .sort((left, right) => DEFAULT_COMMANDS.indexOf(left.name) - DEFAULT_COMMANDS.indexOf(right.name));
  for (const entry of visibleEntries) {
    const group = options.all ? (COMMAND_GROUP_BY_NAME[entry.name] ?? "Runtime") : "Commands";
    const rows = groups.get(group) ?? [];
    rows.push([entry.name, entry.description]);
    groups.set(group, rows);
  }
  for (const group of options.all ? ["Core commands", "Operations", "Runtime", "Legacy aliases"] : ["Commands"]) {
    const rows = groups.get(group);
    if (rows?.length) lines.push(styleSection(`${group}:`), formatRows(rows), "");
  }
  lines.push(styleSection("Examples:"));
  lines.push(formatRows(options.all ? [
    ["ipa search \"ipa cli\"", "Search the active vault"],
    ["ipa --profile ipa-test review all", "Run a read-only review on a test profile"],
    ["ipa plugin dry-run search .ipa/plugins/search/custom.js --query Alpha", "Test a vault plugin"]
  ] : [
    ["ipa search \"ipa cli\" \"harness\"", "Search several facets in one call"],
    ["ipa view \"Note A\" \"Note B\" --full", "Read selected notes in one call"],
    ["ipa inbox add draft.md --title \"Memo\"", "Capture a draft into the inbox from any directory"]
  ]));
  lines.push("", styleMuted(options.all
    ? "Run `ipa <command> --help` for command-specific help."
    : "Run `ipa help --all` for advanced and administrative commands, or `ipa <command> --help` for exact syntax."));
  return `${lines.join("\n")}\n`;
}

function formatCommandHelp(command) {
  const path = commandPath(command);
  const lines = [
    styleTitle(`Usage: ${commandUsage(command)}`),
    "",
    command.description()
  ];
  if (command.commands.length) {
    lines.push("", styleSection("Commands:"), formatRows(command.commands.map((child) => [child.name(), child.description()])));
  }
  if (command.registeredArguments.length) {
    lines.push("", styleSection("Arguments:"), formatRows(command.registeredArguments.map((argument) => [argumentTerm(argument), argument.description ?? ""])))
  }
  const options = command.createHelp().visibleOptions(command);
  if (options.length) {
    lines.push("", styleSection("Options:"), formatRows(options.map((option) => [optionTerm(option), option.description])));
  }
  const extras = COMMAND_EXTRAS[path] ?? {};
  if (extras.examples?.length) lines.push("", styleSection("Examples:"), formatRows(extras.examples));
  if (extras.notes?.length) lines.push("", styleSection("Notes:"), ...extras.notes.map((note) => `  ${note}`));
  lines.push("");
  return lines.join("\n");
}

function colorize(text, apply) {
  return PRETTY ? apply(String(text)) : String(text);
}

function styleTitle(text) {
  return colorize(text, (value) => colors.cyan(colors.bold(value)));
}

function styleSection(text) {
  return colorize(text, (value) => colors.magenta(colors.bold(value)));
}

function styleMuted(text) {
  return colorize(text, colors.dim);
}

function styleGood(text) {
  return colorize(text, colors.green);
}

function styleWarn(text) {
  return colorize(text, colors.yellow);
}

function styleBad(text) {
  return colorize(text, colors.red);
}

function styleStatus(status) {
  if (String(status).toLowerCase() === "ok" || String(status).toLowerCase() === "installed") return styleGood(status);
  if (String(status).toLowerCase() === "error" || String(status).toLowerCase() === "failed") return styleBad(status);
  return styleWarn(status);
}

function render(payload) {
  if (Array.isArray(payload)) return payload.map(render).join("\n");
  if (!payload || typeof payload !== "object") return String(payload ?? "");
  if (payload.results && Object.hasOwn(payload, "query")) return renderSearchResults(payload);
  if (Array.isArray(payload.queries) && payload.queries.every((item) => item && Object.hasOwn(item, "query") && item.results)) return renderSearchMany(payload.queries);
  if (payload.pack && Object.hasOwn(payload, "misses")) return renderTuneEval(payload);
  if (payload.optimizer && payload.best) return renderTuneRun(payload);
  if (payload.thresholds && payload.target_scores) return renderTuneAnalyze(payload);
  if (Object.hasOwn(payload, "replayed")) return renderTuneReplay(payload);
  if (payload.events) return renderTuneLog(payload);
  if (payload.operation === "config-init") return renderConfigInit(payload);
  if (payload.operation === "obsidian-sync") return renderObsidianSync(payload);
  if (payload.file && Object.hasOwn(payload, "config_updated") && Object.hasOwn(payload, "created")) return renderKeyValues("Tune testset", payload);
  if (payload.testsets) return renderTableReport("Tune testsets", ["Active", "File"], payload.testsets.map((item) => [payload.active === item ? "yes" : "", item]));
  if (payload.convention && payload.markdown) return `${styleTitle("IPA convention")}\n\n${payload.markdown.trimEnd()}`;
  if (payload.installed && payload.plugin_scaffold) return renderHarnessStatus(payload);
  if (payload.target && Object.hasOwn(payload, "installed") && (payload.files || payload.removed)) return renderHarnessChange(payload);
  if (payload.plugin_root && payload.created && payload.skipped) return renderPluginInit(payload);
  if (payload.installed && payload.issues) return renderHarnessDoctor(payload);
  if (payload.status && payload.checks) return renderDoctor(payload);
  if (payload.issues) return renderIssues(payload);
  if (payload.plugins) return renderPlugins(payload);
  if (payload.operation === "graph") return renderGraphTopology(payload);
  if (payload.paths || payload.tree || payload.roots || payload.siblings) return renderTraversal(payload);
  if (payload.notes && payload.sources) return renderContext(payload);
  if (payload.channels) return renderChannels(payload.channels);
  if (payload.rules) return renderRules(payload.rules);
  if (payload.refactors) return renderRefactors(payload.refactors);
  if (payload.operation === "replace-in-note") return renderKeyValues("Note replace", payload);
  if (payload.operation === "set-note-field") return renderKeyValues("Note set", payload);
  if (payload.operation === "note-finalize") return renderNoteFinalize(payload);
  if (payload.operation === "digest") return renderDigest(payload);
  if (payload.operation === "redirect-notes") return renderRedirect(payload);
  if (payload.operation === "note-delete") return renderNoteDelete(payload);
  if (payload.operation === "cascade") return renderCascade(payload);
  if (payload.profile !== undefined && payload.vault_path && Object.hasOwn(payload, "created")) return renderKeyValues("Profile", payload);
  if (payload.profile !== undefined && payload.vault_path) return renderKeyValues("Active config", payload);
  if (payload.suggestions) return renderTableReport("Link suggestions", ["Suggestion", "Score"], payload.suggestions.map((item) => [item.target, item.score ?? "-"]));
  if (Object.hasOwn(payload, "up_to_date") || payload.reason === "not_a_git_checkout") return renderSelfUpdate(payload);
  if (payload.target && Object.hasOwn(payload, "updated")) return renderKeyValues("Harness update", { status: payload.status, target: payload.target, updated: payload.updated, components: (payload.components ?? []).join(", "), omitted: (payload.omitted_components ?? []).join(", ") || "-", "user-owned kept": (payload.skipped_user_owned ?? []).join(", ") || "-" });
  if (Array.isArray(payload.changes)) return renderTableReport("Planned changes", ["Note", "Path", "Target"], payload.changes.map((item) => [item.note ?? "-", item.path ?? "-", item.target ?? item.to ?? "-"]));
  return JSON.stringify(payload, null, 2);
}

// 여러 검색어 결과에서 같은 노트는 처음 나온 검색어 아래에 한 번만 보여 주고, 함께 걸린
// 다른 검색어를 also:로 붙인다. 표기만 다른 검색어(한글·영문)를 같이 넣으면 같은 노트가
// 검색어마다 반복돼 출력이 길어지고, 에이전트가 head로 잘라 뒤 검색어를 잃기 때문이다.
// JSON은 검색어별 결과를 그대로 둔다.
function renderSearchMany(queries) {
  const matchedBy = new Map();
  for (const item of queries) {
    for (const hit of item.results) {
      if (!matchedBy.has(hit.note)) matchedBy.set(hit.note, new Set());
      matchedBy.get(hit.note).add(item.query);
    }
  }
  const shown = new Set();
  return queries.map((item) => {
    const results = item.results.filter((hit) => !shown.has(hit.note));
    for (const hit of results) shown.add(hit.note);
    return renderSearchResults(item, { results, matchedBy });
  }).join("\n\n");
}

function renderSearchResults(payload, { results = payload.results, matchedBy = null } = {}) {
  const listedAbove = payload.results.length - results.length;
  const above = listedAbove ? `; ${listedAbove} listed above` : "";
  const lines = PRETTY
    ? [
        styleTitle(`Search results for '${payload.query}'`),
        styleMuted(`${payload.count} notes  threshold ${payload.threshold}  max ${payload.max_results}${above}`)
      ]
    : [`Search results for '${payload.query}': ${payload.count} notes (threshold ${payload.threshold}, max ${payload.max_results})${above}`];
  if (!payload.results.length) return `${lines.join("\n")}\n${styleWarn("No results.")}`;
  const alsoMatched = (hit) => {
    const others = [...(matchedBy?.get(hit.note) ?? [])].filter((query) => query !== payload.query);
    return others.length ? `  also: ${others.join(", ")}` : "";
  };
  if (PRETTY) {
    if (results.length) lines.push("", table(["Score", "Type", "Note", "Modified", "Refs"], results.map((hit) => [
      Number(hit.score).toFixed(3),
      hit.type ?? "?",
      `${hit.note}${alsoMatched(hit)}`,
      hit.modified ? String(hit.modified).split(" ")[0] : "",
      hit.refs?.join(", ") ?? ""
    ])));
  } else {
    for (const hit of results) {
      const refs = hit.refs?.length ? `  ref→ ${hit.refs.join(", ")}` : "";
      lines.push(`  [ ${Number(hit.score).toFixed(1)}] [${String(hit.type ?? "?").padEnd(5)}] ${hit.note}${refs}${alsoMatched(hit)}`);
      // path:line을 그대로 Read/Edit/grep에 넘길 수 있게 snippet 앞에 둔다.
      const meta = [
        hit.modified ? String(hit.modified).split(" ")[0] : null,
        hit.path ? `${hit.path}${hit.line ? `:${hit.line}` : ""}` : null,
        hit.snippet || null
      ].filter(Boolean).join(" · ");
      if (meta) lines.push(`         └ ${meta}`);
    }
  }
  if (payload.ref_distribution?.length) {
    lines.push("", styleSection("결과 노트들의 소속 인덱스/ref 분포 (2건 이상)"));
    if (PRETTY) lines.push(table(["Count", "Ref"], payload.ref_distribution.map((item) => [item.count, item.ref])));
    else {
      for (const item of payload.ref_distribution) {
        lines.push(`${String(item.count).padStart(4)}건  ${item.ref}`);
      }
    }
    lines.push("→ 2건+ 인덱스는 `ipa view \"노트명\"` 또는 `ipa traversal --down \"인덱스명\"` 권장");
  }
  return lines.join("\n");
}

function renderRedirect(payload) {
  const lines = [
    `Note redirect ${payload.apply ? "(applied)" : "(preview)"}`,
    `  ${payload.sources.join(", ")} → ${payload.target}`
  ];
  if (payload.changes?.length) {
    lines.push("", table(["Note", "Path", "Links", "Refs"], payload.changes.map((item) => [
      item.note, item.path ?? "-", item.links ? "yes" : "", item.refs ? "yes" : ""
    ])));
  } else {
    lines.push("", "No references to rewire.");
  }
  if (payload.archived?.length) {
    lines.push("", ...payload.archived.map((item) => `archive: ${item.note} → ${item.to}`));
  }
  if (!payload.apply) lines.push("", "Run again with --apply to write the changes.");
  else lines.push("", "Run `ipa validator` to confirm link integrity.");
  return lines.join("\n");
}

function renderNoteDelete(payload) {
  const lines = [`Note delete${payload.subgraph ? " --subgraph" : ""} ${payload.apply ? "(applied)" : "(preview)"} for '${payload.root}'`];
  lines.push("", `Delete (${payload.deleted.length}):`, ...payload.deleted.map((item) => `  - ${item.path}${item.trash ? ` → ${item.trash}` : ""}`));
  if (payload.unref.length) {
    lines.push("", `Keep, drop refs into the deleted set (${payload.unref.length}):`, ...payload.unref.map((item) => `  - ${item.note}: ${item.removed.join(", ")}`));
  }
  if (payload.orphaned.length) {
    lines.push("", `Children left without a parent, ref kept (${payload.orphaned.length}; --subgraph deletes them):`, ...payload.orphaned.map((item) => `  - ${item.note}`));
  }
  if (payload.dangling_links.length) {
    lines.push("", `Body links left pointing at deleted notes (${payload.dangling_links.length}):`, ...payload.dangling_links.map((item) => `  - ${item.note}`));
  }
  if (payload.warning) lines.push("", `warning: ${payload.warning}`);
  if (!payload.apply) lines.push("", "Run again with --apply to move these notes into the vault's .trash/.");
  return lines.join("\n");
}

function renderCascade(payload) {
  const lines = [`Cascade ${payload.apply ? "(applied)" : "(plan)"} for '${payload.note}'`];
  if (payload.ref_suggestions?.length) {
    lines.push("", "Ref suggestions (graph membership):");
    for (const item of payload.ref_suggestions) lines.push(`  - ${item.ref}  (${item.count} related notes)`);
  }
  if (payload.forward_links?.length) {
    lines.push("", "Forward links (wrap mentions inside this note):");
    for (const item of payload.forward_links) lines.push(`  - [[${item.target}]]  (${item.reason})`);
  }
  if (payload.reverse_links?.length) {
    lines.push("", "Reverse links (other notes mentioning this title):");
    for (const item of payload.reverse_links) lines.push(`  - ${item.note}`);
  }
  if (payload.overlaps?.length) {
    lines.push("", "Overlap candidates (report only — merge by hand if warranted):");
    for (const item of payload.overlaps) {
      lines.push(`  - [${Number(item.score).toFixed(1)}] ${item.note}  (matched: ${item.matched_query})`);
      if (item.snippet) lines.push(`      ${item.snippet}`);
    }
  }
  if (payload.applied?.length) {
    lines.push("", "Applied:");
    for (const item of payload.applied) lines.push(`  - ${item.kind}: ${item.note} ← ${item.value}`);
  }
  if (!payload.ref_suggestions?.length && !payload.forward_links?.length && !payload.reverse_links?.length && !payload.overlaps?.length) {
    lines.push("", "Nothing to cascade.");
  }
  if (!payload.apply) lines.push("", "Apply tier-1 wiring with: ipa cascade apply --note <note> [--only refs,links]");
  return lines.join("\n");
}

function renderDigest(payload) {
  const showing = payload.children_shown < payload.children_total
    ? ` (showing ${payload.children_shown})`
    : "";
  const lines = [`Digest for '${payload.note}' [${payload.type || "?"}]: children ${payload.children_total}${showing}`];
  if (payload.snippet) lines.push(`  ${payload.snippet}`);
  for (const item of payload.items ?? []) {
    const date = item.modified ? String(item.modified).split(" ")[0] : "";
    lines.push("", `- ${item.id}  [${item.type || "?"}]${date ? `  (${date})` : ""}`);
    if (item.snippet) lines.push(`  ${item.snippet}`);
    if (item.headings?.length) lines.push(`  sections: ${item.headings.join(" · ")}`);
  }
  if (!payload.items?.length) lines.push("", "(no children)");
  if (payload.children_shown < payload.children_total) {
    lines.push("", `→ ${payload.children_total - payload.children_shown} more children hidden; raise --max or view specific notes.`);
  }
  return lines.join("\n");
}

function renderTuneEval(payload) {
  const lines = [
    styleTitle("Tune evaluation"),
    `Pack: ${payload.pack}   Total: ${payload.total}   Hits: ${payload.hits}   Misses: ${payload.misses}   Avg rank: ${payload.avg_rank ?? "-"}`
  ];
  const rows = (payload.rows ?? []).map((row) => [
    row.query,
    row.target,
    row.rank ?? "-",
    row.hit ? "yes" : "no"
  ]);
  if (rows.length) lines.push("", table(["Query", "Target", "Rank", "Hit"], rows));
  return lines.join("\n");
}

function renderTuneRun(payload) {
  const best = payload.best ?? {};
  const lines = [
    styleTitle("Tune run"),
    `Optimizer: ${payload.optimizer}   Trials: ${payload.trials}   Pack: ${payload.pack ?? "-"}`,
    `Best trial: ${best.trial ?? "-"}   Loss: ${best.loss ?? "-"}`,
    `Elapsed: ${formatDuration(payload.elapsed_ms)}   Result file: ${payload.result_file ?? "-"}`
  ];
  if (payload.active) lines.push(`Active weights: ${payload.active}`);
  return lines.join("\n");
}

function renderTuneAnalyze(payload) {
  const lines = [
    styleTitle("Tune analysis"),
    `Pack: ${payload.pack}   Suggested threshold: ${payload.suggested_threshold ?? "-"}   Best threshold: ${payload.best_threshold ?? "-"}`
  ];
  if (payload.thresholds?.length) {
    lines.push("", table(["Threshold", "Hits", "Misses", "Avg rank", "Loss"], payload.thresholds.map((row) => [
      row.threshold,
      row.hits,
      row.misses,
      row.avg_rank ?? "-",
      row.loss
    ])));
  }
  if (payload.target_scores?.length) {
    lines.push("", table(["Query", "Target", "Rank", "Score"], payload.target_scores.map((row) => [
      row.query,
      row.target,
      row.rank ?? "-",
      row.score ?? "-"
    ])));
  }
  return lines.join("\n");
}

function renderTuneReplay(payload) {
  const lines = [
    styleTitle("Tune replay"),
    `Source: ${payload.source}   Replayed: ${payload.replayed}   Changed: ${payload.changed}`
  ];
  if (payload.rows?.length) {
    lines.push("", table(["Trial", "Previous", "Current", "Hits", "Misses"], payload.rows.map((row) => [
      row.trial,
      row.previous_loss ?? "-",
      row.loss,
      row.hits,
      row.misses
    ])));
  }
  return lines.join("\n");
}

function renderTuneLog(payload) {
  if (!payload.events?.length) return `${styleTitle("Tune search log")}\n\n${styleWarn("No search events.")}`;
  return renderTableReport("Tune search log", ["Time", "Agent", "Turn", "Type", "Prompt", "Query", "Top result", "Count"], payload.events.map((event) => [
    event.ts ?? event.time ?? "-",
    event.agent ?? "-",
    event.turn_id ?? event.prompt_event_id ?? "-",
    event.event_type ?? event.type ?? "search",
    event.source_prompt ?? event.prompt ?? (event.event_type === "prompt" ? event.query : "-") ?? "-",
    event.generated_query ?? (event.event_type === "prompt" ? "-" : event.query ?? event.q ?? "-"),
    event.results?.[0]?.note ?? event.target ?? "-",
    event.count ?? event.results?.length ?? "-"
  ]));
}

// Vault-wide sweeps can report hundreds of rows; past this total the text
// renderer switches to per-code counts plus a few examples per code so the
// output stays proportional to the problem shape, not the vault size.
// --json always carries the full list.
const ISSUE_RENDER_CAP_TOTAL = 30;
const ISSUE_RENDER_PER_CODE = 5;
const PATCH_RENDER_CAP = 20;

function renderIssues(payload) {
  const title = payload.summary?.patches !== undefined ? "Formatter report" : "Issues";
  const lines = [styleTitle(title)];
  if (payload.status) lines.push(`Status: ${styleStatus(payload.status)}`);
  if (payload.summary) {
    lines.push(`Summary: ${Object.entries(payload.summary).map(([key, value]) => `${key}=${value}`).join(" ")}`);
  }
  if (payload.patches?.length) {
    const patchRows = payload.patches.slice(0, PATCH_RENDER_CAP).map((item) => [item.note ?? "-", item.path ?? "-", item.plugin ?? "-"]);
    lines.push("", table(["Note", "Path", "Plugin"], patchRows));
    if (payload.patches.length > PATCH_RENDER_CAP) {
      lines.push(styleMuted(`… +${payload.patches.length - PATCH_RENDER_CAP} more patch(es) — narrow with --note or use --json.`));
    }
  }
  if (!payload.issues.length) {
    lines.push("", styleGood("No issues."));
    return lines.join("\n");
  }
  let issues = payload.issues;
  let hidden = 0;
  if (issues.length > ISSUE_RENDER_CAP_TOTAL) {
    const counts = new Map();
    for (const item of issues) counts.set(item.code ?? "-", (counts.get(item.code ?? "-") ?? 0) + 1);
    lines.push("", table(["Count", "Code"], [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([code, count]) => [count, code])));
    const perCode = new Map();
    const shown = [];
    for (const item of issues) {
      const code = item.code ?? "-";
      const seen = perCode.get(code) ?? 0;
      if (seen < ISSUE_RENDER_PER_CODE) {
        shown.push(item);
        perCode.set(code, seen + 1);
      } else {
        hidden += 1;
      }
    }
    issues = shown;
  }
  lines.push("", table(["Severity", "Code", "Note", "Path", "Message"], issues.map((item) => [
    item.severity ?? "info",
    item.code ?? "-",
    item.note ?? "-",
    item.path ?? "-",
    item.message ?? "-"
  ])));
  if (hidden > 0) {
    lines.push(styleMuted(`… +${hidden} more issue(s) hidden (${ISSUE_RENDER_PER_CODE} shown per code) — narrow with --note "Note Title" or use --json for the full list.`));
  }
  return lines.join("\n");
}

function renderPlugins(payload) {
  if (!payload.plugins.length) return `${styleTitle("Plugins")}\n\n${styleWarn("No enabled plugins.")}`;
  return renderTableReport("Plugins", ["Kind", "Path"], payload.plugins.map((item) => [item.kind, item.path]));
}

function renderPluginInit(payload) {
  const lines = [
    styleTitle("Plugin scaffold"),
    "",
    formatRows([
      ["root", payload.plugin_root],
      ["examples", payload.examples ? "yes" : "no"]
    ])
  ];
  for (const [label, items] of [
    ["Created", payload.created],
    ["Updated", payload.updated],
    ["Existing", payload.existing],
    ["Skipped", payload.skipped]
  ]) {
    if (items?.length) lines.push("", `${label}:`, ...items.map((item) => `  ${item}`));
  }
  return lines.join("\n");
}

function renderTraversal(payload) {
  if (payload.paths) {
    if (!payload.paths.length) return `No upward paths found for '${payload.note ?? ""}'`;
    return [
      `Upward paths from '${payload.note ?? payload.paths[0]?.[0] ?? ""}':`,
      ...payload.paths.map((path, index) => `  ${index + 1}. ${path.join(" → ")}`)
    ].join("\n");
  }
  if (payload.tree) {
    return [`Tree from '${payload.note ?? payload.tree.note}':`, ...renderLegacyTree(payload.tree)].join("\n");
  }
  if (payload.siblings) {
    if (!payload.siblings.length) return `No siblings found for '${payload.note ?? ""}'`;
    return [`Siblings of '${payload.note ?? ""}':`, ...payload.siblings.map((note) => `  - ${note}`)].join("\n");
  }
  if (payload.roots) {
    if (!payload.roots.length) return `No root found for '${payload.note ?? ""}'`;
    return [`Root(s) for '${payload.note ?? ""}':`, ...payload.roots.map((note) => `  - ${note}`)].join("\n");
  }
  return JSON.stringify(payload, null, 2);
}

function graphRelationLabel(relations = []) {
  const kinds = [];
  for (const relation of relations) {
    if (!kinds.includes(relation.kind)) kinds.push(relation.kind);
  }
  return kinds.map((kind) => {
    const directions = new Set(relations.filter((item) => item.kind === kind).map((item) => item.direction));
    const arrow = directions.has("out") && directions.has("in") ? "↔" : directions.has("out") ? "→" : "←";
    return `${kind} ${arrow}`;
  }).join(" · ");
}

function renderGraphTopology(payload) {
  const nodes = new Map((payload.nodes ?? []).map((node) => [node.id, node]));
  const children = new Map();
  for (const node of payload.nodes ?? []) {
    if (!node.parent) continue;
    const list = children.get(node.parent) ?? [];
    list.push({ kind: "tree", node });
    children.set(node.parent, list);
  }
  for (const edge of payload.cross_edges ?? []) {
    const list = children.get(edge.from) ?? [];
    list.push({ kind: "cross", edge, node: nodes.get(edge.to) });
    children.set(edge.from, list);
  }

  const lines = [`Graph from '${payload.center}' (depth ${payload.depth})`, "", `◎ [${payload.center}] (${nodes.get(payload.center)?.type ?? "note"})`];
  const renderChildren = (parent, prefix) => {
    const entries = children.get(parent) ?? [];
    entries.forEach((entry, index) => {
      const last = index === entries.length - 1;
      const connector = last ? "└──" : "├──";
      const relation = graphRelationLabel(entry.kind === "tree" ? entry.node.relations : entry.edge.relations);
      const suffix = entry.kind === "cross" ? "  ↩ already shown" : "";
      lines.push(`${prefix}${connector} ${relation} ${entry.node.id} (${entry.node.type || "note"})${suffix}`);
      if (entry.kind === "tree") renderChildren(entry.node.id, `${prefix}${last ? "    " : "│   "}`);
    });
  };
  renderChildren(payload.center, "");
  if (payload.truncated_nodes > 0) lines.push(`… ${payload.truncated_nodes} more nodes (increase --max-nodes)`);
  return lines.join("\n");
}

function renderContext(payload) {
  const lines = [
    styleTitle("Context"),
    `Query: ${payload.query}   Mode: ${payload.mode ?? "search"}   Size: ${payload.size ?? "medium"}   Notes: ${payload.notes.length}`,
    ""
  ];
  const searchRows = (payload.search_results?.length ? payload.search_results : payload.notes).map((note) => [
    note.score === null || note.score === undefined ? "-" : Number(note.score).toFixed(2),
    note.type || "?",
    note.note ?? note.id,
    locationLabel(note.location),
    note.path,
    refLabels(note.ref_details, note.refs).join(", ")
  ]);
  if (searchRows.length) lines.push(styleSection("Search results"), table(["Score", "Type", "Note", "Loc", "Path", "Refs"], searchRows));
  if (payload.ref_distribution?.length) {
    lines.push("", styleSection("Ref distribution"), table(["Count", "Ref", "Loc", "Path"], payload.ref_distribution.map((item) => [
      item.count,
      item.ref,
      locationLabel(item.location),
      item.path || "-"
    ])));
  }
  if (payload.tag_distribution?.length) {
    lines.push("", styleSection("Tag distribution"), table(["Count", "Tag"], payload.tag_distribution.map((item) => [
      item.count,
      item.tag
    ])));
  }
  for (const note of payload.notes) {
    lines.push("", `## ${note.id}`, `type: ${note.type || "?"}`, `location: ${locationLabel(note.location)}`, `path: ${note.path}`);
    if (note.refs?.length) lines.push(`refs: ${refLabels(note.ref_details, note.refs).join(", ")}`);
    if (note.tags?.length) lines.push(`tags: ${note.tags.join(", ")}`);
    if (note.upward_paths?.length) {
      lines.push("traversal:");
      const detailed = note.traversal?.upward;
      const paths = detailed?.length ? detailed : note.upward_paths;
      for (const path of paths) lines.push(`  - ${formatTraversalPath(path)}`);
    }
    if (note.content_mode === "full" && note.body) lines.push("body:", indentBlock(note.body, "  "));
    else lines.push(...formatOverview(note.overview));
  }
  if (payload.next_commands?.length) lines.push("", "Next commands:", ...payload.next_commands.map((command) => `  ${command}`));
  if (payload.warnings?.length) lines.push("", renderIssues({ issues: payload.warnings }));
  return truncateRenderedContext(lines.join("\n"), payload.budget?.max_chars);
}

function locationLabel(location) {
  if (!location) return "-";
  return location.kind || "-";
}

function refLabels(details = [], refs = []) {
  if (details?.length) {
    return details.map((item) => `${item.id}${item.location?.kind ? ` [${item.location.kind}]` : ""}`);
  }
  return (refs ?? []).map((ref) => String(ref));
}

function formatTraversalPath(path) {
  return path.map((item) => {
    if (typeof item === "string") return item;
    return `${item.id}${item.location?.kind ? ` [${item.location.kind}]` : ""}`;
  }).join(" -> ");
}

function formatOverview(overview) {
  const headings = overview?.headings ?? [];
  if (!headings.length) return ["overview:", "  (no headings)"];
  return [
    "overview:",
    ...headings.map((heading) => `  - H${heading.level} ${heading.title}${heading.line ? ` (line ${heading.line})` : ""}`)
  ];
}

function indentBlock(text, prefix) {
  return String(text ?? "").split("\n").map((line) => `${prefix}${line}`).join("\n");
}

function truncateRenderedContext(text, maxChars) {
  if (!Number.isFinite(Number(maxChars)) || text.length <= Number(maxChars)) return text;
  const suffix = "\n\n...context truncated. Use `ipa view \"Note Title\" --full` for full source text.";
  return text.slice(0, Math.max(0, Number(maxChars) - suffix.length)).trimEnd() + suffix;
}

function renderChannels(items) {
  const rows = items.map((item) => [
    item.name,
    Number(item.defaultWeight ?? 0).toFixed(4),
    item.enabled === false ? "off" : Number(item.defaultWeight ?? 0).toFixed(4),
    item.description ?? "-"
  ]);
  return renderTableReport(`search channels`, ["name", "weight", "active", "description"], rows);
}

function renderRules(items) {
  const rows = items.map((item) => [
    item.code,
    item.category ?? "-",
    item.severity ?? "-",
    item.scope ?? "-",
    item.fixable ? "yes" : "no",
    item.enabled === false ? "off" : "on",
    item.source ?? "-"
  ]);
  return renderTableReport("validator rules", ["code", "category", "severity", "scope", "fix", "active", "source"], rows);
}

function renderRefactors(items) {
  const descriptions = {
    "ref-replace": "frontmatter ref 교체 (전체 vault)",
    "tag-rename": "태그 이름 변경 (전체 vault)",
    "tag-remove": "태그 제거 (전체 vault)",
    "tag-add": "태그 추가 (전체 vault)",
    "wikilink-replace": "본문 wikilink 치환 (전체 vault)",
    "ref-add": "frontmatter ref 추가 (전체 vault)",
    "ref-remove": "frontmatter ref 제거 (전체 vault)"
  };
  return renderTableReport("refactor commands", ["name", "description"], items.map((item) => [item, descriptions[item] ?? "-"]));
}

function renderDoctor(payload) {
  const lines = [
    styleTitle("Doctor"),
    `Status: ${styleStatus(payload.status)}`,
    "",
    formatRows(Object.entries(payload.checks).map(([key, value]) => [key, String(value)]))
  ];
  if (payload.issues?.length) lines.push("", renderIssues({ issues: payload.issues }));
  else lines.push("", styleGood("No issues."));
  return lines.join("\n");
}

function renderHarnessStatus(payload) {
  const lines = [
    styleTitle("Harness status"),
    "",
    formatRows([
      ["installed", payload.installed.length ? payload.installed.join(", ") : "-"],
      ["manifest", payload.manifest ?? "-"],
      ["plugin scaffold", payload.plugin_scaffold?.types ? "yes" : "no"],
      ["fragments", (payload.fragments ?? []).length ? payload.fragments.join(", ") : "-"]
    ])
  ];
  const globalRows = Object.entries(payload.global ?? {}).map(([target, state]) => [
    target,
    state.skill ? "yes" : "no",
    state.prompt ? "yes" : "no",
    state.markdown_nudge_hook ? "yes" : "no"
  ]);
  if (globalRows.length) lines.push("", table(["target", "skill", "prompt", "md ledger"], globalRows));
  const componentRows = Object.entries(payload.global ?? {}).flatMap(([target, state]) => {
    if (!state.selected_components) return [];
    const rows = [
      [`selected (${target})`, state.selected_components.length ? state.selected_components.join(", ") : "-"],
      [`omitted (${target})`, (state.omitted_components ?? []).length ? state.omitted_components.join(", ") : "-"]
    ];
    if ((state.user_owned_components ?? []).length) {
      rows.push([`user-owned (${target})`, state.user_owned_components.join(", ")]);
    }
    return rows;
  });
  if (componentRows.length) {
    lines.push("", formatRows(componentRows));
  } else {
    const selectedComponents = payload.components?.selected ?? [];
    const omittedComponents = payload.components?.omitted ?? [];
    if (selectedComponents.length || omittedComponents.length) {
      lines.push("", formatRows([
        ["selected", selectedComponents.length ? selectedComponents.join(", ") : "-"],
        ["omitted", omittedComponents.length ? omittedComponents.join(", ") : "-"]
      ]));
    }
  }
  return lines.join("\n");
}

function renderHarnessDoctor(payload) {
  const lines = [styleTitle("Harness doctor"), `Status: ${styleStatus(payload.status)}`];
  const targets = [...(payload.installed ?? [])];
  for (const issue of payload.issues ?? []) {
    const target = issue.target ?? "-";
    if (!targets.includes(target)) targets.push(target);
  }
  if (!targets.length) {
    lines.push("", styleGood("No issues."));
    return lines.join("\n");
  }
  for (const target of targets) {
    const issues = (payload.issues ?? []).filter((item) => (item.target ?? "-") === target);
    if (!issues.length) {
      lines.push("", `${target}: ${styleGood("no issues")}`);
      continue;
    }
    lines.push("", styleTitle(target), table(["Severity", "Code", "Message"], issues.map((item) => [
      item.severity ?? "info",
      item.code ?? "-",
      item.message ?? "-"
    ])));
  }
  return lines.join("\n");
}

function renderObsidianSync(payload) {
  if (payload.status === "error") {
    return `${styleTitle("Obsidian plugin sync")}\n\n${styleWarn(payload.message)}`;
  }
  if (!payload.synced) {
    const lines = [styleTitle("Obsidian plugin sync"), "", `Status: ${styleWarn("not installed")}`];
    if (payload.hint) lines.push(styleMuted(payload.hint));
    return lines.join("\n");
  }
  const lines = [
    styleTitle(`Obsidian plugin ${payload.installed ? "install" : "sync"}: ${payload.target}`),
    "",
    `Status: ${styleGood(payload.installed ? "installed" : "synced")}`
  ];
  if (payload.files?.length) lines.push("", "Vault-local files:", ...payload.files.map((file) => `  ${file}`));
  if (payload.installed) lines.push("", styleMuted("enable the plugin in Obsidian: Settings > Community plugins"));
  return lines.join("\n");
}

function renderHarnessChange(payload) {
  const lines = [
    styleTitle(payload.installed ? `Harness install: ${payload.target}` : `Harness uninstall: ${payload.target}`),
    "",
    `Status: ${payload.installed ? styleGood("installed") : styleWarn("removed")}`
  ];
  if (payload.files?.length) lines.push("", "Vault-local files:", ...payload.files.map((file) => `  ${file}`));
  if (payload.plugin_init) {
    const created = payload.plugin_init.created?.length ?? 0;
    const existing = payload.plugin_init.existing?.length ?? 0;
    const skipped = payload.plugin_init.skipped?.length ?? 0;
    lines.push("", `Plugin scaffold: ${created} created, ${existing} existing, ${skipped} skipped`);
  }
  if (payload.global_files?.length) lines.push("", "Global files:", ...payload.global_files.map((file) => `  ${file}`));
  if (payload.skipped_user_owned?.length) {
    lines.push("", "Skipped user-owned files (marker removed; left untouched):", ...payload.skipped_user_owned.map((file) => `  ${file}`));
  }
  if (payload.removed_stale?.length) {
    lines.push("", "Removed stale managed files:", ...payload.removed_stale.map((file) => `  ${file}`));
  }
  if (payload.removed?.length) lines.push("", "Removed vault-local files:", ...payload.removed.map((file) => `  ${file}`));
  if (payload.global_removed?.length) lines.push("", "Removed global files:", ...payload.global_removed.map((file) => `  ${file}`));
  return lines.join("\n");
}

function renderNoteFinalize(payload) {
  return renderKeyValues("Note finalize", {
    status: payload.status,
    notes: (payload.notes ?? []).join(", "),
    "formatter patches": payload.formatting?.patches ?? 0,
    "formatter applied": payload.formatting?.applied ?? 0,
    "validation issues": payload.validation?.issues?.length ?? 0
  });
}

function renderSelfUpdate(payload) {
  if (payload.reason === "not_a_git_checkout") {
    return `${styleTitle("ipa update")}\n\n${styleWarn(payload.message)}`;
  }
  const lines = [styleTitle(`ipa update (${payload.mode})`), ""];
  lines.push(`repo     ${payload.repo_root}`);
  lines.push(`version  ${payload.version ?? "unknown"}${payload.commit ? ` (${payload.commit})` : ""}  branch ${payload.branch ?? "-"} -> ${payload.upstream}`);
  if (!payload.fetch_ok) lines.push(styleWarn("git fetch failed; behind/ahead counts may be stale"));
  if (payload.dirty) lines.push(styleWarn("worktree has uncommitted changes"));
  if (payload.status === "error") {
    lines.push("", styleWarn(`error: ${payload.message}`));
    return lines.join("\n");
  }
  if (payload.up_to_date) {
    if (payload.dist_stale) {
      lines.push("", styleWarn("already up to date, but the built bundle is older than HEAD"));
      if (payload.mode === "plan" && payload.hint) lines.push(styleMuted(payload.hint));
    } else {
      lines.push("", "already up to date");
    }
  } else {
    lines.push("", `behind ${payload.behind} commit(s)${payload.ahead ? `, ahead ${payload.ahead}` : ""}:`);
    lines.push(...payload.changes.map((change) => `  ${change}`));
    if (payload.mode === "plan") {
      lines.push("", "to update, run `ipa update --apply` or:", ...payload.commands.map((cmd) => `  ${cmd}`));
    }
  }
  if (payload.applied) {
    lines.push("", payload.rebuilt ? `rebuilt dist at ${payload.commit_after}` : `updated to ${payload.commit_after}`, styleMuted(payload.next));
  }
  return lines.join("\n");
}

function renderConfigInit(payload) {
  const status = payload.overwritten ? "overwritten" : "created";
  const rows = renderKeyValues("Config init", {
    path: payload.path,
    status,
    inbox: payload.inbox,
    project: payload.project,
    archive: payload.archive,
    fragment: `${payload.fragment_path} (${payload.fragment_created ? "created" : "kept"})`
  });
  const hint = styleMuted(`Next: match folders/fields to your vault, then ${(payload.next_steps ?? []).join(" / ")}`);
  return `${rows}\n\n${hint}`;
}

function renderKeyValues(title, payload) {
  return [styleTitle(title), "", formatRows(Object.entries(payload).map(([key, value]) => [key, String(value ?? "-")]))].join("\n");
}

function renderTableReport(title, headers, rows) {
  if (!rows.length) return `${styleTitle(title)}\n\n${styleWarn("No rows.")}`;
  return `${styleTitle(`${title} (${rows.length})`)}\n\n${table(headers, rows)}`;
}

function table(headers, rows) {
  const stringHeaders = headers.map((header) => String(header ?? ""));
  const stringRows = rows.map((row) => row.map((cell) => String(cell ?? "")));
  if (PRETTY) return boxTable(stringHeaders, stringRows);
  const data = [stringHeaders, ...stringRows];
  const widths = headers.map((_, column) => Math.max(...data.map((row) => row[column]?.length ?? 0)));
  const format = (row) => row.map((cell, column) => String(cell ?? "").padEnd(widths[column])).join("  ").trimEnd();
  return [
    format(stringHeaders),
    format(stringHeaders.map((_, column) => "-".repeat(widths[column]))),
    ...stringRows.map(format)
  ].join("\n");
}

function boxTable(headers, rows) {
  const rendered = new Table({
    head: headers.map((header) => styleMuted(header)),
    style: { head: [], border: [], compact: true },
    wordWrap: true,
    wrapOnWordBoundary: false,
    chars: {
      top: "─",
      "top-mid": "┬",
      "top-left": "╭",
      "top-right": "╮",
      bottom: "─",
      "bottom-mid": "┴",
      "bottom-left": "╰",
      "bottom-right": "╯",
      left: "│",
      "left-mid": "├",
      mid: "─",
      "mid-mid": "┼",
      right: "│",
      "right-mid": "┤",
      middle: "│"
    }
  });
  for (const row of rows) rendered.push(row);
  return rendered.toString();
}

function formatRows(rows) {
  const width = Math.max(...rows.map(([left]) => left.length));
  return rows.map(([left, right]) => `  ${colorize(left.padEnd(width), colors.cyan)}  ${right}`).join("\n");
}

function renderLegacyTree(node, depth = 0) {
  const prefix = depth === 0 ? "" : `${"  ".repeat(depth)}${node.type === "note" ? "📄 " : ""}`;
  const lines = [`${prefix}${node.note}`];
  for (const child of node.children ?? []) lines.push(...renderLegacyTree(child, depth + 1));
  return lines;
}

async function withVault(global, fn) {
  const s = await settings(global);
  return fn(s.vaultPath, s);
}

function globalOptions(program) {
  const options = program.opts();
  return {
    profile: options.profile ?? null,
    vault: options.vault ?? null,
    json: Boolean(options.json)
  };
}

function jsonOutput(program) {
  return Boolean(program.opts().json);
}

function optionNumber(value, fallback = undefined) {
  return value === undefined || value === null ? fallback : Number(value);
}

function collectRepeated(value, previous) {
  return [...previous, value];
}

function collectComponents(value, previous) {
  const segments = String(value)
    .split(",")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
  return [...previous, ...segments];
}

async function trackedMutation(vault, command, applied, run) {
  const result = await run();
  await recordHarnessMutation(vault, command, applied);
  return result;
}

function optionalList(values) {
  return values?.length ? values : undefined;
}

function setHelp(command, key) {
  command.description(COMMAND_DESCRIPTIONS[key] ?? command.description());
  command.helpInformation = () => formatCommandHelp(command);
  return command;
}

function finalizeCommandRegistry(program) {
  for (const entry of commandRegistry(program)) {
    const description = COMMAND_DESCRIPTIONS[entry.path];
    if (!description) throw new Error(`missing command registry description: ${entry.path}`);
    entry.command.description(description);
    entry.command.helpInformation = () => formatCommandHelp(entry.command);
  }
  return program;
}

function findRegisteredCommand(program, parts) {
  let current = program;
  for (const part of parts) {
    const next = current.commands.find((command) => command.name() === part);
    if (!next) throw new Error(`unknown command: ${parts.join(" ")}`);
    current = next;
  }
  return current;
}

function buildProgram() {
  const program = new Command();
  program
    .name("ipa")
    .usage("[OPTIONS] COMMAND [ARGS...]")
    .description("IPA vault CLI - JS/TS runtime.")
    .option("--profile <name>", "Use a profile from ~/.config/ipa/profile.yaml")
    .option("--vault <path>", "Use a vault path directly")
    .option("--json", "Print machine-readable JSON")
    .option("--version", "Show version information")
    .helpOption("--help", "Show this help message")
    .addHelpCommand(false)
    .action(() => {
      if (program.opts().version) {
        const info = cliVersionInfo();
        if (jsonOutput(program)) print(info, true);
        else console.log(`ipa ${info.version ?? "unknown"}${info.commit ? ` (${info.commit})` : ""}`);
        return;
      }
      console.log(formatHelp(program));
    });
  program.helpInformation = () => formatHelp(program);

  program
    .command("help")
    .argument("[command...]", "Registered command path to describe")
    .option("--all", "Show advanced, administrative, and legacy commands")
    .description("Show command help")
    .action((parts, options) => {
      console.log(parts.length ? formatCommandHelp(findRegisteredCommand(program, parts)) : formatHelp(program, { all: Boolean(options.all) }));
    });

  setHelp(program.command("search"), "search")
    .argument("[query...]", "Search query; several quoted queries run in one call")
    .option("--max <number>", "Maximum results per query (default: the vault's tuned cap, else 10)")
    .option("--threshold <number>", "Minimum score threshold")
    .option("--all", "Show all scored notes by forcing threshold 0")
    .option("--join", "Treat all arguments as one space-joined query")
    .action(async (queryParts, options) => {
      const searchOptions = {
        threshold: optionNumber(options.threshold),
        maxResults: optionNumber(options.max),
        showAll: Boolean(options.all),
        logCwd: process.cwd()
      };
      await withVault(globalOptions(program), async (vault) => {
        if (queryParts.length > 1 && !options.join) {
          print(await searchVaultMany(vault, queryParts, searchOptions), jsonOutput(program));
          return;
        }
        print(await searchVault(vault, queryParts.join(" "), searchOptions), jsonOutput(program));
      });
    });

  setHelp(program.command("view"), "view")
    .argument("<notes...>", "Note titles")
    .option("--full", "Show the full note body and footer")
    .option("--section <heading>", "Show one markdown section")
    .action(async (notes, options) => {
      await withVault(globalOptions(program), async (vault) => {
        const rendered = [];
        // 노트 목록은 한 번만 로드해 인자마다 볼트를 다시 읽지 않게 한다.
        const { mapping } = await readVaultConfig(vault);
        const loaded = await loadNotesForView(vault, mapping);
        for (const note of notes) {
          rendered.push(await viewNote(vault, note, {
            full: Boolean(options.full),
            section: options.section ?? null,
            notes: loaded
          }));
        }
        print(rendered.join("\n\n"));
      });
    });

  setHelp(program.command("digest"), "digest")
    .argument("<notes...>", "Index or root note titles")
    .option("--max <number>", "Maximum children to include")
    .option("--snippet-chars <number>", "Snippet length per child")
    .action(async (notes, options) => {
      await withVault(globalOptions(program), async (vault) => {
        const results = [];
        const { mapping } = await readVaultConfig(vault);
        const loaded = await loadNotes(vault, mapping);
        for (const note of notes) {
          results.push(await digestNote(vault, note, {
            max: optionNumber(options.max),
            snippetChars: optionNumber(options.snippetChars),
            notes: loaded
          }));
        }
        if (results.length === 1) print(results[0], jsonOutput(program));
        else if (jsonOutput(program)) print(results, true);
        else print(results.map((result) => render(result)).join("\n\n"));
      });
    });

  setHelp(program.command("cascade"), "cascade")
    .argument("<mode>", "plan or apply")
    .requiredOption("--note <note>", "Target note title")
    .option("--only <kinds>", "Comma-separated: refs,links,overlaps")
    .action(async (mode, options) => {
      if (!["plan", "apply"].includes(mode)) throw new Error(`unknown cascade mode: ${mode}`);
      const only = String(options.only ?? "").split(",").map((item) => item.trim()).filter(Boolean);
      await withVault(globalOptions(program), async (vault) => print(await trackedMutation(vault, "cascade", mode === "apply", () => cascadeNote(vault, options.note, {
        apply: mode === "apply",
        only: only.length ? only : undefined
      })), jsonOutput(program)));
    });

  setHelp(program.command("traversal"), "traversal")
    .argument("[note]", "Note title")
    .option("--up <note>", "Show note -> index -> root paths")
    .option("--down <note>", "Show a child tree")
    .option("--siblings <note>", "Show notes with the same parent")
    .option("--root <note>", "Show root note(s)")
    .action(async (noteArg, options) => {
      const mode = options.down ? "down" : options.siblings ? "siblings" : options.root ? "root" : "up";
      const note = options[mode] ?? noteArg;
      await withVault(globalOptions(program), async (vault) => print(await traversal(vault, mode, note), jsonOutput(program)));
    });

  setHelp(program.command("graph"), "graph")
    .argument("<note>", "Center note title")
    .option("--depth <number>", "Maximum edge distance", "2")
    .option("--max-nodes <number>", "Maximum unique node count", "100")
    .action(async (note, options) => {
      await withVault(globalOptions(program), async (vault) => print(await graphTopology(vault, note, {
        depth: optionNumber(options.depth, 2),
        maxNodes: optionNumber(options.maxNodes, 100)
      }), jsonOutput(program)));
    });

  setHelp(program.command("validator"), "validator")
    .option("--note <notes...>", "Restrict reported issues to note titles")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await validateVault(vault, null, {
        notes: optionalList(options.note)
      }), jsonOutput(program)));
    });

  setHelp(program.command("doctor"), "doctor")
    .option("--fix-dirs", "Create missing expected directories")
    .option("--check <name>", "Run one check (config or cache)")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await doctor(vault, {
        fixDirs: Boolean(options.fixDirs),
        check: options.check
      }), jsonOutput(program)));
    });

  setHelp(program.command("context"), "context")
    .argument("[query...]", "Search query or note title")
    .option("--by-note", "Treat QUERY as a note title instead of a search query")
    .option("--include <mode>", "Include extra context")
    .option("--format <format>", "Output format")
    .option("--size <size>", "Context budget preset")
    .option("--max-notes <number>", "Maximum primary note count")
    .option("--max-chars <number>", "Target character budget")
    .action(async (queryParts, options) => {
      await withVault(globalOptions(program), async (vault) => {
        const payload = await buildContext(vault, queryParts.join(" "), {
          byNote: Boolean(options.byNote),
          full: String(options.include ?? "").includes("full"),
          size: options.size,
          maxNotes: optionNumber(options.maxNotes),
          maxChars: optionNumber(options.maxChars)
        });
        if (options.format === "markdown") {
          print(renderContext(payload));
        } else {
          print(payload, jsonOutput(program) || options.format === "json");
        }
      });
    });

  setHelp(program.command("rename"), "rename")
    .argument("<oldName>", "Current note title")
    .argument("<newName>", "New note title")
    .option("--apply", "Apply the rename")
    .action(async (oldName, newName, options) => {
      await withVault(globalOptions(program), async (vault) => print(await trackedMutation(vault, "rename", Boolean(options.apply), () => renameNote(vault, oldName, newName, Boolean(options.apply))), jsonOutput(program)));
    });

  setHelp(program.command("move"), "move")
    .argument("<note>", "Note title")
    .argument("<target>", "Target directory")
    .option("--apply", "Apply the move")
    .action(async (note, target, options) => {
      await withVault(globalOptions(program), async (vault) => print(await trackedMutation(vault, "move", Boolean(options.apply), () => moveNote(vault, note, target, Boolean(options.apply))), jsonOutput(program)));
    });

  const noteCommand = setHelp(program.command("note"), "note");
  noteCommand
    .command("replace")
    .argument("<note>", "Note title")
    .requiredOption("--old-file <path>", "File containing the exact text to replace")
    .requiredOption("--new-file <path>", "File containing replacement text")
    .option("--apply", "Apply the replacement")
    .option("--allow-multiple", "Allow replacing multiple matches")
    .option("--keep-files", "Keep --old-file/--new-file after a successful apply")
    .action(async (note, options) => {
      const oldPath = resolve(options.oldFile);
      const newPath = resolve(options.newFile);
      const oldText = await readFile(oldPath, "utf8");
      const newText = await readFile(newPath, "utf8");
      await withVault(globalOptions(program), async (vault) => {
        const result = await replaceInNote(vault, note, oldText, newText, {
          apply: Boolean(options.apply),
          allowMultiple: Boolean(options.allowMultiple)
        });
        if (result.applied && !options.keepFiles) {
          const cleaned = [];
          for (const path of new Set([oldPath, newPath])) {
            if (!path.split(sep).includes(".tmp")) continue;
            try {
              await unlink(path);
              cleaned.push(relative(process.cwd(), path) || path);
            } catch {
              // keep going — cleanup is best-effort
            }
          }
          if (cleaned.length) result.cleaned_files = cleaned.join(", ");
        }
        print(result, jsonOutput(program));
      });
    });

  noteCommand
    .command("set")
    .argument("<notes...>", "Note titles")
    .requiredOption("--field <name>", "Frontmatter field name")
    .option("--value <value>", "Scalar value to set")
    .option("--add <value>", "List item to add", collectRepeated, [])
    .option("--remove <value>", "List item to remove", collectRepeated, [])
    .option("--apply", "Apply the change")
    .action(async (notes, options) => {
      await withVault(globalOptions(program), async (vault) => {
        const results = [];
        // 스냅샷은 노트 해석에만 쓰인다 — 쓰기 경로는 대상 파일을 다시 읽으므로
        // 같은 노트를 두 번 지정해도 앞선 변경이 유실되지 않는다.
        const { mapping } = await readVaultConfig(vault);
        const loaded = await loadNotes(vault, mapping);
        for (const note of notes) {
          results.push(await setNoteField(vault, note, options.field, {
            value: options.value,
            add: optionalList(options.add),
            remove: optionalList(options.remove),
            apply: Boolean(options.apply),
            notes: loaded
          }));
        }
        if (results.length === 1) print(results[0], jsonOutput(program));
        else if (jsonOutput(program)) print(results, true);
        else print(results.map((result) => render(result)).join("\n\n"));
      });
    });

  noteCommand
    .command("redirect")
    .argument("<notes...>", "Source note titles")
    .requiredOption("--to <note>", "Target note title")
    .option("--archive", "Move source notes into the archive folder")
    .option("--apply", "Apply the redirect")
    .action(async (notes, options) => {
      await withVault(globalOptions(program), async (vault) => print(await redirectNotes(vault, notes, options.to, {
        archive: Boolean(options.archive),
        apply: Boolean(options.apply)
      }), jsonOutput(program)));
    });

  noteCommand
    .command("delete")
    .argument("<note>", "Exact title of the note to delete")
    .option("--subgraph", "Also delete ref descendants whose refs all point into the deleted set")
    .option("--apply", "Move the notes into the vault's .trash/ and drop refs")
    .action(async (note, options) => {
      // Not a trackedMutation: an unapplied preview must not nudge an agent's
      // Stop gate into applying a delete.
      await withVault(globalOptions(program), async (vault) => print(await deleteNote(vault, note, {
        subgraph: Boolean(options.subgraph),
        apply: Boolean(options.apply)
      }), jsonOutput(program)));
    });

  noteCommand
    .command("finalize")
    .argument("<notes...>", "Note titles changed through raw editor tools")
    .action(async (notes) => {
      await withVault(globalOptions(program), async (vault) => print(await finalizeNotes(vault, notes), jsonOutput(program)));
    });

  setHelp(program.command("add"), "inbox")
    .argument("<source>", "Source markdown file")
    .option("--title <title>", "Inbox note title")
    .option("--ref <ref>", "Frontmatter ref", collectRepeated, [])
    .option("--tag <tag>", "Frontmatter tag", collectRepeated, [])
    .option("--force", "Overwrite if needed")
    .action(async (source, options) => {
      await withVault(globalOptions(program), async (vault) => print(await inboxAdd(vault, resolve(source), {
        title: options.title,
        refs: optionalList(options.ref),
        tags: optionalList(options.tag),
        force: Boolean(options.force)
      }), jsonOutput(program)));
    });

  setHelp(program.command("refactor"), "refactor")
    .argument("<subcommand>", "Refactor command")
    .argument("[values...]", "Command values")
    .option("--apply", "Apply the refactor")
    .action(async (subcommand, values, options) => {
      await withVault(globalOptions(program), async (vault) => print(await trackedMutation(vault, "refactor", Boolean(options.apply), () => refactorVault(vault, subcommand, values, {
        apply: Boolean(options.apply)
      })), jsonOutput(program)));
    });

  const configCommand = setHelp(program.command("config"), "config");
  configCommand
    .command("init")
    .option("--force", "Overwrite an existing .ipa/config.yaml")
    .option("--inbox <name>", "Inbox folder name to record in the mapping")
    .option("--project <name>", "Project folder name to record in the mapping")
    .option("--archive <name>", "Archive folder name to record in the mapping")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await configInit(vault, {
        force: Boolean(options.force),
        inbox: options.inbox,
        project: options.project,
        archive: options.archive
      }), jsonOutput(program)));
    });
  configCommand
    .command("show")
    .action(async () => {
      await withVault(globalOptions(program), async (vault, resolved) => print({
        profile: resolved.profile,
        vault_path: vault,
        source: resolved.source
      }, jsonOutput(program)));
    });

  const profileCommand = setHelp(program.command("profile"), "profile");
  profileCommand
    .command("init")
    .option("--name <name>", "Profile name", "ipa")
    .option("--vault <path>", "Vault path", "~/ipa")
    .option("--force", "Update an existing initialized profile")
    .action(async (options) => {
      print(await initProfileRegistry({
        name: options.name,
        vault: program.opts().vault ?? options.vault,
        force: Boolean(options.force)
      }), jsonOutput(program));
    });
  profileCommand
    .command("new")
    .argument("<name>", "Profile name")
    .argument("<vault>", "Vault path")
    .option("--default", "Mark this profile as default")
    .option("--force", "Update the profile if it already exists")
    .action(async (name, vault, options) => {
      print(await createProfile(name, vault, {
        default: Boolean(options.default),
        force: Boolean(options.force)
      }), jsonOutput(program));
    });
  profileCommand
    .command("list")
    .action(async () => {
      print(await listProfiles(), jsonOutput(program));
    });
  profileCommand
    .command("current")
    .action(async () => {
      const registry = await listProfiles();
      const current = Object.entries(registry.profiles ?? {}).find(([, item]) => item.default === true)?.[0] ?? null;
      print({ current }, jsonOutput(program));
    });
  profileCommand
    .command("use")
    .argument("<name>", "Profile name")
    .action(async (name) => {
      print(await setDefaultProfile(name), jsonOutput(program));
    });

  const engineCommand = setHelp(program.command("engine"), "engine");
  engineCommand
    .command("channels")
    .action(async () => {
      await withVault(globalOptions(program), async (vault) => print(await listSearchChannels(vault), jsonOutput(program)));
    });
  engineCommand
    .command("search")
    .argument("[query...]", "Search query")
    .option("--explain", "Accepted for compatibility")
    .action(async (queryParts) => {
      await withVault(globalOptions(program), async (vault) => print(await searchVault(vault, queryParts.join(" "), {
        threshold: 0,
        maxResults: 10
      }), jsonOutput(program)));
    });

  const conventionCommand = setHelp(program.command("convention"), "convention");
  conventionCommand
    .command("show", { isDefault: true })
    .action(async () => {
      await withVault(globalOptions(program), async (vault) => print(await conventionShow(vault), jsonOutput(program)));
    });
  conventionCommand
    .command("check")
    .action(async () => {
      await withVault(globalOptions(program), async (vault) => print(await validateVault(vault), jsonOutput(program)));
    });

  const formatterCommand = setHelp(program.command("formatter"), "formatter");
  formatterCommand
    .command("plan")
    .option("--note <notes...>", "Restrict formatting to note titles")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await formatVault(vault, false, {
        notes: optionalList(options.note),
        // Surface apply-gated rule patches (e.g. date_modified sync) at plan
        // time so plan/apply report the same patch set. fs writes stay off.
        ruleApply: true
      }), jsonOutput(program)));
    });
  formatterCommand
    .command("apply")
    .option("--note <notes...>", "Restrict formatting to note titles")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await formatVault(vault, true, {
        notes: optionalList(options.note)
      }), jsonOutput(program)));
    });

  const inboxCommand = setHelp(program.command("inbox"), "inbox");
  inboxCommand
    .command("add")
    .argument("<source>", "Source markdown file")
    .option("--title <title>", "Inbox note title")
    .option("--ref <ref>", "Frontmatter ref", collectRepeated, [])
    .option("--tag <tag>", "Frontmatter tag", collectRepeated, [])
    .option("--force", "Overwrite if needed")
    .action(async (source, options) => {
      await withVault(globalOptions(program), async (vault) => print(await inboxAdd(vault, resolve(source), {
        title: options.title,
        refs: optionalList(options.ref),
        tags: optionalList(options.tag),
        force: Boolean(options.force)
      }), jsonOutput(program)));
    });
  inboxCommand
    .command("triage")
    .option("--apply", "Apply triage suggestions")
    .option("--note <note>", "Restrict to one note")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await inboxTriage(vault, Boolean(options.apply), options.note), jsonOutput(program)));
    });

  setHelp(program.command("update"), "update")
    .option("--apply", "Fast-forward pull, install dependencies, and rebuild")
    .action(async (options) => {
      const result = await selfUpdate({ apply: Boolean(options.apply), stream: !jsonOutput(program) });
      if (options.apply && result.status === "ok") {
        // Keep an installed vault-local Obsidian plugin in step with the CLI:
        // sync the freshly built bundle when the active vault carries one.
        try {
          const resolved = await resolveSettings(globalOptions(program));
          result.obsidian_sync = await obsidianPluginSync(resolved.vaultPath);
        } catch {
          result.obsidian_sync = { status: "ok", synced: false, reason: "no_vault_resolved" };
        }
      }
      print(result, jsonOutput(program));
      if (result.status === "error") process.exitCode = 1;
    });

  const obsidianCommand = setHelp(program.command("obsidian"), "obsidian");
  obsidianCommand
    .command("install")
    .action(async () => {
      await withVault(globalOptions(program), async (vault) => {
        const result = await obsidianPluginSync(vault, { install: true });
        print(result, jsonOutput(program));
        if (result.status === "error") process.exitCode = 1;
      });
    });
  obsidianCommand
    .command("sync")
    .action(async () => {
      await withVault(globalOptions(program), async (vault) => {
        const result = await obsidianPluginSync(vault);
        print(result, jsonOutput(program));
        if (result.status === "error") process.exitCode = 1;
      });
    });

  const harnessCommand = setHelp(program.command("harness"), "harness");
  harnessCommand
    .command("status")
    .action(async () => {
      await withVault(globalOptions(program), async (vault, resolved) => print(await harnessStatus(vault, {
        profile: resolved.profile
      }), jsonOutput(program)));
    });
  harnessCommand
    .command("init")
    .argument("[target]", "Harness target", "codex")
    .option("--only <component...>", "Install only the named components", collectComponents, [])
    .option("--with <component...>", "Add components to the default set", collectComponents, [])
    .option("--without <component...>", "Remove components from the default set", collectComponents, [])
    .action(async (target, options) => {
      await withVault(globalOptions(program), async (vault, resolved) => print(await harnessInstall(vault, target, {
        profile: resolved.profile,
        components: {
          only: optionalList(options.only),
          with: optionalList(options["with"]),
          without: optionalList(options.without)
        }
      }), jsonOutput(program)));
    });
  harnessCommand
    .command("install")
    .argument("[target]", "Harness target", "codex")
    .option("--only <component...>", "Install only the named components", collectComponents, [])
    .option("--with <component...>", "Add components to the default set", collectComponents, [])
    .option("--without <component...>", "Remove components from the default set", collectComponents, [])
    .action(async (target, options) => {
      await withVault(globalOptions(program), async (vault, resolved) => print(await harnessInstall(vault, target, {
        profile: resolved.profile,
        components: {
          only: optionalList(options.only),
          with: optionalList(options["with"]),
          without: optionalList(options.without)
        }
      }), jsonOutput(program)));
    });
  harnessCommand
    .command("uninstall")
    .argument("[target]", "Harness target", "codex")
    .action(async (target) => {
      await withVault(globalOptions(program), async (vault, resolved) => print(await harnessUninstall(vault, target, {
        profile: resolved.profile
      }), jsonOutput(program)));
    });
  harnessCommand
    .command("update")
    .argument("[target]", "Harness target", "codex")
    .option("--only <component...>", "Update to exactly the named components", collectComponents, [])
    .option("--with <component...>", "Add components to the stored selection", collectComponents, [])
    .option("--without <component...>", "Remove components from the stored selection", collectComponents, [])
    .action(async (target, options) => {
      await withVault(globalOptions(program), async (vault, resolved) => {
        const result = await harnessUpdate(vault, target, {
          profile: resolved.profile,
          components: {
            only: optionalList(options.only),
            with: optionalList(options["with"]),
            without: optionalList(options.without)
          }
        });
        print(result, jsonOutput(program));
        if (result.status === "error") process.exitCode = 1;
      });
    });
  harnessCommand
    .command("doctor")
    .action(async () => {
      await withVault(globalOptions(program), async (vault, resolved) => print(await harnessDoctor(vault, {
        profile: resolved.profile
      }), jsonOutput(program)));
    });
  harnessCommand
    .command("gate")
    .option("--session <id>", "Session id scoping pending edits")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault, resolved) => {
        const result = await harnessSessionGate(vault, {
          profile: resolved.profile,
          session: options.session
        });
        print(result, jsonOutput(program));
        if (result.block) process.exitCode = 1;
      });
    });

  const cacheCommand = setHelp(program.command("cache"), "cache");
  cacheCommand.command("status").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await cacheStatus(vault), jsonOutput(program)));
  });
  cacheCommand.command("rebuild").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await rebuildCache(vault), jsonOutput(program)));
  });
  cacheCommand.command("clean").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await cacheClean(vault), jsonOutput(program)));
  });
  cacheCommand
    .command("inspect")
    .argument("[note]", "Note title")
    .option("--note <note>", "Note title")
    .action(async (noteArg, options) => {
      await withVault(globalOptions(program), async (vault) => print(await cacheInspect(vault, options.note ?? noteArg), jsonOutput(program)));
    });
  cacheCommand.command("doctor").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await cacheDoctor(vault), jsonOutput(program)));
  });

  const linkCommand = setHelp(program.command("link"), "link");
  linkCommand
    .command("suggest")
    .argument("<note>", "Note title")
    .action(async (note) => {
      await withVault(globalOptions(program), async (vault) => print(await suggestLinks(vault, note), jsonOutput(program)));
    });
  linkCommand
    .command("plan")
    .option("--note <note>", "Note title")
    .option("--output <path>", "Plan output path")
    .option("--scope <scope>", "Accepted for compatibility")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await trackedMutation(vault, "link", false, () => linkPlan(vault, {
        note: options.note,
        output: options.output
      })), jsonOutput(program)));
    });
  linkCommand
    .command("apply")
    .argument("<planFile>", "Plan file")
    .action(async (planFile) => {
      await withVault(globalOptions(program), async (vault) => print(await trackedMutation(vault, "link", true, () => linkApply(vault, planFile)), jsonOutput(program)));
    });

  setHelp(program.command("review"), "review")
    .argument("[scope]", "Review scope: all, convention, inbox, or duplicates", "all")
    .action(async (scope) => {
      await withVault(globalOptions(program), async (vault) => print(await reviewVault(vault, scope), jsonOutput(program)));
    });

  const contractCommand = setHelp(program.command("contract"), "contract");
  contractCommand.command("list").action(async () => {
    print(await contractList(), jsonOutput(program));
  });
  contractCommand
    .command("validate")
    .argument("<file>", "Contract file")
    .action(async (file) => {
      await withVault(globalOptions(program), async (vault) => print(await contractValidate(resolve(vault, file)), jsonOutput(program)));
    });
  contractCommand
    .command("validate-output")
    .argument("<command>", "Command name")
    .argument("<file>", "Output fixture file")
    .action(async (command, file) => {
      await withVault(globalOptions(program), async (vault) => print(await contractValidateOutput(command, resolve(vault, file)), jsonOutput(program)));
    });
  contractCommand
    .command("export-fixtures")
    .option("--target <path>", "Target directory", ".ipa/fixtures/contracts")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await contractExportFixtures(vault, options.target), jsonOutput(program)));
    });

  const pluginCommand = setHelp(program.command("plugin"), "plugin");
  pluginCommand
    .command("init")
    .option("--force", "Overwrite existing scaffold files")
    .option("--no-examples", "Skip disabled example plugin files")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await pluginInit(vault, {
        force: Boolean(options.force),
        examples: options.examples
      }), jsonOutput(program)));
    });
  pluginCommand.command("list").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await listPlugins(vault), jsonOutput(program)));
  });
  pluginCommand.command("doctor").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await pluginDoctor(vault), jsonOutput(program)));
  });
  pluginCommand
    .command("validate")
    .argument("<file>", "Plugin file")
    .action(async (file) => {
      await withVault(globalOptions(program), async (vault) => print(await validatePlugin(resolve(vault, file)), jsonOutput(program)));
    });
  pluginCommand
    .command("dry-run")
    .argument("<kind>", "Plugin kind")
    .argument("<file>", "Plugin file")
    .option("--query <query>", "Search query")
    .option("--note <note>", "Note title")
    .action(async (kind, file, options) => {
      await withVault(globalOptions(program), async (vault) => print(await pluginDryRun(vault, kind, file, {
        query: options.query,
        note: options.note
      }), jsonOutput(program)));
    });

  const tuneCommand = setHelp(program.command("tune"), "tune")
    .argument("[trial]", "Trial count")
    .option("--trials <number>", "Number of tpe-lite trials")
    .option("-n <number>", "Number of tpe-lite trials")
    .option("--pack <name>", "Built-in query pack")
    .option("--seed <number>", "Deterministic optimizer seed")
    .option("--apply", "Activate the generated result")
    .option("--quiet", "Suppress progress output")
    .action(async (trialArg, options) => {
      const positionalTrial = Number.isFinite(Number(trialArg)) ? trialArg : null;
      const trials = Number(options.trials ?? options.n ?? positionalTrial ?? 20);
      const progress = jsonOutput(program) || options.quiet ? null : createTuneProgressReporter();
      if (progress) {
        process.stderr.write(`Starting tune: trials=${trials}, optimizer=tpe-lite\n`);
      }
      await withVault(globalOptions(program), async (vault) => print(await tuneRun(vault, {
        trials,
        packName: options.pack,
        seed: options.seed,
        apply: Boolean(options.apply),
        onProgress: progress
      }), jsonOutput(program)));
    });
  tuneCommand.command("help").action(() => {
    console.log(formatCommandHelp(tuneCommand));
  });
  tuneCommand.command("eval").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await tuneEval(vault), jsonOutput(program)));
  });
  tuneCommand.command("list").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await tuneList(vault), jsonOutput(program)));
  });
  tuneCommand
    .command("use")
    .argument("<file>", "Tune result file")
    .action(async (file) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneUse(vault, file), jsonOutput(program)));
    });
  tuneCommand
    .command("analyze")
    .option("--threshold <threshold>", "Candidate threshold", collectRepeated, [])
    .option("--cap <number>", "Candidate cap")
    .option("--pack <name>", "Built-in query pack")
    .action(async (options) => {
      const thresholds = options.threshold.map(Number);
      await withVault(globalOptions(program), async (vault) => print(await tuneAnalyze(vault, {
        thresholds: thresholds.length ? thresholds : undefined,
        cap: optionNumber(options.cap),
        packName: options.pack
      }), jsonOutput(program)));
    });
  tuneCommand
    .command("replay")
    .argument("[file]", "Tune result file")
    .option("--pack <name>", "Built-in query pack")
    .action(async (file, options) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneReplay(vault, {
        file: file ?? null,
        packName: options.pack
      }), jsonOutput(program)));
    });
  tuneCommand
    .command("label")
    .option("--query <query>", "Query")
    .option("--target <target>", "Target note")
    .option("--miss", "Record as miss")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneLabel(vault, {
        query: options.query,
        target: options.target,
        hit: options.miss ? false : true
      }), jsonOutput(program)));
    });
  tuneCommand
    .command("log")
    .option("--limit <number>", "Show only the newest N events")
    .option("--query <query>", "Filter events by query substring")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneLog(vault, {
        limit: optionNumber(options.limit),
        query: options.query
      }), jsonOutput(program)));
    });
  const testsetCommand = tuneCommand.command("testset");
  testsetCommand.action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await tuneTestsetList(vault), jsonOutput(program)));
  });
  testsetCommand.command("list").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await tuneTestsetList(vault), jsonOutput(program)));
  });
  testsetCommand
    .command("init")
    .option("--file <file>", "Target testset file")
    .option("--force", "Overwrite an existing testset file")
    .option("--activate", "Set this file as test.file even when another testset is active")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneTestsetInit(vault, {
        file: options.file,
        force: Boolean(options.force),
        activate: Boolean(options.activate)
      }), jsonOutput(program)));
    });
  testsetCommand
    .command("show")
    .argument("[file]", "Testset file")
    .action(async (file) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneTestsetShow(vault, file ?? null), jsonOutput(program)));
    });
  testsetCommand
    .command("validate")
    .argument("[file]", "Testset file")
    .action(async (file) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneTestsetValidate(vault, file ?? null), jsonOutput(program)));
    });
  testsetCommand
    .command("draft")
    .option("--file <file>", "Target testset file")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneTestsetDraft(vault, {
        file: options.file
      }), jsonOutput(program)));
    });
  testsetCommand
    .command("add")
    .option("--file <file>", "Target testset file")
    .option("--query <query>", "Query")
    .option("--target <target>", "Target note")
    .action(async (options) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneTestsetAdd(vault, {
        file: options.file,
        query: options.query,
        target: options.target
      }), jsonOutput(program)));
    });
  const packCommand = tuneCommand.command("pack");
  const printTunePacks = () => {
    print({ packs: ["ipa-cli-core"] }, jsonOutput(program));
  };
  packCommand.action(printTunePacks);
  packCommand.command("list").action(printTunePacks);
  packCommand
    .command("eval")
    .argument("[name]", "Pack name", "ipa-cli-core")
    .action(async (name) => {
      await withVault(globalOptions(program), async (vault) => print(await tuneEval(vault, name), jsonOutput(program)));
    });

  program.command("list-channels").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await listSearchChannels(vault), jsonOutput(program)));
  });
  program.command("list-rules").action(async () => {
    await withVault(globalOptions(program), async (vault) => print(await listRules(vault), jsonOutput(program)));
  });
  program.command("list-refactors").action(() => {
    print({ refactors: REFACTORS }, jsonOutput(program));
  });

  return finalizeCommandRegistry(program);
}

async function main(argv = process.argv.slice(2)) {
  const program = buildProgram();
  await program.parseAsync(argv, { from: "user" });
}

function createTuneProgressReporter() {
  let lastLength = 0;
  let lastWrite = 0;
  return (event) => {
    const now = Date.now();
    const done = event.completed >= event.trials;
    if (!done && now - lastWrite < 250) return;
    lastWrite = now;
    const percent = event.trials ? Math.round(event.completed / event.trials * 100) : 0;
    const line = [
      `tune ${event.completed}/${event.trials}`,
      `${percent}%`,
      `loss=${formatNumber(event.loss)}`,
      `best=${formatNumber(event.best_loss)}@${event.best_trial}`,
      `hits=${event.hits}`,
      `misses=${event.misses}`,
      `elapsed=${formatDuration(event.elapsed_ms)}`,
      `eta=${formatDuration(event.eta_ms)}`
    ].join("  ");
    if (process.stderr.isTTY) {
      process.stderr.write(`\r${line}${" ".repeat(Math.max(0, lastLength - line.length))}`);
      if (done) process.stderr.write("\n");
      lastLength = line.length;
    } else {
      process.stderr.write(`${line}\n`);
    }
  };
}

function formatNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(3) : "-";
}

function formatDuration(ms) {
  if (!Number.isFinite(Number(ms)) || Number(ms) < 0) return "-";
  const total = Math.round(Number(ms) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes ? `${minutes}m${String(seconds).padStart(2, "0")}s` : `${seconds}s`;
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});
