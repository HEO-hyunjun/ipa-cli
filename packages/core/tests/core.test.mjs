import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildContext,
  cacheStatus,
  cascadeNote,
  cliVersionInfo,
  configInit,
  conventionShow,
  digestNote,
  doctor,
  formatVault,
  finalizeNotes,
  graphTopology,
  inboxAdd,
  IpaNoteDocument,
  isExcalidrawMarkdownFile,
  loadNotes,
  MarkdownDocument,
  linkApply,
  linkPlan,
  listPlugins,
  listRules,
  listSearchChannels,
  pluginDoctor,
  pluginDryRun,
  pluginInit,
  readVaultConfig,
  recordHarnessMutation,
  refactorVault,
  dumpYaml,
  parseYaml,
  renameNote,
  replaceInNote,
  resolveSettings,
  rewriteNote,
  rebuildCache,
  deleteNote,
  redirectNotes,
  reviewVault,
  searchVault,
  searchVaultMany,
  scoreNote,
  setNoteField,
  suggestLinks,
  prepareSearchContext,
  traversal,
  harnessDoctor,
  harnessInstall,
  harnessStatus,
  harnessSessionGate,
  obsidianPluginSync,
  harnessUninstall,
  harnessUpdate,
  validatePlugin,
  selfUpdate,
  tuneAnalyze,
  tuneEval,
  tuneLabel,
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
  validateVault,
  viewNote
} from "../dist/index.js";

const root = dirname(fileURLToPath(import.meta.url)) + "/../../..";

async function fixtureVault(fixture = "mini-vault") {
  const work = await mkdtemp(join(tmpdir(), "ipa-core-test-"));
  const vault = join(work, "vault");
  await cp(join(root, "packages", "test-vaults", "fixtures", fixture), vault, { recursive: true });
  return vault;
}

test("loads declarative config mapping and parses notes", async () => {
  const vault = await fixtureVault();
  const { mapping } = await readVaultConfig(vault);
  const notes = await loadNotes(vault, mapping);
  assert.equal(mapping.refs, "ref");
  assert.equal(notes.length, 4);
  assert.deepEqual(notes.find((note) => note.id === "Alpha").refs, ["🔖 Topic Index"]);
});

test("project search channel follows configured folder mapping", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, "20 Active"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `mapping:\n  fields:\n    note_type: type\n    refs: ref\n    tags: tags\n    created_at: date_created\n    updated_at: date_modified\n    aliases: aliases\n  folders:\n    inbox: 00 Inbox\n    project: 20 Active\n    archive: 02 Archive\n`,
    "utf8"
  );
  await writeFile(
    join(vault, "20 Active", "Custom Project Index.md"),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: index\nref: []\ntags: [custom]\n---\n# Custom Project Index\n`,
    "utf8"
  );

  const { mapping } = await readVaultConfig(vault);
  const notes = await loadNotes(vault, mapping);
  const note = notes.find((item) => item.id === "Custom Project Index");
  assert.ok(note);
  assert.equal(scoreNote(note, "Custom", notes, {}, mapping).channelScores.project, 1);
  assert.equal(scoreNote(note, "Custom", notes, {}, { ...mapping, project_dir: "01 Project" }).channelScores.project, 0);
});

test("profile and vault overrides resolve in the documented priority order", async () => {
  const vault = await fixtureVault();
  const other = await fixtureVault();
  const xdg = await mkdtemp(join(tmpdir(), "ipa-profile-test-"));
  await mkdir(join(xdg, "ipa"), { recursive: true });
  await writeFile(
    join(xdg, "ipa", "profile.yaml"),
    `profiles:\n  ipa-test:\n    vault_path: ${vault}\n    default: true\n  other:\n    vault_path: ${other}\n`,
    "utf8"
  );
  const previousXdg = process.env.XDG_CONFIG_HOME;
  const previousVault = process.env.IPA_VAULT_PATH;
  const previousProfile = process.env.IPA_PROFILE;
  process.env.XDG_CONFIG_HOME = xdg;
  process.env.IPA_VAULT_PATH = other;
  process.env.IPA_PROFILE = "other";
  try {
    const project = await mkdtemp(join(tmpdir(), "ipa-local-profile-"));
    await writeFile(join(project, ".ipa-profile"), "ipa-test\n", "utf8");
    const projectWithConfig = await mkdtemp(join(tmpdir(), "ipa-local-config-"));
    await writeFile(join(projectWithConfig, ".ipa-config"), `vault_path: ${vault}\n`, "utf8");
    const projectWithOtherConfig = await mkdtemp(join(tmpdir(), "ipa-local-config-"));
    await writeFile(join(projectWithOtherConfig, ".ipa-config"), `vault_path: ${other}\n`, "utf8");
    assert.equal((await resolveSettings({ profile: "ipa-test" })).vaultPath, vault);
    assert.equal((await resolveSettings({ profile: "ipa-test", cwd: projectWithOtherConfig })).vaultPath, vault);
    assert.equal((await resolveSettings({ vault })).vaultPath, vault);
    assert.equal((await resolveSettings({ vault: "~/ipa" })).vaultPath, join(homedir(), "ipa"));
    assert.equal((await resolveSettings({ cwd: project })).vaultPath, vault);
    assert.equal((await resolveSettings({ cwd: projectWithConfig })).vaultPath, vault);
    assert.equal((await resolveSettings({})).vaultPath, other);
    await assert.rejects(() => resolveSettings({ profile: "missing-profile" }), /unknown profile: missing-profile/);
    process.env.IPA_PROFILE = "missing-profile";
    await assert.rejects(() => resolveSettings({}), /unknown profile: missing-profile/);
  } finally {
    if (previousXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previousXdg;
    if (previousVault === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVault;
    if (previousProfile === undefined) delete process.env.IPA_PROFILE;
    else process.env.IPA_PROFILE = previousProfile;
  }
});

test("link plan records a content hash and apply rejects stale files", async () => {
  const vault = await fixtureVault();
  const plan = await linkPlan(vault, { note: "Alpha" });
  assert.equal(plan.changes[0].target, "Beta");
  assert.ok(plan.changes[0].sha256);
  await writeFile(join(vault, "00 Inbox", "Alpha.md"), "changed", "utf8");
  await writeFile(join(vault, ".ipa", "plans", "link.json"), JSON.stringify(plan), "utf8").catch(async () => {
    await mkdir(join(vault, ".ipa", "plans"), { recursive: true });
    await writeFile(join(vault, ".ipa", "plans", "link.json"), JSON.stringify(plan), "utf8");
  });
  await assert.rejects(() => linkApply(vault, ".ipa/plans/link.json"), /hash guard failed/);
});

test("link apply keeps every change when one note carries several suggestions", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, "00 Inbox", "Gamma.md"),
    `---
date_created: 2026/05/10 (Sun) 00:00:00
date_modified: 2026/05/10 (Sun) 00:00:00
ref:
  - "[[🔖 Topic Index]]"
tags:
  - note
type: note
---
# Gamma

Gamma mentions Alpha and Beta in plain text.
`,
    "utf8"
  );
  const plan = await linkPlan(vault, { note: "Gamma" });
  const targets = plan.changes.map((change) => change.target);
  assert.ok(targets.includes("Alpha"));
  assert.ok(targets.includes("Beta"));
  await mkdir(join(vault, ".ipa", "plans"), { recursive: true });
  await writeFile(join(vault, ".ipa", "plans", "link.json"), JSON.stringify(plan), "utf8");
  const applied = await linkApply(vault, ".ipa/plans/link.json");
  assert.deepEqual(applied.applied, ["00 Inbox/Gamma.md"]);
  const raw = await readFile(join(vault, "00 Inbox", "Gamma.md"), "utf8");
  assert.match(raw, /\[\[Alpha\]\]/);
  assert.match(raw, /\[\[Beta\]\]/);
});

test("link plan uses semantic search queries and ignores collapsed transcript noise", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, "02 Archive"), { recursive: true });
  await writeFile(
    join(vault, "01 Project", "🔖 플랫폼 회의.md"),
    `---
date_created: 2026/05/22 (Fri) 00:00:00
date_modified: 2026/05/22 (Fri) 00:00:00
ref: []
tags: []
type: index
---
# 플랫폼 회의
`,
    "utf8"
  );
  await writeFile(
    join(vault, "01 Project", "🔖 커피.md"),
    `---
date_created: 2026/05/22 (Fri) 00:00:00
date_modified: 2026/05/22 (Fri) 00:00:00
ref: []
tags: [hobby]
type: index
---
# 커피
커피 관련 메모를 모아두는 index.
`,
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "260522 스크럼.md"),
    `---
date_created: 2026/05/22 (Fri) 09:31:47
date_modified: 2026/05/22 (Fri) 10:38:19
ref: ["[[🔖 플랫폼 회의]]"]
tags: []
type: note
---
## 요약

- Entity Mapping은 도메인 선택 검색을 위해 API 호출부와 권한 게이트 세팅을 진행한다.
- deploy-kit 빌드 파일만 전제로 두지 말고 캐시 빌드와 로컬 개발 환경을 함께 확인한다.
- 신규 노트북 2대 배정은 장비 도착 후 결정한다.

> [!note]- 전사문
> 회의 시작 전에 커피 이야기를 했다.
> 이 잡담은 링크 후보가 되면 안 된다.
`,
    "utf8"
  );
  await writeFile(
    join(vault, "02 Archive", "260521 스프린트 회고.md"),
    `---
date_created: 2026/05/21 (Thu) 09:30:58
date_modified: 2026/05/21 (Thu) 11:07:15
ref: ["[[🔖 플랫폼 회의]]"]
tags: [demo/sprint]
type: note
---
## 개발 장비

게이트웨이/DB/파서 서비스를 함께 띄우면 16GB RAM으로는 부족하므로 팀 노트북은 최소 32GB RAM을 목표로 한다.
`,
    "utf8"
  );
  await writeFile(
    join(vault, "02 Archive", "TICKET-42 도메인 선택 기반 query 제어 구현 결과.md"),
    `---
date_created: 2026/05/18 (Mon) 00:00:00
date_modified: 2026/05/18 (Mon) 00:00:00
ref: []
tags: [multi_domain]
type: note
---
## 회고

도메인 선택 기반 query 제어는 권한 게이트웨이와 연결되어야 하며 domain contract와 guardrail decision을 audit으로 남긴다.
`,
    "utf8"
  );
  await writeFile(
    join(vault, "02 Archive", "deploy-kit 사용법 - 캐시 빌드와 WAR 배포의 함정.md"),
    `---
date_created: 2026/04/27 (Mon) 16:08:00
date_modified: 2026/05/19 (Tue) 11:01:55
ref: []
tags: [demo/deploy_kit, demo/cache_build]
type: note
---
## 캐시 빌드

deploy-kit에서 캐시 빌드, WAR 배포, 로컬 개발 환경 문제를 함께 다룬다.
`,
    "utf8"
  );

  const plan = await linkPlan(vault, { note: "260522 스크럼" });
  const targets = plan.changes.map((change) => change.target);
  assert.ok(targets.includes("260521 스프린트 회고"));
  assert.ok(targets.includes("TICKET-42 도메인 선택 기반 query 제어 구현 결과"));
  assert.ok(targets.includes("deploy-kit 사용법 - 캐시 빌드와 WAR 배포의 함정"));
  assert.ok(!targets.includes("🔖 커피"));
  const semantic = plan.changes.find((change) => change.target === "TICKET-42 도메인 선택 기반 query 제어 구현 결과");
  assert.equal(semantic.reason, "semantic_search_match");
  assert.match(semantic.source_query, /도메인|권한/);
});

test("link suggestions offer the indexes similar notes ref, project indexes first", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, "02 Archive"), { recursive: true });
  const note = (type, refs, body) =>
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: ${JSON.stringify(refs.map((ref) => `[[${ref}]]`))}\ntags: []\ntype: ${type}\n---\n${body}`;
  await writeFile(join(vault, "01 Project", "🔖 Proj Index.md"), note("index", [], "# Proj Index\n"), "utf8");
  await writeFile(join(vault, "02 Archive", "🔖 Arch Index.md"), note("index", [], "# Arch Index\n"), "utf8");
  await writeFile(join(vault, "02 Archive", "Neighbor Proj.md"), note("note", ["🔖 Proj Index"], "## Notes\n\nquasar telemetry pipeline backpressure tuning details\n"), "utf8");
  await writeFile(join(vault, "02 Archive", "Neighbor Arch.md"), note("note", ["🔖 Arch Index"], "## Notes\n\nquasar telemetry pipeline backpressure ingest notes\n"), "utf8");
  await writeFile(join(vault, "00 Inbox", "Source.md"), note("note", [], "## Notes\n\nquasar telemetry pipeline backpressure tuning for the ingest cluster\n"), "utf8");

  const { suggestions } = await suggestLinks(vault, "Source");
  const order = suggestions.map((item) => item.target);
  const proj = suggestions.find((item) => item.target === "🔖 Proj Index");
  assert.equal(proj?.reason, "neighbor_ref_match");
  assert.deepEqual(proj.source_notes, ["Neighbor Proj"]);
  assert.ok(order.indexOf("🔖 Proj Index") < order.indexOf("🔖 Arch Index"));
  assert.ok(order.indexOf("🔖 Arch Index") < order.indexOf("Neighbor Proj"));
  assert.equal(suggestions.find((item) => item.target === "Neighbor Proj")?.target_type, "note");

  // A parent the note already sits under (directly or through an index) is not offered.
  await writeFile(join(vault, "00 Inbox", "Source.md"), note("note", ["🔖 Proj Index"], "## Notes\n\nquasar telemetry pipeline backpressure tuning for the ingest cluster\n"), "utf8");
  const after = (await suggestLinks(vault, "Source")).suggestions.map((item) => item.target);
  assert.ok(!after.includes("🔖 Proj Index"));
  assert.ok(after.includes("🔖 Arch Index"));
});

test("link suggestion IDF cache follows note edits", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, "02 Archive"), { recursive: true });
  const note = (body) =>
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: []\ntags: []\ntype: note\n---\n## Notes\n\n${body}\n`;
  await writeFile(join(vault, "00 Inbox", "Source.md"), note("quasar telemetry pipeline backpressure tuning for the ingest cluster"), "utf8");
  await writeFile(join(vault, "02 Archive", "Neighbor.md"), note("quasar telemetry pipeline backpressure details"), "utf8");
  const otherPath = join(vault, "02 Archive", "Other.md");
  await writeFile(otherPath, note("unrelated gardening notes about tomatoes"), "utf8");
  const cachePath = join(vault, ".ipa", "cache", "link-idf.json");
  const suggest = async () => JSON.stringify(await suggestLinks(vault, "Source"));
  const fresh = async () => {
    await rm(cachePath, { force: true });
    return suggest();
  };

  const before = await fresh();
  assert.ok(existsSync(cachePath));
  assert.equal(await suggest(), before);
  // The edit makes the query words common, which lowers their IDF and so the
  // suggestion scores; a cache that missed the edit would keep the old ones.
  await writeFile(otherPath, note("quasar telemetry pipeline backpressure ingest cluster tuning everywhere"), "utf8");
  const afterEdit = await suggest();
  assert.notEqual(afterEdit, before);
  assert.equal(afterEdit, await fresh());
});

test("search, view, traversal and context work in the JS runtime", async () => {
  const vault = await fixtureVault();
  const search = await searchVault(vault, "Alpha", { threshold: 0, maxResults: 3 });
  assert.equal(search.results[0].note, "Alpha");
  const overview = await viewNote(vault, "Alpha");
  assert.match(overview, /## Structure/);
  assert.match(overview, /다음:/);
  const full = await viewNote(vault, "Alpha", { full: true });
  assert.match(full, /=== Alpha \[note\] ===/);
  assert.match(full, /Path:/);
  assert.match(full, /Alpha mentions Beta/);
  assert.match(full, /연결: ↗ outlinks 0  ↩ backlinks 2  ⇄ siblings 1/);
  assert.match(full, /다음:/);
  const section = await viewNote(vault, "Alpha", { section: "Details", full: true });
  assert.match(section, /## Details/);
  assert.doesNotMatch(section, /# Alpha/);
  assert.doesNotMatch(section, /다음:/);
  const up = await traversal(vault, "up", "Alpha");
  assert.deepEqual(up.paths[0], ["Alpha", "🔖 Topic Index", "🏷️ Topic Root"]);
  const down = await traversal(vault, "down", "🔖 Topic Index");
  assert.deepEqual(down.tree.children.map((child) => child.note), ["Alpha", "Beta"]);
  const context = await buildContext(vault, "Alpha", { byNote: true });
  assert.equal(context.notes[0].id, "Alpha");
  assert.equal(context.mode, "by-note");
  assert.equal(context.size, "medium");
  assert.equal(context.notes[0].location.kind, "inbox");
  assert.equal(context.notes[0].ref_details[0].location.kind, "project");
  assert.ok(context.notes[0].overview.headings.some((heading) => heading.title === "Details"));
  assert.equal(context.notes[0].excerpt, undefined);
  assert.ok(context.search_results[0].location.kind === "inbox");
  assert.ok(context.ref_distribution.some((item) => item.ref === "🔖 Topic Index" && item.location.kind === "project"));
  assert.ok(context.tag_distribution.some((item) => item.tag === "note"));
  assert.ok(context.notes[0].upward_paths.some((path) => path.join(" -> ") === "Alpha -> 🔖 Topic Index -> 🏷️ Topic Root"));
  assert.ok(context.notes[0].backlinks.some((note) => note.id === "Beta"));
  assert.ok(context.notes[0].siblings.some((note) => note.id === "Beta"));
  assert.deepEqual(context.edges.Alpha, ["🔖 Topic Index"]);
  assert.ok(context.next_commands.includes('ipa search "Alpha"'));
  const largeContext = await buildContext(vault, "Alpha", { byNote: true, size: "large" });
  assert.equal(largeContext.notes[0].content_mode, "full");
  assert.match(largeContext.notes[0].body, /Alpha mentions Beta/);
  assert.equal(largeContext.notes[0].overview, undefined);
});

test("graphTopology builds the depth-2 golden topology around a center note", async () => {
  const vault = await fixtureVault("graph-vault");
  const graph = await graphTopology(vault, "Alpha Hub", { depth: 2 });

  assert.equal(graph.center, "Alpha Hub");
  assert.equal(graph.depth, 2);
  assert.deepEqual(
    graph.nodes.map(({ id, type, distance, parent, relations }) => ({ id, type, distance, parent, relations })),
    [
      { id: "Alpha Hub", type: "note", distance: 0, parent: null, relations: [] },
      { id: "Workspace Orchestration", type: "index", distance: 1, parent: "Alpha Hub", relations: [{ kind: "ref", direction: "out" }] },
      { id: "Dispatch Gate", type: "note", distance: 1, parent: "Alpha Hub", relations: [{ kind: "link", direction: "out" }, { kind: "ref", direction: "in" }, { kind: "link", direction: "in" }] },
      { id: "Dispatch Preconditions", type: "note", distance: 1, parent: "Alpha Hub", relations: [{ kind: "link", direction: "out" }, { kind: "ref", direction: "in" }, { kind: "link", direction: "in" }] },
      { id: "Standing Policies", type: "note", distance: 1, parent: "Alpha Hub", relations: [{ kind: "link", direction: "out" }] },
      { id: "Orchestration Playbook", type: "note", distance: 1, parent: "Alpha Hub", relations: [{ kind: "link", direction: "out" }] },
      { id: "Agent Operations", type: "note", distance: 1, parent: "Alpha Hub", relations: [{ kind: "link", direction: "out" }] },
      { id: "Coding Agents", type: "index", distance: 2, parent: "Workspace Orchestration", relations: [{ kind: "ref", direction: "out" }] },
      { id: "Agent Console", type: "note", distance: 2, parent: "Workspace Orchestration", relations: [{ kind: "ref", direction: "in" }] },
      { id: "Terminology Guide", type: "note", distance: 2, parent: "Workspace Orchestration", relations: [{ kind: "ref", direction: "in" }] }
    ]
  );
  assert.equal(graph.nodes.some((node) => node.id === "Technology Root"), false, "depth 3 node must be excluded");
  assert.deepEqual(graph.cross_edges.map(({ from, to }) => [from, to]), [
    ["Standing Policies", "Orchestration Playbook"],
    ["Standing Policies", "Terminology Guide"],
    ["Orchestration Playbook", "Terminology Guide"],
    ["Orchestration Playbook", "Agent Operations"],
    ["Agent Operations", "Agent Console"]
  ]);

  const deeper = await graphTopology(vault, "Alpha Hub", { depth: 3 });
  assert.equal(deeper.nodes.find((node) => node.id === "Technology Root")?.distance, 3);

  const capped = await graphTopology(vault, "Alpha Hub", { depth: 2, maxNodes: 2 });
  assert.deepEqual(capped.nodes.map((node) => node.id), ["Alpha Hub", "Workspace Orchestration"]);
  assert.ok(capped.truncated_nodes > 0);

  const centerOnly = await graphTopology(vault, "Alpha Hub", { depth: 0 });
  assert.deepEqual(centerOnly.nodes.map((node) => node.id), ["Alpha Hub"]);
  await assert.rejects(() => graphTopology(vault, "Alpha Hub", { depth: "nope" }), /invalid graph depth/);
  await assert.rejects(() => graphTopology(vault, "Alpha Hub", { maxNodes: 0 }), /invalid graph maxNodes/);
});

test("view uses a fresh note cache and falls back after cache stales", async () => {
  const vault = await fixtureVault();
  await rebuildCache(vault);
  const betaPath = join(vault, "00 Inbox", "Beta.md");

  await chmod(betaPath, 0o000);
  try {
    const cached = await viewNote(vault, "Alpha", { full: true });
    assert.match(cached, /연결: ↗ outlinks 0  ↩ backlinks 2  ⇄ siblings 1/);
  } finally {
    await chmod(betaPath, 0o600);
  }

  await writeFile(
    betaPath,
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref:\n  - "[[🔖 Topic Index]]"\nobsidianUIMode: preview\ntags:\n  - note\ntype: note\n---\n# Beta\n\nBeta no longer links back.\n`,
    "utf8"
  );
  const staleFallback = await viewNote(vault, "Alpha", { full: true });
  assert.match(staleFallback, /연결: ↗ outlinks 0  ↩ backlinks 1  ⇄ siblings 1/);
  const status = await cacheStatus(vault);
  assert.deepEqual(status.stale, []);
  assert.equal(status.manifest.rebuild_mode, "incremental");
  assert.equal(status.manifest.changes.changed, 1);
});

test("cache rebuild updates changed notes without reparsing unchanged files", async () => {
  const vault = await fixtureVault();
  await rebuildCache(vault);
  const alphaPath = join(vault, "00 Inbox", "Alpha.md");
  const betaPath = join(vault, "00 Inbox", "Beta.md");
  await writeFile(
    betaPath,
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref:\n  - "[[🔖 Topic Index]]"\nobsidianUIMode: preview\ntags:\n  - note\ntype: note\n---\n# Beta\n\nBeta changed after cache build.\n`,
    "utf8"
  );

  await chmod(alphaPath, 0o000);
  try {
    const result = await rebuildCache(vault);
    assert.equal(result.mode, "incremental");
    assert.deepEqual(result.cache_changes, { added: 0, changed: 1, deleted: 0 });
    assert.deepEqual((await cacheStatus(vault)).stale, []);
  } finally {
    await chmod(alphaPath, 0o600);
  }
});

test("view reads rebuild a cache made stale by a plugin edit, but never create one", async () => {
  const fresh = await fixtureVault();
  await viewNote(fresh, "Alpha");
  assert.equal(existsSync(join(fresh, ".ipa", "cache", "manifest.json")), false);

  const vault = await fixtureVault();
  await rebuildCache(vault);
  await mkdir(join(vault, ".ipa", "plugins", "rules"), { recursive: true });
  await writeFile(join(vault, ".ipa", "plugins", "rules", "noop.js"), "export const rules = [];\n", "utf8");
  assert.notDeepEqual((await cacheStatus(vault)).stale, []);
  await viewNote(vault, "Alpha");
  const status = await cacheStatus(vault);
  assert.deepEqual(status.stale, []);
  assert.equal(status.manifest.rebuild_mode, "full");
});

test("note-name search and lookup ignore emoji markers but preserve display names", async () => {
  const vault = await fixtureVault();
  const search = await searchVault(vault, "Topic Index", { threshold: 0, maxResults: 5 });
  assert.ok(search.results.some((hit) => hit.note === "🔖 Topic Index"));
  assert.match(await viewNote(vault, "Topic Index", { full: true }), /^=== 🔖 Topic Index \[index\]/);
  assert.equal((await traversal(vault, "down", "Topic Index")).note, "🔖 Topic Index");

  await writeFile(
    join(vault, "00 Inbox", "No Emoji Ref.md"),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: note\nref: ["[[Topic Index]]"]\ntags: [lookup]\n---\n# No Emoji Ref\n`,
    "utf8"
  );
  assert.equal((await validateVault(vault)).status, "ok");
  const down = await traversal(vault, "down", "🔖 Topic Index");
  assert.ok(down.tree.children.some((child) => child.note === "No Emoji Ref"));
});

test("search graph roles come from type, not title decoration", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, "01 Project", "Plain Hub.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: index\nref: ["[[🏷️ Topic Root]]"]\ntags: []\n---\n## Hub\n`,
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "Plain Child.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: note\nref: ["[[Plain Hub]]"]\ntags: []\n---\n## Body\n\nquasar-index-evidence\n`,
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "🔖 Decorative Note.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: []\n---\n## Body\n`,
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "Decorative Child.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: note\nref: ["[[🔖 Decorative Note]]"]\ntags: []\n---\n## Body\n\nnebula-note-evidence\n`,
    "utf8"
  );

  const plain = await searchVault(vault, "quasar-index-evidence", { threshold: 0, maxResults: 50 });
  assert.ok(plain.results.find((item) => item.note === "Plain Hub")?.reasons?.child_body_match);
  const decorative = await searchVault(vault, "nebula-note-evidence", { threshold: 0, maxResults: 50 });
  assert.equal(decorative.results.find((item) => item.note === "🔖 Decorative Note")?.reasons?.child_body_match, undefined);
});

test("body_match without a bm25 score counts whole tokens in names and body", async () => {
  const vault = await fixtureVault();
  const fm = `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: note\nref: []\ntags: []\n---\n`;
  // Neither note shares a jamo trigram with "qz wv" ("qz ", "z w", " wv"), so
  // body_match falls back to token coverage: "qz" is a title token in both;
  // "wv" is a whole body token only in the first ("wvwv" merely contains it).
  await writeFile(join(vault, "00 Inbox", "qz.a.md"), `${fm}wv\n`, "utf8");
  await writeFile(join(vault, "00 Inbox", "qz.b.md"), `${fm}wvwv\n`, "utf8");
  const result = await searchVault(vault, "qz wv", { threshold: 0, maxResults: 50 });
  const bodyMatch = (note) => result.results.find((item) => item.note === note)?.reasons?.body_match?.coverage;
  assert.equal(bodyMatch("qz.a"), 1);
  assert.equal(bodyMatch("qz.b"), 0.5);
});

test("core note rewrite helpers resolve notes before editing", async () => {
  const vault = await fixtureVault();
  const dryRun = await rewriteNote(vault, "Alpha", (document) => document.text.replace("Alpha mentions Beta", "Alpha mentions Gamma"), { apply: false });
  assert.equal(dryRun.changed, true);
  assert.equal(dryRun.applied, false);
  assert.doesNotMatch(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /Gamma/);

  const applied = await replaceInNote(vault, "Alpha", "Alpha mentions Beta", "Alpha mentions Gamma");
  assert.equal(applied.operation, "replace-in-note");
  assert.equal(applied.matches, 1);
  assert.equal(applied.applied, true);
  assert.match(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /Alpha mentions Gamma/);

  const frontmatterApplied = await replaceInNote(
    vault,
    "Alpha",
    "date_created: 2026/05/10 (Sun) 00:00:00",
    "date_created: 2026/05/11 (Mon) 00:00:00"
  );
  assert.equal(frontmatterApplied.matches, 1);
  assert.match(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /date_created: 2026\/05\/11 \(Mon\) 00:00:00/);
});

test("indentless YAML sequences parse as lists instead of object refs", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, "00 Inbox", "Indentless Ref.md"),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: note\nref:\n- '[[🔖 Topic Index]]'\ntags:\n- yaml\n---\n# Indentless Ref\n`,
    "utf8"
  );

  const notes = await loadNotes(vault, (await readVaultConfig(vault)).mapping);
  const note = notes.find((item) => item.id === "Indentless Ref");
  assert.deepEqual(note.refs, ["🔖 Topic Index"]);
  assert.deepEqual(note.tags, ["yaml"]);
  const search = await searchVault(vault, "Indentless Ref", { threshold: 0, maxResults: 1 });
  assert.deepEqual(search.results[0].refs, ["🔖 Topic Index"]);
});

test("note lookup and graph matching normalize macOS decomposed filenames", async () => {
  const vault = await fixtureVault();
  const indexName = "🔖 한글 인덱스";
  const noteName = "한글 노트";
  await writeFile(
    join(vault, "01 Project", `${indexName.normalize("NFD")}.md`),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: index\nref: ["[[🏷️ Topic Root]]"]\ntags: [unicode_test]\n---\n# ${indexName}\n`,
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", `${noteName.normalize("NFD")}.md`),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: note\nref: ["[[${indexName}]]"]\ntags: [unicode_test]\n---\n# ${noteName}\n\n[[${indexName}]]\n`,
    "utf8"
  );

  const notes = await loadNotes(vault, (await readVaultConfig(vault)).mapping);
  assert.ok(notes.some((note) => note.id === noteName));
  assert.match(await viewNote(vault, noteName, { full: true }), new RegExp(`# ${noteName}`));
  assert.deepEqual((await traversal(vault, "down", indexName)).tree.children.map((child) => child.note), [noteName]);
  assert.equal((await validateVault(vault)).status, "ok");
});

test("configured file excludes and code fences keep validator focused on notes", async () => {
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  await mkdir(join(vault, "99 Fixtures"), { recursive: true });
  await mkdir(join(vault, "00 Inbox", "Utility"), { recursive: true });
  await writeFile(join(vault, "AGENTS.md"), "# Agent instructions without IPA frontmatter\n", "utf8");
  await writeFile(join(vault, "99 Fixtures", "Excluded Target.md"), "# Excluded target\n", "utf8");
  await writeFile(join(vault, "00 Inbox", "Utility", "🏠 Home.md"), "# Home dashboard\n", "utf8");
  await writeFile(
    join(vault, "00 Inbox", "Utility", "Home.md"),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: [utility]\n---\n# Home\n`,
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "Code Fence Example.md"),
    `---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\ntype: note\nref: ["[[🔖 Topic Index]]", "[[Excluded Target]]", "[[Home]]"]\ntags: [parser]\n---\n# Code Fence Example\n\n[[Excluded Target]]\n[[Home]]\n\n\`\`\`md\n[[Missing Target In Code]]\n\`\`\`\n`,
    "utf8"
  );
  await writeFile(
    configPath,
    `${await readFile(configPath, "utf8")}\nfiles:\n  exclude:\n    - AGENTS.md\n    - 99 Fixtures/Excluded Target.md\n    - "**/🏠 *"\n`,
    "utf8"
  );

  const notes = await loadNotes(vault, (await readVaultConfig(vault)).mapping);
  assert.equal(notes.some((note) => note.id === "AGENTS"), false);
  assert.equal(notes.some((note) => note.id === "Excluded Target"), false);
  assert.equal(notes.some((note) => note.id === "🏠 Home"), false);
  assert.equal(notes.some((note) => note.id === "Home"), true);
  assert.equal((await searchVault(vault, "Home", { threshold: 0.2, maxResults: 5 })).results.some((hit) => hit.note === "🏠 Home"), false);
  const validation = await validateVault(vault);
  assert.equal(validation.status, "ok");
  assert.equal(validation.issues.some((item) => item.message.includes("Excluded Target") || item.message.includes("Home")), false);
});

test("configured directory excludes are pruned before traversal", async () => {
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  const excludedDir = join(vault, "99 Workbench");
  await mkdir(join(excludedDir, "private"), { recursive: true });
  await writeFile(join(excludedDir, "private", "Hidden.md"), "# Hidden\n", "utf8");
  await writeFile(
    configPath,
    `${await readFile(configPath, "utf8")}\nfiles:\n  exclude:\n    - 99 Workbench/**\n`,
    "utf8"
  );
  await chmod(excludedDir, 0o000);

  try {
    const notes = await loadNotes(vault, (await readVaultConfig(vault)).mapping);
    assert.equal(notes.some((note) => note.id === "Hidden"), false);
    assert.ok((await searchVault(vault, "Alpha", { showAll: true })).results.some((hit) => hit.note === "Alpha"));
    assert.equal((await validateVault(vault)).status, "ok");
    assert.ok((await formatVault(vault)).summary);
  } finally {
    await chmod(excludedDir, 0o700);
  }
});

test("excalidraw markdown scenes are excluded from active note operations", async () => {
  const vault = await fixtureVault();
  const sketchPath = join(vault, "00 Inbox", "Sketch.excalidraw.md");
  const embeddedPath = join(vault, "00 Inbox", "Embedded Drawing.md");
  const rawScenePath = join(vault, "00 Inbox", "Raw Scene.md");
  await writeFile(
    sketchPath,
    `---\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n---\n==⚠ Switch to EXCALIDRAW VIEW. ⚠==\n\n# Excalidraw Data\n## Text Elements\nhello ^abc\n\n## Drawing\n~~~compressed-json\nabc\n~~~\n`,
    "utf8"
  );
  await writeFile(
    embeddedPath,
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: note\nref: ["[[Sketch.excalidraw]]"]\ntags: [note]\n---\n# Embedded Drawing\n\n[[Sketch.excalidraw]]\n`,
    "utf8"
  );
  await writeFile(
    rawScenePath,
    `{"type":"excalidraw","version":2,"source":"https://github.com/excalidraw/excalidraw","elements":[],"appState":{}}\n`,
    "utf8"
  );

  assert.equal(isExcalidrawMarkdownFile("00 Inbox/Sketch.excalidraw.md", await readFile(sketchPath, "utf8")), true);
  assert.equal(isExcalidrawMarkdownFile("00 Inbox/Raw Scene.md", await readFile(rawScenePath, "utf8")), true);
  assert.equal(isExcalidrawMarkdownFile("00 Inbox/Embedded Drawing.md", await readFile(embeddedPath, "utf8")), false);

  const { mapping } = await readVaultConfig(vault);
  const notes = await loadNotes(vault, mapping);
  assert.equal(notes.some((note) => note.id === "Sketch.excalidraw"), false);
  assert.equal(notes.some((note) => note.id === "Raw Scene"), false);
  assert.equal(notes.some((note) => note.id === "Embedded Drawing"), true);

  const search = await searchVault(vault, "Sketch", { threshold: 0, maxResults: 20 });
  assert.equal(search.results.some((row) => row.note === "Sketch.excalidraw"), false);
  const validation = await validateVault(vault);
  assert.equal(validation.issues.some((issue) => issue.path?.endsWith("Sketch.excalidraw.md")), false);
  assert.equal(validation.issues.some((issue) => issue.message?.includes("Sketch.excalidraw")), false);
  const cache = await rebuildCache(vault, { full: true });
  assert.equal(cache.files.some((file) => file.path.includes("Sketch.excalidraw.md")), false);
  assert.equal(cache.files.some((file) => file.path.includes("Raw Scene.md")), false);
  await assert.rejects(() => formatVault(vault, false, { note: "Sketch.excalidraw" }), /note not found/);
});

test("empty-frontmatter inbox markdown is reported as raw capture without failing validation", async () => {
  const vault = await fixtureVault();
  await writeFile(join(vault, "00 Inbox", "Raw Capture.md"), "quick capture\n\n[[Alpha]]\n", "utf8");
  const validation = await validateVault(vault);
  assert.equal(validation.status, "ok");
  assert.ok(validation.issues.some((item) => item.code === "ipa.inbox.raw_capture" && item.note === "Raw Capture"));
});

test("mapped vault writes use mapped updated field without core-specific metadata", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `mapping:\n  fields:\n    note_type: kind\n    refs: parents\n    tags: tags\n    created_at: created\n    updated_at: updated\n    aliases: aliases\n  folders:\n    inbox: 00 Inbox\n    project: 01 Project\n    archive: 02 Archive\n`,
    "utf8"
  );
  const source = join(vault, "source.md");
  await writeFile(source, "---\naliases: [Mapped Source]\nstage: inbox\n---\n# Mapped Add\n", "utf8");
  await inboxAdd(vault, source, { title: "Mapped Add", refs: ["🔖 Topic Index"], tags: ["mapped"] });
  const addedPath = join(vault, "00 Inbox", "Mapped Add.md");
  const added = await readFile(addedPath, "utf8");
  assert.match(added, /kind: note/);
  assert.match(added, /parents: \["\[\[🔖 Topic Index\]\]"\]/);
  assert.match(added, /aliases: \[Mapped Source\]/);
  assert.match(added, /stage: inbox/);
  assert.doesNotMatch(added, /obsidianUIMode/);

  await refactorVault(vault, "tag-add", ["extra"], { apply: true });
  const refactored = await readFile(addedPath, "utf8");
  assert.match(refactored, /updated:/);
  assert.doesNotMatch(refactored, /date_modified:/);
});

test("validator, cache, review and tune contracts are available", async () => {
  const vault = await fixtureVault();
  const validation = await validateVault(vault);
  assert.equal(validation.status, "ok");
  const cache = await rebuildCache(vault);
  assert.equal(cache.manifest.file_count, 4);
  assert.deepEqual((await cacheStatus(vault)).stale, []);
  const review = await reviewVault(vault, "all");
  assert.equal(review.status, "ok");
  const evalResult = await tuneEval(vault, "ipa-cli-core");
  assert.equal(evalResult.total, 3);
  assert.equal(evalResult.misses, 0);
  const progress = [];
  const progressResult = await tuneRun(vault, { trials: 3, onProgress: (event) => progress.push(event) });
  assert.equal(progressResult.optimizer, "tpe-lite");
  assert.equal(progress.length, 3);
  assert.equal(progress[2].completed, 3);
  assert.equal(progress[2].trials, 3);
  const runResult = await tuneRun(vault, { trials: 3 });
  assert.equal(runResult.optimizer, "tpe-lite");
  assert.equal(runResult.pack, ".ipa/tune/testsets/ipa-cli-core.json");
  assert.ok(runResult.elapsed_ms >= 0);
  const history = await readFile(join(vault, ".ipa", "tune", "history.jsonl"), "utf8");
  assert.equal(history.trim().split("\n").length, 3);
});

test("builtin rules keep IPA invariants and exclude vault-local style policy", async () => {
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  await writeFile(
    join(vault, "00 Inbox", "Bad Note.md"),
    `---\ndate_created: bad-date\nref: ["[[Missing Target]]"]\ntags: ["Bad Tag"]\n---\n# Bad Note\n\n[[Missing Link]]\n`,
    "utf8"
  );

  const listed = await listRules(vault);
  assert.equal(listed.rules.length, 8);
  assert.equal(listed.rules.find((item) => item.code === "ipa.frontmatter.missing_type").enabled, true);
  assert.deepEqual(
    listed.rules.filter((item) => item.source === "builtin").map((item) => item.code),
    [
      "ipa.frontmatter.missing_type",
      "ipa.frontmatter.date_format",
      "ipa.frontmatter.invalid_type",
      "ipa.frontmatter.missing_ref",
      "ipa.inbox.raw_capture",
      "ipa.location.type_mismatch",
      "ipa.link.ref_target_missing",
      "ipa.link.wikilink_target_missing"
    ]
  );

  const issues = (await validateVault(vault)).issues;
  const codes = new Set(issues.map((item) => item.code));
  for (const code of [
    "ipa.frontmatter.missing_type",
    "ipa.frontmatter.date_format",
    "ipa.link.ref_target_missing",
    "ipa.link.wikilink_target_missing"
  ]) {
    assert.ok(codes.has(code), `expected ${code}`);
  }
  for (const policyCode of ["ipa.tag.snake_case", "ipa.title.index_prefix", "ipa.heading.no_h1", "ipa.content.absolute_path"]) {
    assert.equal(codes.has(policyCode), false, `${policyCode} belongs in a vault plugin`);
  }

  await writeFile(
    configPath,
    `${await readFile(configPath, "utf8")}\nrules:\n  enabled: true\n  builtin: true\n  plugins: true\n  items:\n    ipa.frontmatter.date_format: false\n`,
    "utf8"
  );
  const disabled = await listRules(vault);
  assert.equal(disabled.rules.find((item) => item.code === "ipa.frontmatter.date_format").enabled, false);
  const nextCodes = new Set((await validateVault(vault)).issues.map((item) => item.code));
  assert.equal(nextCodes.has("ipa.frontmatter.date_format"), false);
  assert.equal(nextCodes.has("ipa.link.ref_target_missing"), true);
});

test("builtin formatter keeps generic date normalization while note style stays plugin-owned", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, "00 Inbox", "Needs Format.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: [format]\n---\n# Needs Format\n\nBody\n`,
    "utf8"
  );
  const { mapping } = await readVaultConfig(vault);
  const note = (await loadNotes(vault, mapping)).find((item) => item.id === "Needs Format");
  const document = IpaNoteDocument.fromNote(note, mapping);
  assert.equal(document.hasDuplicateTitleH1(), true);
  assert.deepEqual(document.refs, ["🔖 Topic Index"]);

  const plan = await formatVault(vault, false, { note: "Needs Format" });
  assert.equal(plan.patches.length, 1);
  assert.equal(plan.patches[0].plugin, "rules");
  assert.deepEqual(plan.patches[0].rules, ["ipa.frontmatter.date_format"]);

  const applied = await formatVault(vault, true, { note: "Needs Format" });
  assert.deepEqual(applied.applied, [{ note: "Needs Format", path: "00 Inbox/Needs Format.md", patches: 1 }]);
  const text = await readFile(join(vault, "00 Inbox", "Needs Format.md"), "utf8");
  assert.match(text, /date_created: 2026\/05\/10/);
  assert.match(text, /type: note/);
  assert.match(text, /^# Needs Format/m, "H1 style is left to vault-local plugins");
});

test("MarkdownDocument exposes Obsidian structures for plugin rules", () => {
  const doc = new MarkdownDocument(`---\ntags: [doc]\n---\n## Graph\n\n\`\`\`mermaid\ngraph TD\n  A --> B\n\`\`\`\n\n- item\n- [x] done\n\n> [!note]- Folded\n> quote\n>   indented quote\n\n> plain quote\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n$$\nx = 1\n$$\n\n![[Image.png]]\n[[Target#Part|Alias]]\nhttps://example.com/path\n#inline_tag\n`);

  assert.deepEqual(doc.frontmatterField("tags"), ["doc"]);
  assert.equal(doc.headings()[0].title, "Graph");
  assert.equal(doc.sections()[0].blankAfterHeading, true);
  assert.equal(doc.mermaidBlocks()[0].content.split("\n")[1].startsWith("  "), true);
  assert.equal(doc.listBlocks()[0].items.length, 2);
  assert.equal(doc.taskItems()[0].checked, true);
  assert.equal(doc.callouts()[0].type, "note");
  assert.match(doc.callouts()[0].content, /indented quote/);
  assert.equal(doc.blockquotes()[0].content, "plain quote");
  assert.deepEqual(doc.tables()[0].headers, ["A", "B"]);
  assert.match(doc.mathBlocks()[0].content, /x = 1/);
  assert.equal(doc.embeds()[0].target, "Image.png");
  assert.equal(doc.vaultLinks().some((link) => link.target === "Target" && link.heading === "Part"), true);
  assert.equal(doc.externalLinks()[0].url, "https://example.com/path");
  assert.equal(doc.inlineTags()[0].tag, "inline_tag");
});

test("tune eval uses the vault-local configured testset by default", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "tune", "testsets"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "tune", "testsets", "testset.json"),
    JSON.stringify({
      cases: [
        { queries: ["Alpha"], target_filename: "Alpha" },
        { queries: ["Topic"], target_filename: "Topic Index" }
      ]
    }),
    "utf8"
  );
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${await readFile(join(vault, ".ipa", "config.yaml"), "utf8")}\ntest:\n  file: .ipa/tune/testsets/testset.json\n`,
    "utf8"
  );
  const result = await tuneEval(vault);
  assert.equal(result.pack, ".ipa/tune/testsets/testset.json");
  assert.equal(result.total, 2);
  assert.equal(result.misses, 0);
});

test("tune loss preserves regression and scenario weights", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "tune", "testsets"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "tune", "testsets", "testset.json"),
    JSON.stringify({
      cases: [
        { id: "C1", queries: ["Alpha"], target_filename: "Alpha" }
      ],
      scenario_cases: [
        { id: "S1", queries: ["zzzz-no-hit"], target_filename: "Beta", recall_mode: "top5" }
      ]
    }),
    "utf8"
  );
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${await readFile(join(vault, ".ipa", "config.yaml"), "utf8")}\ntest:\n  file: .ipa/tune/testsets/testset.json\n`,
    "utf8"
  );

  const shown = await tuneTestsetShow(vault);
  assert.equal(shown.cases, 2);
  assert.equal(shown.rows[1].kind, "scenario");

  const result = await tuneEval(vault);
  assert.equal(result.total, 2);
  assert.equal(result.groups.regression.misses, 0);
  assert.equal(result.groups.scenario.misses, 1);
  assert.equal(result.loss, 51);
});

test("tune analyze, replay and testset commands are functional", async () => {
  const vault = await fixtureVault();
  const list = await tuneTestsetList(vault);
  assert.deepEqual(list.testsets, [".ipa/tune/testsets/ipa-cli-core.json"]);
  assert.equal(list.active, ".ipa/tune/testsets/ipa-cli-core.json");

  const shown = await tuneTestsetShow(vault);
  assert.equal(shown.cases, 3);
  assert.equal(shown.queries, 3);
  assert.equal((await tuneTestsetValidate(vault)).status, "ok");

  const analysis = await tuneAnalyze(vault, { thresholds: [0, 0.3] });
  assert.equal(analysis.pack, ".ipa/tune/testsets/ipa-cli-core.json");
  assert.equal(analysis.thresholds.length, 2);
  assert.ok(analysis.target_scores.every((row) => row.rank !== null));

  const runResult = await tuneRun(vault, { trials: 2 });
  assert.equal(runResult.history.length, 2);
  const replay = await tuneReplay(vault);
  assert.equal(replay.replayed, 2);
  assert.equal(replay.rows[0].misses, 0);

  const added = await tuneTestsetAdd(vault, { query: "Beta alias", target: "Beta" });
  assert.equal(added.cases, 4);
  assert.equal((await tuneTestsetShow(vault)).queries, 4);

  await mkdir(join(vault, ".ipa", "tune", "logs"), { recursive: true });
  const searchCwd = join(vault, "..", "workspace-a");
  const searchCwdKey = createHash("sha256").update(searchCwd).digest("hex").slice(0, 16);
  await writeFile(
    join(vault, ".ipa", "tune", "logs", "current-prompt.json"),
    JSON.stringify({
      event_id: "prompt_other_session",
      event_type: "prompt",
      ts: new Date().toISOString(),
      agent: "codex",
      session_id: "other_session",
      turn_id: "other_turn",
      source_prompt: "Wrong prompt from another session",
      prompt: "Wrong prompt from another session",
      ttl_seconds: 1800
    }, null, 2),
    "utf8"
  );
  await writeFile(
    join(vault, ".ipa", "tune", "logs", `current-prompt-${searchCwdKey}.json`),
    JSON.stringify({
      event_id: "prompt_test",
      event_type: "prompt",
      ts: new Date().toISOString(),
      agent: "codex",
      session_id: "session_test",
      turn_id: "turn_test",
      source_prompt: "Find the Alpha note",
      prompt: "Find the Alpha note",
      cwd: searchCwd,
      ttl_seconds: 1800
    }, null, 2),
    "utf8"
  );
  const previousSearchLog = process.env.IPA_SEARCH_LOG;
  const previousTuneLogSearch = process.env.IPA_TUNE_LOG_SEARCH;
  delete process.env.IPA_SEARCH_LOG;
  delete process.env.IPA_TUNE_LOG_SEARCH;
  try {
    // Make the session contract explicit so an enclosing Codex/Claude test
    // runner cannot override the fixture's prompt-context identity.
    await searchVault(vault, "Alpha", { logCwd: searchCwd, sessionId: "session_test" });
    const log = await tuneLog(vault);
    assert.equal(log.count, 1);
    assert.equal(log.events[0].event_type, "search");
    assert.equal(log.events[0].query, "Alpha");
    assert.equal(log.events[0].generated_query, "Alpha");
    assert.equal(log.events[0].source_prompt, "Find the Alpha note");
    assert.equal(log.events[0].prompt_event_id, "prompt_test");
    assert.equal(log.events[0].agent, "codex");
    assert.equal(log.events[0].session_id, "session_test");
    assert.equal(log.events[0].turn_id, "turn_test");
    assert.equal(log.events[0].cwd, searchCwd);
    assert.equal(log.events[0].results[0].note, "Alpha");
  } finally {
    if (previousSearchLog === undefined) delete process.env.IPA_SEARCH_LOG;
    else process.env.IPA_SEARCH_LOG = previousSearchLog;
    if (previousTuneLogSearch === undefined) delete process.env.IPA_TUNE_LOG_SEARCH;
    else process.env.IPA_TUNE_LOG_SEARCH = previousTuneLogSearch;
  }

  assert.equal((await tuneLabel(vault, { query: "Alpha", target: "Alpha" })).count, 1);
  assert.equal((await tuneLabel(vault)).labels[0].target, "Alpha");
  assert.equal((await tuneTestsetDraft(vault)).cases, 0);
});

test("tune defaults require a vault-local testset instead of a sample convention pack", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `mapping:\n  fields:\n    note_type: type\n    refs: ref\n    tags: tags\n    created_at: date_created\n    updated_at: date_modified\n    aliases: aliases\n  folders:\n    inbox: 00 Inbox\n    project: 01 Project\n    archive: 02 Archive\n`,
    "utf8"
  );

  await assert.rejects(() => tuneEval(vault), /tune testset not configured/);
  await assert.rejects(() => tuneRun(vault, { trials: 1 }), /tune testset not configured/);

  const init = await tuneTestsetInit(vault);
  assert.equal(init.file, ".ipa/tune/testsets/testset.json");
  assert.equal(init.created, true);
  assert.equal(init.config_updated, true);
  assert.deepEqual(JSON.parse(await readFile(join(vault, ".ipa", "tune", "testsets", "testset.json"), "utf8")), {
    cases: [],
    scenario_cases: []
  });
  assert.equal((await tuneTestsetList(vault)).active, ".ipa/tune/testsets/testset.json");
  assert.equal((await tuneTestsetValidate(vault)).status, "ok");
  assert.equal((await tuneEval(vault)).total, 0);
});

test("activated tune results are applied to search defaults", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "tune", "results"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "tune", "results", "active.json"),
    JSON.stringify({ best: { params: { threshold: 2, cap: 1, weights: { fuzzy: 0 } } } }),
    "utf8"
  );
  await tuneUse(vault, "active.json");
  assert.equal((await searchVault(vault, "Alpha")).count, 0);
  const override = await searchVault(vault, "Alpha", { threshold: 0, maxResults: 3, weights: {} });
  assert.equal(override.results[0].note, "Alpha");
});

test("no-op refactor does not rewrite every note", async () => {
  const vault = await fixtureVault();
  const alphaPath = join(vault, "00 Inbox", "Alpha.md");
  const before = await readFile(alphaPath, "utf8");
  const result = await refactorVault(vault, "tag-remove", ["missing_tag"], { apply: true });
  assert.deepEqual(result.changed, []);
  assert.equal(await readFile(alphaPath, "utf8"), before);
});

test("harness install, doctor and the Stop lint gate cover raw vault Markdown writes", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = {
    homeDir: home,
    profile: "ipa-test",
    components: { with: ["local-skills", "plugin-scaffold", "hook:evidence", "hook:vault-ref"] }
  };
  // Hook scripts now resolve the vault via `ipa config show`, which reads env +
  // the global profile registry. Point that resolution at this test's vault so
  // the spawned hooks operate on the fixture instead of the developer's vault.
  // The hooks spawn `ipa`, so shim it to this checkout's build rather than
  // whatever release happens to be installed on PATH.
  const shimDir = await mkdtemp(join(tmpdir(), "ipa-shim-"));
  await writeFile(join(shimDir, "ipa"), `#!/bin/sh\nexec "${process.execPath}" "${join(root, "packages", "cli", "dist", "main.js")}" "$@"\n`, { mode: 0o755 });
  const hookEnv = { ...process.env, IPA_VAULT_PATH: vault, PATH: `${shimDir}:${process.env.PATH}` };
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);
  const install = await harnessInstall(vault, "codex", options);
  assert.equal(install.installed, true);
  assert.ok(install.files.includes(".agents/skills/ipa-rule/SKILL.md"));
  assert.ok(install.files.includes(".agents/skills/ipa-config/SKILL.md"));
  assert.ok(install.files.includes(".agents/skills/ipa-tune/SKILL.md"));
  assert.ok(install.plugin_init.created.includes(".ipa/plugins/jsconfig.json"));
  assert.ok(install.plugin_init.created.includes(".ipa/plugins/types/ipa-plugin.d.ts"));
  assert.match(await readFile(join(vault, ".ipa", "plugins", "rules", "_example-title-length.js"), "utf8"), /@ts-check/);
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/skills/ipa/SKILL.md")));
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-session-env.mjs")));
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-formatter-gate.mjs")));
  const status = await harnessStatus(vault, options);
  assert.deepEqual(status.installed, ["codex"]);
  assert.equal(status.global.codex.session_env_hook, true);
  assert.equal(status.global.codex.formatter_gate_hook, true);
  assert.equal(status.plugin_scaffold.types, true);
  assert.equal((await harnessDoctor(vault, options)).status, "ok");
  const skill = await readFile(join(home, ".codex", "skills", "ipa", "SKILL.md"), "utf8");
  assert.ok(skill.startsWith("---\nname: ipa\n"), "skill YAML frontmatter must be first");
  assert.ok(skill.split("\n").length <= 45, "global skill must stay pointer-sized");
  assert.match(skill, /Do not proactively search the vault for self-contained work/);
  assert.match(skill, /## Read/);
  assert.match(skill, /## Write/);
  assert.match(skill, /ipa search "facet A" "facet B"/);
  assert.match(skill, /ipa view "A" "B" --full/);
  assert.match(skill, /Batch related queries and titles in one command/);
  // Tool choice is by target (topic vs title vs exact string), not "ipa only".
  assert.match(skill, /`--max` caps results per facet and already defaults to the vault's tuned value/);
  assert.match(skill, /never cut the output with `head`/);
  assert.match(skill, /listed once, under the first, with the others after `also:`/);
  // The old wording read as "use --max to shorten", which agents inverted.
  assert.doesNotMatch(skill, /shorten it with `--max N`/);
  assert.match(skill, /Each search hit shows `path:line`/);
  assert.match(skill, /Pick the tool by what you look for/);
  assert.match(skill, /A note whose title you know: `ipa view`\./);
  // The filename-normalization caveat made agents re-search note text in NFD.
  assert.doesNotMatch(skill, /Unicode normalization/);
  assert.match(skill, /exact string, line numbers for an edit, or proof that a string is absent: grep or rg/);
  assert.match(skill, /A literal miss does not show the topic is absent/);
  assert.match(skill, /ipa <command> --help/);
  assert.match(skill, /ipa help --all/);
  assert.match(skill, /Never hand-edit `date_created` or `date_modified`/);
  assert.match(skill, /ipa convention/);
  assert.match(skill, /Create and edit vault Markdown directly with Write\/Edit; new notes normally start in `00 Inbox\/`/);
  assert.match(skill, /ipa inbox add <file> --title "Title"/);
  assert.doesNotMatch(skill, /note finalize|guard blocks|Core-backed mutations/);
  assert.doesNotMatch(skill, /## Evidence Recall|## Skill Routing|formatter plan --note/);
  assert.match(skill, new RegExp(`${vault.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}/\\.agents/skills/`));
  // The global prompt block is pointer-level: it names the entry commands and
  // points at the skill/convention/help surfaces instead of duplicating them.
  const globalPrompt = await readFile(join(home, ".codex", "AGENTS.md"), "utf8");
  assert.match(globalPrompt, /## IPA Vault/);
  assert.match(globalPrompt, /Use IPA only when the user explicitly asks/);
  assert.match(globalPrompt, /Do not proactively scan the vault/);
  assert.match(globalPrompt, /ipa <command> --help/);
  assert.match(globalPrompt, /ipa help --all/);
  assert.match(globalPrompt, /ipa convention/);
  assert.match(globalPrompt, /skills\/ipa\/SKILL\.md/);
  assert.match(globalPrompt, /Create and edit vault Markdown directly; the Stop hook formats and lints edited notes/);
  assert.doesNotMatch(globalPrompt, /ipa inbox add|note finalize/);
  assert.doesNotMatch(globalPrompt, /even if the user did not mention notes|Meeting or scrum/);
  assert.equal(existsSync(join(home, ".codex", "hooks", "ipa-inbox-guard.mjs")), false);
  const markdownNudge = await readFile(join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs"), "utf8");
  assert.match(markdownNudge, /silently track IPA vault Markdown edits/);
  assert.doesNotMatch(markdownNudge, /additionalContext|formatter plan --note/);
  const sessionEnvHook = join(home, ".codex", "hooks", "ipa-session-env.mjs");
  const envFile = join(home, "codex-session.env");
  const sessionEnv = spawnSync(process.execPath, [sessionEnvHook], {
    input: JSON.stringify({ session_id: "sess-env" }),
    env: { ...process.env, CODEX_ENV_FILE: envFile },
    encoding: "utf8"
  });
  assert.equal(sessionEnv.status, 0);
  assert.match(await readFile(envFile, "utf8"), /export IPA_SEARCH_LOG='1'/);
  assert.match(await readFile(envFile, "utf8"), /export IPA_SESSION_ID='sess-env'/);
  // The evidence hook is a pure recorder: it logs prompt events for the tune
  // workflow and must not inject per-turn context (removed after the 2026-07 A/B).
  const promptHook = join(home, ".codex", "hooks", "ipa-prompt-evidence.mjs");
  const promptHookSource = await readFile(promptHook, "utf8");
  assert.match(promptHookSource, /prompt evidence recorder/);
  assert.match(promptHookSource, /source_prompt/);
  assert.doesNotMatch(promptHookSource, /\[Evidence nudge\]/);
  assert.doesNotMatch(promptHookSource, /additionalContext/);
  // The vault-local block carries vault facts only; generic workflow stays in
  // the global skill and concepts are queryable via ipa convention.
  const agentsPrompt = await readFile(join(vault, "AGENTS.md"), "utf8");
  assert.match(agentsPrompt, /IPA CLI Harness/);
  assert.match(agentsPrompt, /grep fits exact-string lookups/);
  assert.doesNotMatch(agentsPrompt, /not Grep or Glob/);
  assert.match(agentsPrompt, /inbox `00 Inbox`/);
  assert.match(agentsPrompt, /ipa convention/);
  assert.match(agentsPrompt, /ipa <command> --help/);
  assert.match(agentsPrompt, /the Stop hook formats and lints edited notes/);
  assert.doesNotMatch(agentsPrompt, /note finalize/);
  assert.doesNotMatch(agentsPrompt, /\.agents\/skills|ipa plugin validate|formatter plan --note|ipa-triage/);
  const ruleSkill = await readFile(join(vault, ".agents", "skills", "ipa-rule", "SKILL.md"), "utf8");
  assert.match(ruleSkill, /name: ipa-rule/);
  assert.match(ruleSkill, /Use this skill whenever the user mentions IPA rules/);
  assert.match(ruleSkill, /ipa plugin validate/);
  // P4: the rule skill teaches the plugin data model and dry-run idioms.
  assert.match(ruleSkill, /read it to learn the field shapes before writing check logic/);
  assert.match(ruleSkill, /checkNote\(note, ctx\)/);
  // P5: the primary idiom is checkNote + the graph helpers, not a manual filter.
  assert.match(ruleSkill, /ctx\.childCount\(note\)/);
  assert.match(ruleSkill, /ctx\.backlinkCount\(note\)/);
  assert.match(ruleSkill, /pointing at it through `ref`/);
  assert.match(ruleSkill, /`checkVault\(ctx\)` \/ `scope: "vault"`/);
  assert.match(ruleSkill, /exercised by `ipa validator`, not by dry-run/);
  assert.match(ruleSkill, /ipa plugin list/);
  assert.match(ruleSkill, /ipa plugin doctor/);
  assert.match(ruleSkill, /A fix must settle .*`ipa plugin doctor` warns/);
  assert.doesNotMatch(ruleSkill, /there is no pointer/);
  // The verbose manual-count framing that made an agent reach for checkVault +
  // loop on dry-run must stay gone.
  assert.doesNotMatch(ruleSkill, /count `ctx\.notes`/);
  assert.doesNotMatch(ruleSkill, /which is note-scoped and requires/);
  const configSkill = await readFile(join(vault, ".agents", "skills", "ipa-config", "SKILL.md"), "utf8");
  assert.match(configSkill, /Use this skill whenever the user asks about ipa config init/);
  assert.match(configSkill, /ipa config init/);
  assert.match(configSkill, /ipa profile current/);
  assert.match(configSkill, /\.ipa\/config\.yaml/);
  // The onboarding close teaches the mapping-vs-fragment split and the hard rule.
  assert.match(configSkill, /Onboarding Close/);
  assert.match(configSkill, /CLI에 담을 칸이 있으면 config\.yaml, 없으면 fragment/);
  assert.match(configSkill, /\.ipa\/harness\/fragments\/prompt\.md/);
  assert.match(configSkill, /never rename the user's folders/);
  // Convergence nudge: propose from a quick scan, not exhaustive enumeration.
  assert.match(configSkill, /quick structural scan/);
  assert.match(configSkill, /Do not exhaustively enumerate/);
  const tuneSkill = await readFile(join(vault, ".agents", "skills", "ipa-tune", "SKILL.md"), "utf8");
  assert.match(tuneSkill, /Use this skill whenever the user wants better IPA search results/);
  assert.match(tuneSkill, /ipa tune log --limit 50/);
  assert.match(tuneSkill, /ipa tune testset list/);
  assert.match(tuneSkill, /optional `hook:evidence` component/);
  assert.match(tuneSkill, /enable logging explicitly with `IPA_SEARCH_LOG=1`/);
  assert.match(tuneSkill, /Label Confirmation Protocol/);
  assert.match(tuneSkill, /Do not run the optimizer by default/);
  assert.equal(existsSync(join(vault, ".agents", "skills", "ipa-triage", "SKILL.md")), false);
  const reviewSkill = await readFile(join(vault, ".agents", "skills", "ipa-review", "SKILL.md"), "utf8");
  assert.match(reviewSkill, /name: ipa-review/);
  assert.match(reviewSkill, /ipa review all\s+# convention, inbox, duplicates/);
  assert.match(reviewSkill, /ipa refactor ref-replace/);
  assert.match(reviewSkill, /Apply any fix without user approval/);
  // P7: phantom narrowing flags are gone; the recipe list is the real set.
  assert.doesNotMatch(reviewSkill, /--scope-ref|--filter/);
  assert.match(reviewSkill, /also supports `ref-add`, `ref-remove`, `tag-remove`, and `tag-add`/);
  assert.match(reviewSkill, /Builtin review scopes cover only generic IPA mechanics/);
  assert.match(reviewSkill, /Vault-specific checks/);
  assert.match(reviewSkill, /ipa graph "Root Note" --depth 2/);
  assert.doesNotMatch(reviewSkill, /--suggest-refactor|review\.sot|# convention, inbox, duplicates, tags/);
  const consultSkill = await readFile(join(vault, ".agents", "skills", "ipa-consult", "SKILL.md"), "utf8");
  assert.match(consultSkill, /name: ipa-consult/);
  assert.match(consultSkill, /ipa convention/);
  // Convergence nudge: convention is authoritative for concept Q&A — answer from
  // it directly, one example note at most, and do not survey the whole vault.
  assert.match(consultSkill, /authoritative source for definitional and concept questions/);
  assert.match(consultSkill, /do not survey the whole vault/);
  assert.match(consultSkill, /Friction Counseling/);
  assert.match(consultSkill, /Apply fixes, move notes, or edit config in this skill/);
  // Operating rules go through the fragment, never a hand-edited managed block.
  assert.match(consultSkill, /\.ipa\/harness\/fragments\/prompt\.md/);
  assert.match(consultSkill, /IPA_HARNESS_MANAGED/);
  const hooks = await readFile(join(home, ".codex", "hooks.json"), "utf8");
  assert.match(hooks, /ipa-session-env\.mjs/);
  assert.match(hooks, /SessionStart/);
  assert.doesNotMatch(hooks, /ipa-inbox-guard\.mjs|PreToolUse/);
  assert.match(hooks, /ipa-prompt-evidence\.mjs/);
  assert.match(hooks, /ipa-md-write-nudge\.mjs/);
  assert.match(hooks, /ipa-formatter-gate\.mjs/);
  assert.match(hooks, /ipa-vault-ref-nudge\.mjs/);
  assert.match(hooks, /Stop/);
  const promptCwd = join(home, "workspace");
  const promptNudge = spawnSync(process.execPath, [promptHook], {
    input: JSON.stringify({
      cwd: promptCwd,
      prompt: "/Users/mac/Downloads/sales_graph\\ \\(1\\).mmd /Users/mac/Downloads/sales_graph_mapping\\ \\(1\\).yaml"
    }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(promptNudge.status, 0);
  // The recorder must stay silent: no per-turn context injection (removed
  // after the 2026-07 A/B benchmark), only the tune-log side effects below.
  assert.equal(promptNudge.stdout.trim(), "");
  const promptLog = await tuneLog(vault);
  assert.equal(promptLog.count, 1);
  assert.equal(promptLog.events[0].event_type, "prompt");
  assert.equal(promptLog.events[0].agent, "codex");
  assert.ok(promptLog.events[0].event_id.startsWith("prompt_"));
  assert.equal(promptLog.events[0].turn_id, promptLog.events[0].event_id);
  assert.equal(promptLog.events[0].source_prompt, promptLog.events[0].prompt);
  assert.equal(promptLog.events[0].generated_query, null);
  assert.equal(promptLog.events[0].cwd, promptCwd);
  assert.match(promptLog.events[0].prompt, /sales_graph/);
  const currentPrompt = JSON.parse(await readFile(join(vault, ".ipa", "tune", "logs", "current-prompt.json"), "utf8"));
  assert.equal(currentPrompt.event_id, promptLog.events[0].event_id);
  assert.equal(currentPrompt.ttl_seconds, 1800);
  const promptCwdKey = createHash("sha256").update(promptCwd).digest("hex").slice(0, 16);
  const scopedPrompt = JSON.parse(await readFile(join(vault, ".ipa", "tune", "logs", `current-prompt-${promptCwdKey}.json`), "utf8"));
  assert.equal(scopedPrompt.event_id, promptLog.events[0].event_id);
  const nudge = spawnSync(process.execPath, [join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs")], {
    input: JSON.stringify({ tool_name: "Edit", tool_input: { file_path: join(vault, "00 Inbox", "Alpha.md") } }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(nudge.status, 0);
  assert.equal(nudge.stdout.trim(), "", "raw edit tracking must not inject a nudge");
  const pendingPath = join(vault, ".ipa", "harness", "formatter-pending.json");
  assert.match(await readFile(pendingPath, "utf8"), /Alpha/);

  await writeFile(
    join(vault, "00 Inbox", "Needs Format.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: [format]\n---\n# Needs Format\n\nBody\n`,
    "utf8"
  );
  const needsFormatNudge = spawnSync(process.execPath, [join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs")], {
    input: JSON.stringify({ tool_name: "Edit", tool_input: { file_path: join(vault, "00 Inbox", "Needs Format.md") } }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(needsFormatNudge.status, 0);
  // The Stop gate formats edited notes itself; formatter patches never block.
  const formatterGate = join(home, ".codex", "hooks", "ipa-formatter-gate.mjs");
  const lintedGate = spawnSync(process.execPath, [formatterGate], {
    input: "{}",
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(lintedGate.status, 0, lintedGate.stderr);
  assert.doesNotMatch(await readFile(join(vault, "00 Inbox", "Needs Format.md"), "utf8"), /date_modified: 2026-06-23T/);
  assert.equal(existsSync(pendingPath), false);

  // Nothing pending and only _example-* gate scaffolds: the hook must not spawn
  // the CLI at all (with an ipa that always fails, a spawn would block).
  assert.ok(existsSync(join(vault, ".ipa", "plugins", "gates")));
  const failShim = await mkdtemp(join(tmpdir(), "ipa-fail-shim-"));
  await writeFile(join(failShim, "ipa"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const idleGate = spawnSync(process.execPath, [formatterGate], {
    input: "{}",
    env: { ...hookEnv, PATH: `${failShim}:${process.env.PATH}` },
    encoding: "utf8"
  });
  assert.equal(idleGate.status, 0, idleGate.stderr);

  // Session-scoped gating: pending notes from another session must not block.
  await writeFile(
    join(vault, "00 Inbox", "Needs Format.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: [format]\n---\n# Needs Format\n\nBody\n`,
    "utf8"
  );
  const sessionNudge = spawnSync(process.execPath, [join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs")], {
    input: JSON.stringify({
      session_id: "sess-a",
      tool_name: "Edit",
      tool_input: { file_path: join(vault, "00 Inbox", "Needs Format.md") }
    }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(sessionNudge.status, 0);
  const pendingWithSession = JSON.parse(await readFile(pendingPath, "utf8"));
  assert.equal(pendingWithSession.notes[0].session_id, "sess-a");
  const otherSessionGate = spawnSync(process.execPath, [formatterGate], {
    input: JSON.stringify({ session_id: "sess-b" }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(otherSessionGate.status, 0);
  assert.equal(existsSync(pendingPath), true);
  assert.match(await readFile(join(vault, "00 Inbox", "Needs Format.md"), "utf8"), /date_modified: 2026-06-23T/, "another session's edit must not be linted");
  // A tracked note deleted after its edit must not stop the rest from linting.
  await writeFile(join(vault, "00 Inbox", "Gone.md"), "# Gone\n", "utf8");
  spawnSync(process.execPath, [join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs")], {
    input: JSON.stringify({ session_id: "sess-a", tool_name: "Write", tool_input: { file_path: join(vault, "00 Inbox", "Gone.md") } }),
    env: hookEnv,
    encoding: "utf8"
  });
  await rm(join(vault, "00 Inbox", "Gone.md"));
  const sameSessionGate = spawnSync(process.execPath, [formatterGate], {
    input: JSON.stringify({ session_id: "sess-a" }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(sameSessionGate.status, 0, sameSessionGate.stderr);
  assert.doesNotMatch(await readFile(join(vault, "00 Inbox", "Needs Format.md"), "utf8"), /date_modified: 2026-06-23T/);
  assert.equal(existsSync(pendingPath), false);

  // A validator error blocks once; the linted entry leaves the ledger, so an
  // error the agent cannot fix never locks the session.
  await writeFile(
    join(vault, "00 Inbox", "Bad Type.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\ntype: bogus\nref: ["[[🔖 Topic Index]]"]\ntags: []\n---\n# Bad Type\n\nBody\n`,
    "utf8"
  );
  spawnSync(process.execPath, [join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs")], {
    input: JSON.stringify({ session_id: "sess-c", tool_name: "Write", tool_input: { file_path: join(vault, "00 Inbox", "Bad Type.md") } }),
    env: hookEnv,
    encoding: "utf8"
  });
  const errorGate = spawnSync(process.execPath, [formatterGate], {
    input: JSON.stringify({ session_id: "sess-c" }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(errorGate.status, 2);
  assert.match(errorGate.stderr, /Stop lint found 1 validator error/);
  assert.match(errorGate.stderr, /Bad Type: ipa\.frontmatter\.invalid_type/);
  const errorGatePayload = JSON.parse(errorGate.stdout);
  assert.deepEqual(Object.keys(errorGatePayload).sort(), ["decision", "reason"]);
  assert.equal(errorGatePayload.decision, "block");
  const errorGateRetry = spawnSync(process.execPath, [formatterGate], {
    input: JSON.stringify({ session_id: "sess-c" }),
    env: hookEnv,
    encoding: "utf8"
  });
  assert.equal(errorGateRetry.status, 0, errorGateRetry.stderr);

  const claudeInstall = await harnessInstall(vault, "claude", options);
  assert.equal(claudeInstall.installed, true);
  assert.ok(claudeInstall.files.includes(".claude/skills/ipa-rule/SKILL.md"));
  assert.ok(claudeInstall.files.includes(".claude/skills/ipa-config/SKILL.md"));
  assert.ok(claudeInstall.files.includes(".claude/skills/ipa-tune/SKILL.md"));
  assert.match(await readFile(join(home, ".claude", "skills", "ipa", "SKILL.md"), "utf8"), /IPA CLI Skill/);
  assert.match(await readFile(join(vault, "AGENTS.md"), "utf8"), /IPA CLI Harness/);
  const claudeTuneSkill = await readFile(join(vault, ".claude", "skills", "ipa-tune", "SKILL.md"), "utf8");
  assert.match(claudeTuneSkill, /name: ipa-tune/);
  assert.match(claudeTuneSkill, /Label Confirmation Protocol/);

  const uninstall = await harnessUninstall(vault, "codex", options);
  assert.equal(uninstall.installed, false);
  assert.ok(uninstall.removed.includes(".agents/skills/ipa-rule/SKILL.md"));
  await harnessUninstall(vault, "claude", options);
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);
});

test("harness install registers home-relative ~ hook paths and migrates legacy/duplicate/other-machine entries", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const settingsPath = join(home, ".claude", "settings.json");

  // Pre-seed settings.json the way a synced/multi-machine setup would look:
  // a legacy absolute path for THIS machine, an other-machine absolute path,
  // a duplicate, plus unrelated non-IPA hooks that must survive.
  await mkdir(dirname(settingsPath), { recursive: true });
  await writeFile(settingsPath, JSON.stringify({
    hooks: {
      UserPromptSubmit: [
        { hooks: [{ type: "command", command: `node '${join(home, ".claude", "hooks", "ipa-user-prompt-nudge.mjs")}'` }] },
        { hooks: [{ type: "command", command: "node '/Users/other-machine/.claude/hooks/ipa-user-prompt-nudge.mjs'" }] },
        { hooks: [{ type: "command", command: "~/.claude/hooks/companion-nudge.sh" }] }
      ],
      PostToolUse: [
        { matcher: "Edit|Write", hooks: [{ type: "command", command: "~/.claude/hooks/ruff-lint.sh" }] }
      ]
    }
  }, null, 2) + "\n", "utf8");

  await harnessInstall(vault, "claude", options);
  const config = JSON.parse(await readFile(settingsPath, "utf8"));
  const commandsOf = (cfg) => Object.values(cfg.hooks ?? {})
    .flatMap((groups) => groups.flatMap((g) => (g.hooks ?? []).map((h) => h.command)));
  const allCommands = commandsOf(config);
  const ipaCommands = allCommands.filter((c) => /ipa-[a-z-]+\.mjs/.test(c));

  // Every IPA hook is a home-relative ~ path; no absolute or other-machine path remains.
  assert.equal(ipaCommands.length, 3, "lean default registers only session, raw-edit ledger, and Stop lint hooks");
  for (const command of ipaCommands) {
    assert.match(command, /^node ~\/\.claude\/hooks\/ipa-[a-z-]+\.mjs$/, `expected ~ path, got: ${command}`);
  }
  assert.ok(!ipaCommands.some((c) => c.includes(home)), "absolute home path should be migrated away");
  assert.ok(!ipaCommands.some((c) => c.includes("other-machine")), "other-machine path should be migrated away");

  // Legacy nudge entries are cleaned without adding a default prompt recorder.
  const promptIpa = (config.hooks.UserPromptSubmit ?? [])
    .flatMap((g) => g.hooks).filter((h) => h.command.includes("ipa-prompt-evidence.mjs"));
  assert.equal(promptIpa.length, 0);

  // Unrelated non-IPA hooks are preserved.
  assert.ok(allCommands.includes("~/.claude/hooks/companion-nudge.sh"));
  assert.ok(allCommands.includes("~/.claude/hooks/ruff-lint.sh"));

  // Uninstall removes every IPA hook but leaves non-IPA hooks intact.
  await harnessUninstall(vault, "claude", options);
  const afterCommands = commandsOf(JSON.parse(await readFile(settingsPath, "utf8")));
  assert.ok(!afterCommands.some((c) => /ipa-[a-z-]+\.mjs/.test(c)), "all IPA hooks removed on uninstall");
  assert.ok(afterCommands.includes("~/.claude/hooks/companion-nudge.sh"), "non-IPA hooks survive uninstall");
});

test("hook scripts resolve the vault path via homedir() with profile fallback instead of a hard-coded absolute path", async () => {
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const vault = join(home, "notes", "vault");
  await mkdir(join(vault, ".ipa"), { recursive: true });
  await mkdir(join(vault, "00 Inbox"), { recursive: true });
  await writeFile(join(vault, ".ipa", "config.yaml"), "folders:\n  inbox: \"00 Inbox\"\n", "utf8");
  await harnessInstall(vault, "claude", {
    homeDir: home,
    components: { with: ["hook:evidence", "hook:call-counter", "hook:vault-ref"] }
  });

  const scripts = ["ipa-prompt-evidence.mjs", "ipa-md-write-nudge.mjs", "ipa-call-counter.mjs", "ipa-formatter-gate.mjs", "ipa-vault-ref-nudge.mjs"];
  for (const name of scripts) {
    const src = await readFile(join(home, ".claude", "hooks", name), "utf8");
    assert.ok(!src.includes(`const vaultPath = "${vault}"`), `${name} must not hard-code the absolute vault path`);
    assert.match(src, /spawnSync\("ipa", \["config", "show", "--json"\]/, `${name} resolves vault via ipa global config first`);
    assert.match(src, /return join\(homedir\(\), "notes\/vault"\)/, `${name} uses a homedir()-relative fallback`);
    assert.match(src, /import \{ homedir \} from "node:os"/, `${name} imports homedir`);
  }

  // session-env hook carries no vault path and must stay untouched.
  const sessionEnv = await readFile(join(home, ".claude", "hooks", "ipa-session-env.mjs"), "utf8");
  assert.doesNotMatch(sessionEnv, /const vaultPath =/);
});

test("harness install opencode creates OpenCode-native managed artifacts and uninstall removes them", async () => {
  // Given: a fixture vault and an isolated home directory.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const opencodeHome = join(home, ".config", "opencode");

  // Given: no opencode target is installed yet.
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);

  // When: full default install for the opencode target.
  const install = await harnessInstall(vault, "opencode", options);

  // Then: install succeeds and reports OpenCode-native managed artifacts.
  assert.equal(install.installed, true);

  // Then: focused local skills and the authoring scaffold stay opt-in.
  assert.equal(install.files.some((path) => path.includes(".opencode/skills/ipa-")), false);
  assert.deepEqual(install.plugin_init.created, []);

  // Then: harness manifest and index exist.
  assert.ok(install.files.includes(".ipa/harness/opencode/manifest.json"));
  assert.ok(install.files.includes(".ipa/harness/manifest.json"));

  // Then: global OpenCode artifacts are written to ~/.config/opencode.
  assert.ok(install.global_files.some((file) => file.endsWith(".config/opencode/AGENTS.md")));
  assert.ok(install.global_files.some((file) => file.endsWith(".config/opencode/skills/ipa/SKILL.md")));
  assert.ok(install.global_files.some((file) => file.endsWith(".config/opencode/plugins/ipa-harness.js")));

  // Then: exact OpenCode global paths exist on disk.
  assert.ok(existsSync(join(opencodeHome, "AGENTS.md")));
  assert.ok(existsSync(join(opencodeHome, "skills", "ipa", "SKILL.md")));
  assert.ok(existsSync(join(opencodeHome, "plugins", "ipa-harness.js")));

  // Then: vault-local AGENTS.md prompt block is present.
  assert.ok(install.files.includes("AGENTS.md"));
  const agentsPrompt = await readFile(join(vault, "AGENTS.md"), "utf8");
  assert.match(agentsPrompt, /IPA CLI Harness/);

  assert.equal(existsSync(join(vault, ".opencode", "skills", "ipa-rule", "SKILL.md")), false);

  // Then: harness manifests exist on disk.
  assert.ok(existsSync(join(vault, ".ipa", "harness", "opencode", "manifest.json")));
  assert.ok(existsSync(join(vault, ".ipa", "harness", "manifest.json")));

  // Then: the global OpenCode skill has explicit, pointer-sized guidance.
  const skill = await readFile(join(opencodeHome, "skills", "ipa", "SKILL.md"), "utf8");
  assert.ok(skill.startsWith("---\nname: ipa\n"), "skill YAML frontmatter must be first");
  assert.match(skill, /Do not proactively search the vault/);
  assert.match(skill, /Create and edit vault Markdown directly/);

  // Then: the global OpenCode AGENTS.md prompt keeps explicit recall.
  const globalPrompt = await readFile(join(opencodeHome, "AGENTS.md"), "utf8");
  assert.match(globalPrompt, /Use IPA only when the user explicitly asks/);

  // Then: the OpenCode plugin file is valid JavaScript with the harness marker.
  const pluginSource = await readFile(join(opencodeHome, "plugins", "ipa-harness.js"), "utf8");
  assert.match(pluginSource, /IPA_HARNESS_MANAGED/);

  // Then: status reports opencode as installed.
  const status = await harnessStatus(vault, options);
  assert.deepEqual(status.installed, ["opencode"]);

  // Then: the per-target manifest records default install components.
  // hook:evidence is opt-in (--with hook:evidence) and must not be part of
  // the default set (2026-07 A/B benchmark: no behavioral benefit).
  const manifest = JSON.parse(await readFile(join(vault, ".ipa", "harness", "opencode", "manifest.json"), "utf8"));
  assert.equal(manifest.target, "opencode");
  assert.equal(manifest.version, 2);
  assert.equal(manifest.selection_mode, "default");
  assert.ok(Array.isArray(manifest.components), "manifest must declare components for default full install");
  assert.ok(!manifest.components.includes("hook:evidence"), "evidence remains opt-in");
  assert.ok(!manifest.components.includes("local-skills"), "focused skills remain opt-in");
  assert.ok(manifest.components.includes("skill"), "default full install must include skill");
  assert.ok(manifest.components.includes("prompt"), "default full install must include prompt");
  assert.ok(manifest.components.includes("opencode-plugin"), "default full install must include opencode-plugin");

  // Then: doctor reports ok for the full install.
  assert.equal((await harnessDoctor(vault, options)).status, "ok");

  // When: uninstall the opencode target.
  const uninstall = await harnessUninstall(vault, "opencode", options);

  // Then: uninstall succeeds and removes managed OpenCode artifacts.
  assert.equal(uninstall.installed, false);
  assert.ok(uninstall.removed.includes(".ipa/harness/opencode"));

  // Then: global OpenCode managed artifacts are removed.
  assert.ok(uninstall.global_removed.some((file) => file.endsWith(".config/opencode/AGENTS.md")));
  assert.ok(uninstall.global_removed.some((file) => file.endsWith(".config/opencode/skills/ipa/SKILL.md")));
  assert.ok(uninstall.global_removed.some((file) => file.endsWith(".config/opencode/plugins/ipa-harness.js")));

  // Then: vault-local .opencode/skills files are gone.
  assert.equal(existsSync(join(vault, ".opencode", "skills", "ipa-rule", "SKILL.md")), false);
  assert.equal(existsSync(join(vault, ".opencode", "skills", "ipa-config", "SKILL.md")), false);
  assert.equal(existsSync(join(vault, ".opencode", "skills", "ipa-tune", "SKILL.md")), false);

  // Then: the opencode target is no longer reported as installed.
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);
});

test("harness install with --only skill,prompt creates only selected artifacts plus required dependencies", async () => {
  // Given: a fixture vault and an isolated home directory.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["skill", "prompt"] } };
  const codexHome = join(home, ".codex");

  // Given: no target is installed yet.
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);

  // When: install codex with only skill and prompt components.
  const install = await harnessInstall(vault, "codex", options);

  // Then: install succeeds.
  assert.equal(install.installed, true);

  // Then: the global skill file is created.
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/skills/ipa/SKILL.md")));
  assert.ok(existsSync(join(codexHome, "skills", "ipa", "SKILL.md")));

  // Then: the global prompt file is created.
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/AGENTS.md")));
  assert.ok(existsSync(join(codexHome, "AGENTS.md")));

  // Then: hook scripts are NOT created because no hook components were selected.
  assert.equal(existsSync(join(codexHome, "hooks", "ipa-session-env.mjs")), false);
  assert.equal(existsSync(join(codexHome, "hooks", "ipa-inbox-guard.mjs")), false);
  assert.equal(existsSync(join(codexHome, "hooks", "ipa-prompt-evidence.mjs")), false);
  assert.equal(existsSync(join(codexHome, "hooks", "ipa-md-write-nudge.mjs")), false);
  assert.equal(existsSync(join(codexHome, "hooks", "ipa-formatter-gate.mjs")), false);

  // Then: hooks config does not contain IPA hook commands.
  const hooksConfigPath = join(codexHome, "hooks.json");
  if (existsSync(hooksConfigPath)) {
    const hooksConfig = await readFile(hooksConfigPath, "utf8");
    assert.doesNotMatch(hooksConfig, /ipa-session-env/);
    assert.doesNotMatch(hooksConfig, /ipa-inbox-guard/);
    assert.doesNotMatch(hooksConfig, /ipa-prompt-evidence/);
    assert.doesNotMatch(hooksConfig, /ipa-md-write-nudge/);
    assert.doesNotMatch(hooksConfig, /ipa-formatter-gate/);
  }

  // Then: the manifest records exactly the selected components.
  const manifest = JSON.parse(await readFile(join(vault, ".ipa", "harness", "codex", "manifest.json"), "utf8"));
  assert.ok(Array.isArray(manifest.components), "manifest must declare components");
  assert.ok(manifest.components.includes("skill"));
  assert.ok(manifest.components.includes("prompt"));
  assert.ok(!manifest.components.includes("hook:evidence"), "evidence must not be selected with only skill,prompt");
  assert.ok(!manifest.components.includes("hook:guard"), "guard must not be selected with only skill,prompt");
  assert.ok(!manifest.components.includes("hook:session-env"), "session-env must not be selected with only skill,prompt");

  // Then: status reports selected and omitted components.
  const status = await harnessStatus(vault, options);
  assert.deepEqual(status.installed, ["codex"]);
  assert.ok(status.global.codex.skill, "selected skill must be reported as present");
  assert.ok(status.global.codex.prompt, "selected prompt must be reported as present");
  assert.ok(status.components.selected.includes("skill"), "status must list skill as selected");
  assert.ok(status.components.selected.includes("prompt"), "status must list prompt as selected");
  assert.ok(status.components.omitted.includes("hook:evidence"), "status must list hook:evidence as omitted");

  // Then: doctor is ok because only selected components are required.
  assert.equal((await harnessDoctor(vault, options)).status, "ok");

  await harnessUninstall(vault, "codex", options);
});

test("harness install with --without hook:evidence keeps the lean default and omits evidence", async () => {
  // Given: a fixture vault and an isolated home directory.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { without: ["hook:evidence"] } };
  const codexHome = join(home, ".codex");

  // Given: no target is installed yet.
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);

  // When: install codex with hook:evidence excluded from the lean default.
  const install = await harnessInstall(vault, "codex", options);

  // Then: install succeeds.
  assert.equal(install.installed, true);

  // Then: lean-default artifacts are present.
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/skills/ipa/SKILL.md")));
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/AGENTS.md")));
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-session-env.mjs")));
  assert.ok(!install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-inbox-guard.mjs")));
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-md-write-nudge.mjs")));
  assert.ok(install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-formatter-gate.mjs")));

  // Then: the evidence hook script is NOT created.
  assert.equal(existsSync(join(codexHome, "hooks", "ipa-prompt-evidence.mjs")), false);
  assert.ok(!install.global_files.some((file) => file.endsWith(".codex/hooks/ipa-prompt-evidence.mjs")));

  // Then: hooks config does not register the evidence hook.
  const hooksConfig = JSON.parse(await readFile(join(codexHome, "hooks.json"), "utf8"));
  const allCommands = Object.values(hooksConfig.hooks ?? {})
    .flatMap((groups) => groups.flatMap((g) => (g.hooks ?? []).map((h) => h.command)));
  assert.ok(!allCommands.some((c) => /ipa-prompt-evidence\.mjs/.test(c)), "evidence hook must not be registered");
  assert.ok(allCommands.some((c) => /ipa-session-env\.mjs/.test(c)), "session-env hook must remain");
  assert.ok(allCommands.some((c) => /ipa-formatter-gate\.mjs/.test(c)), "Stop lint hook must remain");

  // Then: the manifest records hook:evidence as omitted and lean-default components as selected.
  const manifest = JSON.parse(await readFile(join(vault, ".ipa", "harness", "codex", "manifest.json"), "utf8"));
  assert.ok(Array.isArray(manifest.components));
  assert.ok(!manifest.components.includes("hook:evidence"), "evidence must be omitted");
  assert.ok(manifest.components.includes("skill"), "skill must remain in the lean default");
  assert.ok(manifest.components.includes("hook:formatter-gate"), "Stop lint must remain in the lean default");
  assert.ok(manifest.components.includes("hook:session-env"), "session-env must remain");

  // Then: status reports hook:evidence as omitted.
  const status = await harnessStatus(vault, options);
  assert.ok(status.components.omitted.includes("hook:evidence"), "status must list hook:evidence as omitted");
  assert.ok(status.components.selected.includes("skill"), "skill must still be selected");

  // Then: doctor is ok because evidence was intentionally omitted.
  assert.equal((await harnessDoctor(vault, options)).status, "ok");

  await harnessUninstall(vault, "codex", options);
});

test("harness install/update preserve user-owned forks whose harness marker was stripped", async () => {
  // Given: a claude harness install, then the user forks one vault-local skill
  // and one global hook script by stripping the IPA_HARNESS_MANAGED marker.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["local-skills"] } };
  await harnessInstall(vault, "claude", options);

  const forkOf = (managed) =>
    managed.split("\n").filter((line) => !line.includes("IPA_HARNESS_MANAGED")).join("\n")
      + "\n<!-- vault-specific fork -->\n";
  const localSkillPath = join(vault, ".claude", "skills", "ipa-rule", "SKILL.md");
  const forkedSkill = forkOf(await readFile(localSkillPath, "utf8"));
  await writeFile(localSkillPath, forkedSkill, "utf8");
  const forkedHookPath = join(home, ".claude", "hooks", "ipa-formatter-gate.mjs");
  const forkedHook = forkOf(await readFile(forkedHookPath, "utf8"));
  await writeFile(forkedHookPath, forkedHook, "utf8");

  // When: harness update runs (uninstall + reinstall).
  const update = await harnessUpdate(vault, "claude", options);

  // Then: both forks survive byte-for-byte, are reported as skipped, and no
  // .bak backup is dropped next to them.
  assert.equal(await readFile(localSkillPath, "utf8"), forkedSkill, "user-owned vault-local skill must survive update");
  assert.equal(await readFile(forkedHookPath, "utf8"), forkedHook, "user-owned hook script must survive update");
  assert.ok(update.skipped_user_owned.includes(".claude/skills/ipa-rule/SKILL.md"), "vault-local fork must be reported as skipped");
  assert.ok(update.skipped_user_owned.some((path) => path.endsWith("ipa-formatter-gate.mjs")), "global fork must be reported as skipped");
  const skillDir = await readdir(dirname(localSkillPath));
  const hooksDir = await readdir(dirname(forkedHookPath));
  assert.ok(![...skillDir, ...hooksDir].some((name) => name.includes(".bak")), "user-owned files must not leave .bak backups");

  // Then: doctor treats the forks as user-owned, not missing or outdated.
  const doctor = await harnessDoctor(vault, options);
  const codes = (doctor.issues ?? []).map((issue) => issue.code);
  assert.ok(!codes.includes("harness.local_skill_missing"), "forked vault-local skill must not be flagged missing");
  assert.ok(!codes.includes("harness.global_formatter-gate_hook_missing"), "forked hook must not be flagged missing");
  assert.ok(!codes.includes("harness.component_outdated"), "forks must not be flagged outdated");

  // Then: the forked hook still gets a registration check — deleting its
  // hooks-config entry is a real problem even for user-owned scripts.
  const settingsPath = join(home, ".claude", "settings.json");
  const settings = JSON.parse(await readFile(settingsPath, "utf8"));
  settings.hooks.Stop = (settings.hooks.Stop ?? []).filter((group) =>
    !(group.hooks ?? []).some((hook) => hook.command.includes("ipa-formatter-gate.mjs")));
  await writeFile(settingsPath, JSON.stringify(settings, null, 2), "utf8");
  const unregistered = await harnessDoctor(vault, options);
  assert.ok(
    (unregistered.issues ?? []).some((issue) => issue.code === "harness.global_formatter-gate_hook_unregistered"),
    "user-owned hook without a hooks-config entry must still be flagged as unregistered"
  );

  // Then: status lists the forked components as user-owned.
  const status = await harnessStatus(vault, options);
  assert.ok(status.global.claude.user_owned_components.includes("local-skills"));
  assert.ok(status.global.claude.user_owned_components.includes("hook:formatter-gate"));

  await harnessUninstall(vault, "claude", options);

  // Then: uninstall also leaves user-owned forks in place.
  assert.equal(await readFile(localSkillPath, "utf8"), forkedSkill, "user-owned vault-local skill must survive uninstall");
  assert.equal(await readFile(forkedHookPath, "utf8"), forkedHook, "user-owned hook script must survive uninstall");
});

test("harness install prunes retired managed skills and preserves user-owned forks", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const managed = join(vault, ".agents", "skills", "ipa-triage", "SKILL.md");
  const userOwned = join(vault, ".claude", "skills", "ipa-triage", "SKILL.md");
  await mkdir(dirname(managed), { recursive: true });
  await mkdir(dirname(userOwned), { recursive: true });
  await writeFile(managed, "<!-- IPA_HARNESS_MANAGED -->\nretired managed skill\n", "utf8");
  await writeFile(userOwned, "user-owned triage fork\n", "utf8");

  const codex = await harnessInstall(vault, "codex", { homeDir: home });
  assert.equal(existsSync(managed), false, "retired managed skill must be removed");
  assert.ok(codex.removed_stale.includes(".agents/skills/ipa-triage/SKILL.md"));

  const futureRetired = join(vault, ".agents", "skills", "ipa-retired", "SKILL.md");
  const manifestPath = join(vault, ".ipa", "harness", "codex", "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.local_skills.skills.push("ipa-retired");
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  await mkdir(dirname(futureRetired), { recursive: true });
  await writeFile(futureRetired, "<!-- IPA_HARNESS_MANAGED -->\nfuture retired skill\n", "utf8");

  const reinstall = await harnessInstall(vault, "codex", { homeDir: home });
  assert.equal(existsSync(futureRetired), false, "a retired skill recorded by the previous manifest must be removed");
  assert.ok(reinstall.removed_stale.includes(".agents/skills/ipa-retired/SKILL.md"));

  await harnessInstall(vault, "claude", { homeDir: home });
  assert.equal(await readFile(userOwned, "utf8"), "user-owned triage fork\n");
});

test("claude harness install registers a Bash(ipa *) permission rule idempotently and preserves other settings", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const settingsPath = join(home, ".claude", "settings.json");

  // Pre-seed a user-owned settings.json with an unrelated permission and a
  // pre-existing non-IPA hook that must both survive the install.
  await mkdir(dirname(settingsPath), { recursive: true });
  await writeFile(settingsPath, JSON.stringify({
    permissions: { allow: ["Bash(git *)"], deny: ["Bash(rm *)"] },
    hooks: {
      PostToolUse: [{ matcher: "Edit|Write", hooks: [{ type: "command", command: "~/.claude/hooks/ruff-lint.sh" }] }]
    },
    someOtherKey: { keep: true }
  }, null, 2) + "\n", "utf8");

  await harnessInstall(vault, "claude", options);
  let settings = JSON.parse(await readFile(settingsPath, "utf8"));
  assert.ok(settings.permissions.allow.includes("Bash(ipa *)"), "install adds the ipa allow rule");
  assert.ok(settings.permissions.allow.includes("Bash(git *)"), "pre-existing allow rules survive");
  assert.deepEqual(settings.permissions.deny, ["Bash(rm *)"], "unrelated permission keys survive");
  assert.deepEqual(settings.someOtherKey, { keep: true }, "unrelated top-level keys survive");
  const ruffPresent = (settings.hooks.PostToolUse ?? [])
    .some((group) => (group.hooks ?? []).some((hook) => hook.command === "~/.claude/hooks/ruff-lint.sh"));
  assert.ok(ruffPresent, "pre-existing non-IPA hooks survive");

  // Second install is idempotent: the rule is present exactly once.
  await harnessInstall(vault, "claude", options);
  settings = JSON.parse(await readFile(settingsPath, "utf8"));
  assert.equal(settings.permissions.allow.filter((rule) => rule === "Bash(ipa *)").length, 1, "no duplicate rule on re-install");

  // status/doctor see the rule; the permissions component reads present.
  const status = await harnessStatus(vault, options);
  assert.equal(status.global.claude.permission_rule, true);
  assert.ok(status.global.claude.selected_components.includes("permissions"));
  assert.equal(status.global.claude.components.permissions, true);
  const doctor = await harnessDoctor(vault, options);
  assert.ok(!(doctor.issues ?? []).some((issue) => issue.code === "harness.permission_rule_missing"));

  // Uninstall removes only our rule and prunes nothing else.
  await harnessUninstall(vault, "claude", options);
  settings = JSON.parse(await readFile(settingsPath, "utf8"));
  assert.ok(!settings.permissions.allow.includes("Bash(ipa *)"), "uninstall drops the ipa allow rule");
  assert.ok(settings.permissions.allow.includes("Bash(git *)"), "uninstall keeps other allow rules");
  assert.deepEqual(settings.permissions.deny, ["Bash(rm *)"], "uninstall keeps unrelated permission keys");
  assert.deepEqual(settings.someOtherKey, { keep: true }, "uninstall keeps unrelated top-level keys");
});

test("claude harness install creates settings.json when missing and codex/opencode ignore the permissions component", async () => {
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };

  // No settings.json yet: install creates a minimal valid file with the rule.
  const claudeVault = await fixtureVault();
  await harnessInstall(claudeVault, "claude", options);
  const settings = JSON.parse(await readFile(join(home, ".claude", "settings.json"), "utf8"));
  assert.ok(settings.permissions.allow.includes("Bash(ipa *)"));

  // permissions is a claude-only component: codex never selects it, so its
  // hooks.json carries no permission block and status/doctor stay silent.
  const codexVault = await fixtureVault();
  await harnessInstall(codexVault, "codex", options);
  const codexStatus = await harnessStatus(codexVault, options);
  assert.ok(!codexStatus.global.codex.selected_components.includes("permissions"));
  assert.equal(codexStatus.global.codex.components.permissions, false);
  const codexDoctor = await harnessDoctor(codexVault, options);
  assert.ok(!(codexDoctor.issues ?? []).some((issue) => issue.code === "harness.permission_rule_missing"));

  await harnessUninstall(claudeVault, "claude", options);
  await harnessUninstall(codexVault, "codex", options);
});

test("claude harness install never clobbers an unparseable settings.json", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const settingsPath = join(home, ".claude", "settings.json");
  await mkdir(dirname(settingsPath), { recursive: true });
  const garbage = "{ not json at all";
  await writeFile(settingsPath, garbage, "utf8");

  const install = await harnessInstall(vault, "claude", options);

  // File is left byte-for-byte untouched and reported as skipped.
  assert.equal(await readFile(settingsPath, "utf8"), garbage, "unparseable settings file must not be clobbered");
  assert.ok(install.skipped_user_owned.includes(settingsPath), "the skipped settings file is reported");
  // Other, file-based components still install.
  assert.ok(existsSync(join(home, ".claude", "skills", "ipa", "SKILL.md")), "file components install despite the skip");
  assert.match(await readFile(join(vault, "AGENTS.md"), "utf8"), /IPA CLI Harness/);

  await harnessUninstall(vault, "claude", options);
});

test("claude harness update auto-joins the permissions default for legacy manifests and honors omitted_components", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const settingsPath = join(home, ".claude", "settings.json");

  // Legacy install: a target manifest that predates the permissions component.
  await harnessInstall(vault, "claude", { ...options, components: { without: ["permissions"] } });
  let settings = JSON.parse(await readFile(settingsPath, "utf8"));
  assert.ok(!(settings.permissions?.allow ?? []).includes("Bash(ipa *)"), "explicitly-omitted install carries no rule");

  // Simulate an older manifest that never knew about permissions (neither
  // selected nor omitted): update auto-joins it as a new default component.
  const manifestPath = join(vault, ".ipa", "harness", "claude", "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.components = manifest.components.filter((component) => component !== "permissions");
  manifest.omitted_components = (manifest.omitted_components ?? []).filter((component) => component !== "permissions");
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  const update = await harnessUpdate(vault, "claude", options);
  assert.ok(update.components.includes("permissions"), "permissions auto-joins on update");
  assert.ok(update.components_added.includes("permissions"), "permissions reported as newly added");
  settings = JSON.parse(await readFile(settingsPath, "utf8"));
  assert.ok(settings.permissions.allow.includes("Bash(ipa *)"), "update registers the auto-joined rule");

  await harnessUninstall(vault, "claude", options);

  // Deliberate omission survives update: a manifest that records permissions
  // under omitted_components keeps it out.
  await harnessInstall(vault, "claude", { ...options, components: { without: ["permissions"] } });
  const omitManifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.ok(omitManifest.omitted_components.includes("permissions"), "omission is recorded in the manifest");
  const omittedUpdate = await harnessUpdate(vault, "claude", options);
  assert.ok(!omittedUpdate.components.includes("permissions"), "recorded omission keeps permissions out on update");
  settings = JSON.parse(await readFile(settingsPath, "utf8"));
  assert.ok(!(settings.permissions?.allow ?? []).includes("Bash(ipa *)"), "omitted permissions leaves no rule after update");

  const doctor = await harnessDoctor(vault, options);
  assert.ok(!(doctor.issues ?? []).some((issue) => issue.code === "harness.permission_rule_missing"), "doctor stays silent when permissions is omitted");

  await harnessUninstall(vault, "claude", options);
});

test("claude shares the vault AGENTS.md: update moves a legacy CLAUDE.md block, uninstall keeps a block another target uses", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const agents = join(vault, "AGENTS.md");
  await harnessInstall(vault, "claude", options);
  const block = await readFile(agents, "utf8");
  assert.match(block, /IPA CLI Harness/);

  // An install from CLI 0.5.4 or older kept the block in CLAUDE.md and recorded that file.
  const indexPath = join(vault, ".ipa", "harness", "manifest.json");
  const index = JSON.parse(await readFile(indexPath, "utf8"));
  index.targets.claude.local_prompt = "CLAUDE.md";
  await writeFile(indexPath, JSON.stringify(index, null, 2) + "\n", "utf8");
  await rm(agents);
  await writeFile(join(vault, "CLAUDE.md"), block, "utf8");

  await harnessUpdate(vault, "claude", options);
  assert.equal(existsSync(join(vault, "CLAUDE.md")), false, "a CLAUDE.md that held only the block is removed, so Claude Code reads AGENTS.md");
  assert.match(await readFile(agents, "utf8"), /IPA CLI Harness/);

  // Removing codex keeps the block that claude still reads from the same file.
  await harnessInstall(vault, "codex", options);
  await harnessUninstall(vault, "codex", options);
  assert.match(await readFile(agents, "utf8"), /IPA CLI Harness/);

  await harnessUninstall(vault, "claude", options);
  assert.equal(existsSync(agents), false, "the last target removes the block and the file it alone held");
});

test("claude harness doctor flags a missing permission rule when the component is selected", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const settingsPath = join(home, ".claude", "settings.json");
  await harnessInstall(vault, "claude", options);

  // Clean install: doctor is silent about the permission rule.
  let doctor = await harnessDoctor(vault, options);
  assert.ok(!(doctor.issues ?? []).some((issue) => issue.code === "harness.permission_rule_missing"));

  // A sync tool rewrites settings.json and drops our allow rule.
  const settings = JSON.parse(await readFile(settingsPath, "utf8"));
  settings.permissions.allow = (settings.permissions.allow ?? []).filter((rule) => rule !== "Bash(ipa *)");
  await writeFile(settingsPath, JSON.stringify(settings, null, 2) + "\n", "utf8");

  doctor = await harnessDoctor(vault, options);
  const missing = (doctor.issues ?? []).filter((issue) => issue.code === "harness.permission_rule_missing");
  assert.equal(missing.length, 1, JSON.stringify(doctor.issues));
  assert.equal(missing[0].target, "claude");
  assert.match(missing[0].message, /ipa harness update claude/);

  await harnessUninstall(vault, "claude", options);
});

test("vault fragments are inlined into managed prompt surfaces and accepted by doctor", async () => {
  // Given: vault-owned fragments for a vault-local skill, the global skill,
  // and the vault prompt block.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["local-skills"] } };
  const fragmentsDir = join(vault, ".ipa", "harness", "fragments");
  await mkdir(fragmentsDir, { recursive: true });
  await writeFile(join(fragmentsDir, "ipa-rule.md"), "회의록 화자 확인은 `ipa search \"화자 이름\"`로 먼저 검색한다.\n", "utf8");
  await writeFile(join(fragmentsDir, "skill.md"), "SoT 원칙: 프로젝트 문서가 진실의 원천이다.\n", "utf8");
  await writeFile(join(fragmentsDir, "local-prompt.md"), "이 vault의 회의록은 02 Archive/회의록 아래에 둔다.\n", "utf8");

  // When: install renders artifacts with the fragments inlined.
  await harnessInstall(vault, "claude", options);

  // Then: each surface carries its fragment under a Vault Operating Rules section.
  const localSkill = await readFile(join(vault, ".claude", "skills", "ipa-rule", "SKILL.md"), "utf8");
  assert.match(localSkill, /## Vault Operating Rules/);
  assert.match(localSkill, /회의록 화자 확인/);
  const globalSkill = await readFile(join(home, ".claude", "skills", "ipa", "SKILL.md"), "utf8");
  assert.match(globalSkill, /## Vault Operating Rules/);
  assert.match(globalSkill, /SoT 원칙/);
  const localPrompt = await readFile(join(vault, "AGENTS.md"), "utf8");
  assert.match(localPrompt, /02 Archive\/회의록 아래에 둔다/);

  // Then: doctor accepts fragment-injected artifacts as up to date.
  const doctor = await harnessDoctor(vault, options);
  assert.equal(doctor.status, "ok");
  assert.ok(!(doctor.issues ?? []).some((issue) => issue.code === "harness.component_outdated"), "fragment-injected artifacts must not be flagged outdated");

  // Then: status lists the fragments.
  const status = await harnessStatus(vault, options);
  assert.deepEqual(status.fragments, ["ipa-rule", "local-prompt", "skill"]);

  // When: a fragment is edited after install, the component reads outdated
  // until harness update re-renders it — the standard operating-rules flow.
  await writeFile(join(fragmentsDir, "ipa-rule.md"), "회의록 화자 확인 규칙 v2.\n", "utf8");
  const stale = await harnessDoctor(vault, options);
  assert.ok((stale.issues ?? []).some((issue) => issue.code === "harness.component_outdated"), "edited fragment must surface as component_outdated");
  await harnessUpdate(vault, "claude", options);
  assert.match(await readFile(join(vault, ".claude", "skills", "ipa-rule", "SKILL.md"), "utf8"), /규칙 v2/);
  assert.ok(!((await harnessDoctor(vault, options)).issues ?? []).some((issue) => issue.code === "harness.component_outdated"));

  // Then: a fragment that matches no artifact is flagged (typo guard).
  await writeFile(join(fragmentsDir, "ipa-rules.md"), "오타 프래그먼트\n", "utf8");
  const unknown = await harnessDoctor(vault, options);
  assert.ok((unknown.issues ?? []).some((issue) => issue.code === "harness.fragment_unknown"), "unknown fragment names must warn");

  await harnessUninstall(vault, "claude", options);
});

test("harness prompt surfaces render field and folder names from the config mapping", async () => {
  // Given: a vault that remaps the refs field, time fields, and inbox folder.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["local-skills"] } };
  const configPath = join(vault, ".ipa", "config.yaml");
  const config = await readFile(configPath, "utf8");
  await writeFile(
    configPath,
    `${config.trimEnd()}\nmapping:\n  fields:\n    refs: link\n    tags: keywords\n    created_at: created\n    updated_at: modified\n  folders:\n    inbox: "10 Intake"\n    project: "20 Active"\n`,
    "utf8"
  );

  // When: install renders the prompt surfaces.
  await harnessInstall(vault, "claude", options);

  // Then: the lean skill renders mapped folders and time fields without a command catalog.
  const skill = await readFile(join(home, ".claude", "skills", "ipa", "SKILL.md"), "utf8");
  assert.match(skill, /Never hand-edit `created` or `modified`/);
  assert.match(skill, /10 Intake\//);
  assert.match(skill, /20 Active\//);
  assert.doesNotMatch(skill, /--field ref --add/);
  assert.doesNotMatch(skill, /date_created/);

  // Then: the review skill and convention doc use the mapped tags field.
  const reviewSkill = await readFile(join(vault, ".claude", "skills", "ipa-review", "SKILL.md"), "utf8");
  assert.match(reviewSkill, /--field keywords --add/);
  // P4: the rule skill's cross-note counting idiom renders the mapped refs field.
  const ruleSkill = await readFile(join(vault, ".claude", "skills", "ipa-rule", "SKILL.md"), "utf8");
  assert.match(ruleSkill, /pointing at it through `link`/);
  assert.doesNotMatch(ruleSkill, /pointing at it through `ref`/);
  const conventionDoc = await conventionShow(vault);
  assert.match(conventionDoc.markdown, /`keywords` — flat keyword list/);

  // Then: the config skill tells agents to re-render the harness after mapping edits.
  const configSkill = await readFile(join(vault, ".claude", "skills", "ipa-config", "SKILL.md"), "utf8");
  assert.match(configSkill, /ipa harness update <target>/);

  // Then: the consult skill teaches concepts with the mapped field names.
  const consultSkill = await readFile(join(vault, ".claude", "skills", "ipa-consult", "SKILL.md"), "utf8");
  assert.match(consultSkill, /`link` vertical, `keywords` horizontal/);

  // Then: the global skill description names the mapped folder paths so path
  // mentions ("10 Intake/노트.md") trigger the skill outside the vault.
  assert.match(skill, /10 Intake\//);

  // Then: the vault-local block carries the mapped folder names.
  const localPrompt = await readFile(join(vault, "AGENTS.md"), "utf8");
  assert.match(localPrompt, /inbox `10 Intake`/);

  assert.equal(existsSync(join(vault, ".claude", "skills", "ipa-triage", "SKILL.md")), false);

  const globalPrompt = await readFile(join(home, ".claude", "CLAUDE.md"), "utf8");
  assert.match(globalPrompt, /ipa help --all/);
  assert.match(globalPrompt, /the Stop hook formats and lints edited notes/);
  // The direct-write guidance renders the mapped inbox folder.
  assert.match(skill, /new notes normally start in `10 Intake\/`/);

  await harnessUninstall(vault, "claude", options);
});

test("harness.recall contextual opts back into private-history recall", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const configPath = join(vault, ".ipa", "config.yaml");
  const config = await readFile(configPath, "utf8");
  await writeFile(configPath, `${config.trimEnd()}\nharness:\n  recall: contextual\n`, "utf8");

  await harnessInstall(vault, "codex", { homeDir: home, components: { only: ["skill", "prompt"] } });
  const skill = await readFile(join(home, ".codex", "skills", "ipa", "SKILL.md"), "utf8");
  const prompt = await readFile(join(home, ".codex", "AGENTS.md"), "utf8");
  assert.match(skill, /private vault history may materially change planning/);
  assert.match(prompt, /private vault history could materially change planning/);
  assert.doesNotMatch(prompt, /Do not proactively scan the vault/);

  const doctor = await harnessDoctor(vault, { homeDir: home });
  assert.ok(!(doctor.issues ?? []).some((issue) => issue.code === "harness.component_outdated"));
});

test("vault-ref nudge hook points path-referencing prompts at the ipa skill from outside the vault", async () => {
  // Given: an installed harness whose vault uses the default folder mapping.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-vaultref-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["hook:vault-ref"] } };
  await harnessInstall(vault, "codex", options);
  const script = join(home, ".codex", "hooks", "ipa-vault-ref-nudge.mjs");
  assert.ok(existsSync(script), "vault-ref hook script must be installed");
  const run = (payload) => spawnSync(process.execPath, [script], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, IPA_VAULT_PATH: vault }
  });

  // Then: a vault note path mentioned from outside the vault injects the pointer.
  const outside = run({ prompt: "00 Inbox/Alpha.md 이거 보고 요약해줘", cwd: tmpdir() });
  assert.equal(outside.status, 0);
  const outsidePayload = JSON.parse(outside.stdout);
  assert.deepEqual(Object.keys(outsidePayload), ["hookSpecificOutput"]);
  assert.equal(outsidePayload.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.match(outsidePayload.hookSpecificOutput.additionalContext, /\[IPA\]/);
  assert.match(outsidePayload.hookSpecificOutput.additionalContext, /ipa view "Note Title"/);

  // Then: the same prompt inside the vault stays silent (local surfaces cover it).
  const inside = run({ prompt: "00 Inbox/Alpha.md 이거 보고 요약해줘", cwd: vault });
  assert.equal(inside.status, 0);
  assert.equal(inside.stdout.trim(), "");

  // Then: prompts without a vault path reference stay silent.
  const unrelated = run({ prompt: "git rebase랑 merge 차이 알려줘", cwd: tmpdir() });
  assert.equal(unrelated.status, 0);
  assert.equal(unrelated.stdout.trim(), "");

  await harnessUninstall(vault, "codex", options);
});

test("convention show renders concepts through the active config mapping and vault fragments", async () => {
  // Given: a vault whose config remaps the refs field and inbox folder, plus
  // one operating-rules fragment.
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  const config = await readFile(configPath, "utf8");
  await writeFile(
    configPath,
    `${config.trimEnd()}\nmapping:\n  fields:\n    refs: link\n  folders:\n    inbox: "10 Intake"\n`,
    "utf8"
  );
  const fragmentsDir = join(vault, ".ipa", "harness", "fragments");
  await mkdir(fragmentsDir, { recursive: true });
  await writeFile(join(fragmentsDir, "local-prompt.md"), "회의록은 참석자 노트를 먼저 검색한다.\n", "utf8");

  // When: convention show renders.
  const result = await conventionShow(vault);

  // Then: field/folder names come from the config, not IPA defaults.
  assert.equal(result.status, "ok");
  assert.match(result.markdown, /`link` — wikilinks to parent index\/root notes/);
  assert.match(result.markdown, /--field link --add/);
  assert.match(result.markdown, /`10 Intake` — new notes normally start here/);
  assert.doesNotMatch(result.markdown, /guard|formatter plan --note/);
  assert.doesNotMatch(result.markdown, /`ref` — wikilinks/);

  // Then: the design-intent SoT section renders with the mapped field names.
  assert.match(result.markdown, /## Design Intent/);
  assert.match(result.markdown, /`link` answers "where does this belong"/);
  assert.match(result.markdown, /only "record and retrieve"/);

  // Then: vault operating rules from fragments appear as a section.
  assert.match(result.markdown, /## Vault Operating Rules/);
  assert.match(result.markdown, /### local-prompt/);
  assert.match(result.markdown, /참석자 노트를 먼저 검색/);
  assert.deepEqual(result.fragments, ["local-prompt"]);

  // Then: without fragments the section is omitted.
  await rm(fragmentsDir, { recursive: true, force: true });
  const bare = await conventionShow(vault);
  assert.doesNotMatch(bare.markdown, /## Vault Operating Rules/);
  assert.deepEqual(bare.fragments, []);
});

test("harness install with --only hook:markdown-nudge creates the edit ledger and required opencode-plugin dependency for opencode", async () => {
  // Given: a fixture vault and an isolated home directory.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["hook:markdown-nudge"] } };
  const opencodeHome = join(home, ".config", "opencode");

  // Given: no target is installed yet.
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);

  // When: install opencode with only the edit ledger hook component.
  const install = await harnessInstall(vault, "opencode", options);

  // Then: install succeeds.
  assert.equal(install.installed, true);

  // Then: the OpenCode plugin file is created as a required dependency of hook:* for opencode.
  assert.ok(install.global_files.some((file) => file.endsWith(".config/opencode/plugins/ipa-harness.js")));
  assert.ok(existsSync(join(opencodeHome, "plugins", "ipa-harness.js")));

  // Then: the global skill is NOT created because only hook:markdown-nudge was selected.
  assert.equal(existsSync(join(opencodeHome, "skills", "ipa", "SKILL.md")), false);

  // Then: the global prompt is NOT created.
  assert.equal(existsSync(join(opencodeHome, "AGENTS.md")), false);

  // Then: the manifest records exactly hook:markdown-nudge and opencode-plugin as selected components.
  const manifest = JSON.parse(await readFile(join(vault, ".ipa", "harness", "opencode", "manifest.json"), "utf8"));
  assert.ok(Array.isArray(manifest.components));
  assert.ok(manifest.components.includes("hook:markdown-nudge"), "edit ledger must be selected");
  assert.ok(manifest.components.includes("opencode-plugin"), "opencode-plugin must be auto-selected as a dependency of hook:*");
  assert.ok(!manifest.components.includes("skill"), "skill must not be selected");
  assert.ok(!manifest.components.includes("hook:evidence"), "evidence must not be selected");
  assert.ok(!manifest.components.includes("prompt"), "prompt must not be selected");

  // Then: status reports hook:markdown-nudge as selected and skill/prompt as omitted.
  const status = await harnessStatus(vault, options);
  assert.ok(status.components.selected.includes("hook:markdown-nudge"));
  assert.ok(status.components.omitted.includes("skill"));
  assert.ok(status.components.omitted.includes("prompt"));

  // Then: doctor is ok because only the edit ledger hook is required.
  assert.equal((await harnessDoctor(vault, options)).status, "ok");

  await harnessUninstall(vault, "opencode", options);
});

test("harness install rejects unknown component before writing any managed artifacts", async () => {
  // Given: a fixture vault and an isolated home directory.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["nope"] } };

  // When: install codex with an invalid component name.
  // Then: it rejects with an error mentioning "unknown harness component".
  await assert.rejects(
    () => harnessInstall(vault, "codex", options),
    /unknown harness component/
  );

  // Then: no target manifest was written.
  assert.equal(existsSync(join(vault, ".ipa", "harness", "codex", "manifest.json")), false);
  assert.equal(existsSync(join(vault, ".ipa", "harness", "manifest.json")), false);

  // Then: no global codex artifacts were written.
  assert.equal(existsSync(join(home, ".codex")), false);

  // Then: the target is not reported as installed.
  assert.deepEqual((await harnessStatus(vault, options)).installed, []);
});

test("vault-local JS plugins run in search, validation and formatter paths", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "search"), { recursive: true });
  await mkdir(join(vault, ".ipa", "plugins", "rules"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "search", "sample.js"),
    `export async function search(query, notes) {
      if (query !== "plugin-only") return [];
      return [{ note: "Beta", score: 3, reason: { matched: "plugin" } }];
    }\n`,
    "utf8"
  );
  await writeFile(
    join(vault, ".ipa", "plugins", "rules", "sample.js"),
    `export const rules = [{
      code: "sample.alpha",
      severity: "warn",
      check(note) {
        return note.id === "Alpha" ? [{ message: "plugin lint issue" }] : [];
      },
      fix(note) {
        return note.id === "Alpha" ? [{ content: note.raw.replace("Alpha mentions Beta", "Alpha formatted Beta") }] : [];
      }
    }];\n`,
    "utf8"
  );
  assert.equal((await listPlugins(vault)).plugins.length, 2);
  const dryRun = await pluginDryRun(vault, "search", ".ipa/plugins/search/sample.js", { query: "Alpha" });
  assert.deepEqual(dryRun.results, []);
  const search = await searchVault(vault, "plugin-only");
  assert.equal(search.results[0].note, "Beta");
  assert.equal(search.results[0].reasons["plugin:sample.js"].matched, "plugin");
  const validation = await validateVault(vault);
  assert.ok(validation.issues.some((item) => item.code === "sample.alpha" && item.plugin === ".ipa/plugins/rules/sample.js"));
  const ruleDryRun = await pluginDryRun(vault, "rules", ".ipa/plugins/rules/sample.js", { note: "Alpha" });
  assert.ok(ruleDryRun.issues.some((item) => item.code === "sample.alpha"));
  assert.equal(ruleDryRun.patches.length, 1);
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${await readFile(join(vault, ".ipa", "config.yaml"), "utf8")}\nrules:\n  enabled: true\n  builtin: false\n  plugins: true\n`,
    "utf8"
  );
  const format = await formatVault(vault);
  assert.ok(format.patches.some((item) => item.note === "Alpha" && item.rules.includes("sample.alpha")));
  const scopedMiss = await formatVault(vault, false, { note: "Beta" });
  assert.equal(scopedMiss.patches.length, 0);
  const scopedHit = await formatVault(vault, false, { note: "Alpha" });
  assert.equal(scopedHit.patches.length, 1);
  const scopedList = await formatVault(vault, false, { notes: ["Alpha", "Beta"] });
  assert.equal(scopedList.patches.length, 1);
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${await readFile(join(vault, ".ipa", "config.yaml"), "utf8")}\nrules:\n  enabled: true\n  builtin: false\n  plugins: true\n  items:\n    sample.alpha: false\n`,
    "utf8"
  );
  assert.equal((await listRules(vault)).rules.find((item) => item.code === "sample.alpha").enabled, false);
  assert.equal((await validateVault(vault)).issues.some((item) => item.code === "sample.alpha"), false);
  assert.equal((await formatVault(vault, false, { note: "Alpha" })).patches.length, 0);
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${await readFile(join(vault, ".ipa", "config.yaml"), "utf8")}\nrules:\n  enabled: true\n  builtin: false\n  plugins: true\n`,
    "utf8"
  );
  await assert.rejects(() => formatVault(vault, false, { note: "Missing" }), /note not found: Missing/);
  await assert.rejects(() => formatVault(vault, false, { notes: ["Alpha", "Missing"] }), /note not found: Missing/);
  const applied = await formatVault(vault, true);
  assert.deepEqual(applied.applied, [{ note: "Alpha", path: "00 Inbox/Alpha.md", patches: 1 }]);
  assert.match(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /Alpha formatted Beta/);
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `mapping:\n  fields:\n    note_type: type\n    refs: ref\n    tags: tags\n    created_at: date_created\n    updated_at: date_modified\n    aliases: aliases\n  folders:\n    inbox: 00 Inbox\n    project: 01 Project\n    archive: 02 Archive\nplugins:\n  search: false\n`,
    "utf8"
  );
  assert.equal((await listPlugins(vault)).plugins.length, 1);
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `mapping:\n  fields:\n    note_type: type\n    refs: ref\n    tags: tags\n    created_at: date_created\n    updated_at: date_modified\n    aliases: aliases\n  folders:\n    inbox: 00 Inbox\n    project: 01 Project\n    archive: 02 Archive\nplugins: false\n`,
    "utf8"
  );
  assert.equal((await listPlugins(vault)).plugins.length, 0);
});

test("search channels can disable builtins and use tunable plugin channels", async () => {
  const vault = await fixtureVault();
  const baseConfig = await readFile(join(vault, ".ipa", "config.yaml"), "utf8");
  await mkdir(join(vault, ".ipa", "plugins", "search"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "search", "channel-only.js"),
    `export const channel = {
      name: "custom_boost",
      defaultWeight: 1,
      description: "custom score channel",
      async search({ query }) {
        return query === "channel-only" ? [{ note: "Beta", score: 1, reason: { matched: "channel" } }] : [];
      }
    };\n`,
    "utf8"
  );
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${baseConfig}\nsearch:\n  channels:\n    builtin: false\n`,
    "utf8"
  );

  const channels = await listSearchChannels(vault);
  assert.equal(channels.channels.find((item) => item.name === "filename").enabled, false);
  assert.equal(channels.channels.find((item) => item.name === "custom_boost").enabled, true);
  assert.equal((await searchVault(vault, "Alpha")).count, 0);
  const pluginHit = await searchVault(vault, "channel-only");
  assert.equal(pluginHit.results[0].note, "Beta");
  assert.equal(pluginHit.results[0].reasons.custom_boost.matched, "channel");
  const dryRun = await pluginDryRun(vault, "search", ".ipa/plugins/search/channel-only.js", { query: "channel-only" });
  assert.equal(dryRun.results[0].note, "Beta");

  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${baseConfig}\nsearch:\n  channels:\n    builtin: false\n    plugins:\n      custom_boost: false\n`,
    "utf8"
  );
  const disabledChannels = await listSearchChannels(vault);
  assert.equal(disabledChannels.channels.find((item) => item.name === "custom_boost").enabled, false);
  assert.equal((await searchVault(vault, "channel-only")).count, 0);
});

test("opencode plugin hook:evidence records prompt events from tui.prompt.append and message.updated", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["hook:evidence"] } };
  const opencodeHome = join(home, ".config", "opencode");
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    await harnessInstall(vault, "opencode", options);

    const pluginPath = join(opencodeHome, "plugins", "ipa-harness.js");
    assert.ok(existsSync(pluginPath), "plugin file must exist for hook:evidence");
    const pluginModule = await import(pathToFileURL(pluginPath).href);
    const plugin = await pluginModule.IPAHarnessPlugin();
    const eventHook = plugin.hooks["event"];
    assert.ok(typeof eventHook === "function", "event hook must be registered for evidence");

    const eventsPath = join(vault, ".ipa", "tune", "logs", "search-events.jsonl");
    assert.equal(existsSync(eventsPath), false);

    await eventHook({ type: "tui.prompt.append", payload: { prompt: "how do I tune ipa search", session_id: "sess-1" } });
    await eventHook({ type: "message.updated", data: { message: "second prompt text", session_id: "sess-1" } });

    assert.ok(existsSync(eventsPath), "evidence prompt log must be created after prompt events");
    const log = (await readFile(eventsPath, "utf8")).trim().split("\n");
    assert.equal(log.length, 2, "two prompt events must be recorded");
    const first = JSON.parse(log[0]);
    assert.equal(first.event_type, "prompt");
    assert.equal(first.agent, "opencode");
    assert.equal(first.source, "harness");
    assert.equal(first.prompt, "how do I tune ipa search");
    const second = JSON.parse(log[1]);
    assert.equal(second.prompt, "second prompt text");

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode plugin with hook:evidence composes formatter-gate and evidence event handlers", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  // hook:evidence is opt-in; select it explicitly so hook:formatter-gate and
  // hook:evidence are registered on the same plugin event hook simultaneously.
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["hook:evidence"] } };
  const opencodeHome = join(home, ".config", "opencode");
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    await harnessInstall(vault, "opencode", options);

    const pluginPath = join(opencodeHome, "plugins", "ipa-harness.js");
    assert.ok(existsSync(pluginPath), "plugin file must exist for default full install");
    const pluginModule = await import(pathToFileURL(pluginPath).href);
    const plugin = await pluginModule.IPAHarnessPlugin();
    const eventHook = plugin.hooks["event"];
    assert.ok(typeof eventHook === "function", "event hook must be registered for default full install");

    const eventsPath = join(vault, ".ipa", "tune", "logs", "search-events.jsonl");
    assert.equal(existsSync(eventsPath), false, "no evidence log before prompt events");

    // When: a prompt event arrives. The evidence handler must record it even
    // though the formatter-gate handler is also registered on the same event hook.
    await eventHook({ type: "tui.prompt.append", payload: { prompt: "composes both handlers", session_id: "sess-compose" } });

    // Then: the evidence prompt log is created, proving the evidence handler
    // was not discarded by the formatter-gate handler assignment.
    assert.ok(existsSync(eventsPath), "evidence prompt log must be created when both formatter-gate and evidence are selected");
    const log = (await readFile(eventsPath, "utf8")).trim().split("\n");
    assert.equal(log.length, 1, "one prompt event must be recorded");
    const first = JSON.parse(log[0]);
    assert.equal(first.event_type, "prompt");
    assert.equal(first.agent, "opencode");
    assert.equal(first.prompt, "composes both handlers");

    // When: a session.idle event arrives. The formatter-gate handler must
    // still be callable in the same composed hook. With no pending formatter
    // notes and no gate plugins, the session gate returns clean without throwing.
    await eventHook({ type: "session.idle" });

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode session.idle runs vault gate plugins via the CLI and fails safe on plugin errors", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["hook:formatter-gate"] } };
  const opencodeHome = join(home, ".config", "opencode");
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    // Given: a vault gate plugin that blocks when Alpha was edited this session.
    await mkdir(join(vault, ".ipa", "plugins", "gates"), { recursive: true });
    await writeFile(
      join(vault, ".ipa", "plugins", "gates", "block-gate.js"),
      `export default { name: "block-gate", check(ctx) {
  const edited = new Set(ctx.session.edits.map((e) => e.title));
  return edited.has("Alpha") ? { block: true, message: "block-gate: finish the Alpha follow-up" } : null;
} };\n`,
      "utf8"
    );
    // Given: Alpha is a formatter-clean pending edit in this session, so only the
    // gate plugin can block (not the builtin formatter check).
    await formatVault(vault, true, { notes: ["Alpha"] });
    const pendingPath = join(vault, ".ipa", "harness", "formatter-pending.json");
    await mkdir(dirname(pendingPath), { recursive: true });
    await writeFile(
      pendingPath,
      JSON.stringify({ version: 1, notes: [{ title: "Alpha", path: "00 Inbox/Alpha.md", session_id: null, updated_at: new Date().toISOString() }] }, null, 2) + "\n",
      "utf8"
    );

    await harnessInstall(vault, "opencode", options);
    const pluginPath = join(opencodeHome, "plugins", "ipa-harness.js");
    const plugin = await (await import(pathToFileURL(pluginPath).href)).IPAHarnessPlugin();
    const eventHook = plugin.hooks["event"];
    assert.ok(typeof eventHook === "function", "formatter-gate registers the session.idle event hook");

    // Then: the vault gate plugin now blocks on OpenCode (it was invisible before).
    await assert.rejects(() => Promise.resolve(eventHook({ type: "session.idle" })), /block-gate/);

    // When: the gate plugin throws instead — a broken gate must never block.
    await rm(join(vault, ".ipa", "plugins", "gates", "block-gate.js"));
    await writeFile(
      join(vault, ".ipa", "plugins", "gates", "boom-gate.js"),
      'export default { name: "boom-gate", check() { throw new Error("boom"); } };\n',
      "utf8"
    );
    await rm(pendingPath, { force: true });
    await assert.doesNotReject(() => Promise.resolve(eventHook({ type: "session.idle" })));

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode plugin hook:session-env injects IPA_SEARCH_LOG=1 via shell.env", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["hook:session-env"] } };
  const opencodeHome = join(home, ".config", "opencode");
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    await harnessInstall(vault, "opencode", options);

    const pluginPath = join(opencodeHome, "plugins", "ipa-harness.js");
    const pluginModule = await import(pathToFileURL(pluginPath).href);
    const plugin = await pluginModule.IPAHarnessPlugin();
    const envHook = plugin.hooks["shell.env"];
    assert.ok(typeof envHook === "function", "shell.env hook must be registered for session-env");
    const result = await envHook();
    assert.equal(result.env.IPA_SEARCH_LOG, "1");

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode plugin hook:markdown-nudge records pending formatter state after tool execute", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { only: ["hook:markdown-nudge"] } };
  const opencodeHome = join(home, ".config", "opencode");
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    await harnessInstall(vault, "opencode", options);

    const pluginPath = join(opencodeHome, "plugins", "ipa-harness.js");
    const pluginModule = await import(pathToFileURL(pluginPath).href);
    const plugin = await pluginModule.IPAHarnessPlugin();
    const afterHook = plugin.hooks["tool.execute.after"];
    assert.ok(typeof afterHook === "function", "tool.execute.after hook must be registered for markdown-nudge");

    const inboxNoteRel = "00 Inbox/DraftNote.md";
    const inboxNoteAbs = join(vault, inboxNoteRel);
    await mkdir(dirname(inboxNoteAbs), { recursive: true });
    await writeFile(inboxNoteAbs, "# DraftNote\n", "utf8");

    await afterHook({ output: { args: { filePath: inboxNoteAbs } }, cwd: vault });

    const pendingPath = join(vault, ".ipa", "harness", "formatter-pending.json");
    assert.ok(existsSync(pendingPath), "formatter-pending.json must be created after markdown edit");
    const pending = JSON.parse(await readFile(pendingPath, "utf8"));
    assert.ok(pending.notes.some((item) => item.title === "DraftNote"), "DraftNote must be in pending list");

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode plugin default install never blocks vault Markdown writes", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    await harnessInstall(vault, "opencode", options);
    const pluginPath = join(home, ".config", "opencode", "plugins", "ipa-harness.js");
    assert.doesNotMatch(await readFile(pluginPath, "utf8"), /guard/);
    const plugin = await (await import(pathToFileURL(pluginPath).href)).IPAHarnessPlugin();
    assert.equal(plugin.hooks["tool.execute.before"], undefined, "no pre-write hook may block raw Markdown writes");
    assert.equal(typeof plugin.hooks["tool.execute.after"], "function", "the edit ledger still records writes for Stop lint");

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode plugin --without hook:evidence generates no evidence behavior", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { without: ["hook:evidence"] } };
  const opencodeHome = join(home, ".config", "opencode");
  const previousVaultEnv = process.env.IPA_VAULT_PATH;
  process.env.IPA_VAULT_PATH = vault;

  try {
    await harnessInstall(vault, "opencode", options);

    const pluginPath = join(opencodeHome, "plugins", "ipa-harness.js");
    const pluginSource = await readFile(pluginPath, "utf8");
    assert.match(pluginSource, /IPA_HARNESS_MANAGED/);
    assert.doesNotMatch(pluginSource, /evidenceHandler/, "evidence handler must be absent when hook:evidence is omitted");

    const pluginModule = await import(pathToFileURL(pluginPath).href);
    const plugin = await pluginModule.IPAHarnessPlugin();
    const eventHook = plugin.hooks["event"];
    if (eventHook) {
      await eventHook({ type: "tui.prompt.append", payload: { prompt: "should not be recorded" } });
    }
    const eventsPath = join(vault, ".ipa", "tune", "logs", "search-events.jsonl");
    assert.equal(existsSync(eventsPath), false, "no evidence log must be created when hook:evidence is omitted");

    await harnessUninstall(vault, "opencode", options);
  } finally {
    if (previousVaultEnv === undefined) delete process.env.IPA_VAULT_PATH;
    else process.env.IPA_VAULT_PATH = previousVaultEnv;
  }
});

test("opencode full install reports plugin-backed hook components as present in status and doctor", async () => {
  // Given: a fixture vault and an isolated home directory. hook:evidence is
  // opt-in, so select it explicitly to cover every plugin-backed hook.
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["hook:evidence"] } };

  // When: full install (default set + hook:evidence) for the opencode target.
  await harnessInstall(vault, "opencode", options);

  // Then: status reports all selected hook components as present via the plugin file.
  const status = await harnessStatus(vault, options);
  const components = status.global.opencode.components;
  assert.equal(components["hook:session-env"], true, "hook:session-env must be present via plugin");
  assert.equal(components["hook:markdown-nudge"], true, "hook:markdown-nudge must be present via plugin");
  assert.equal(components["hook:formatter-gate"], true, "hook:formatter-gate must be present via plugin");
  assert.equal(components["hook:evidence"], true, "hook:evidence must be present via plugin");

  // Then: doctor reports no false-positive missing hook script warnings for plugin-backed hooks.
  const doctor = await harnessDoctor(vault, options);
  const hookMissingIssues = (doctor.issues ?? []).filter(
    (issue) => typeof issue.code === "string" && issue.code.includes("_hook_missing")
  );
  assert.equal(hookMissingIssues.length, 0, "doctor must not report false-positive hook_missing warnings for plugin-backed OpenCode hooks");

  await harnessUninstall(vault, "opencode", options);
});

test("call-counter hook counts actual ipa commands per session and nudges when a chained call crosses the threshold", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["hook:call-counter"] } };
  await harnessInstall(vault, "claude", options);

  const script = join(home, ".claude", "hooks", "ipa-call-counter.mjs");
  assert.equal(existsSync(script), true);
  const hookEnv = { ...process.env, IPA_VAULT_PATH: vault };
  const runHook = (command, sessionId = "sess-counter") => spawnSync(process.execPath, [script], {
    input: JSON.stringify({ session_id: sessionId, tool_name: "Bash", tool_input: { command } }),
    env: hookEnv,
    encoding: "utf8"
  });

  // Non-ipa commands are ignored entirely.
  const ignored = runHook("git status");
  assert.equal(ignored.status, 0);
  assert.equal(ignored.stdout.trim(), "");
  assert.equal(existsSync(join(vault, ".ipa", "harness", "call-counter.json")), false);

  // ipa calls 1..9 count silently; one Bash tool_use containing two chained ipa
  // commands crosses the threshold at 11 and must emit a convergence nudge.
  for (let index = 1; index <= 9; index += 1) {
    const silent = runHook(`ipa search "query ${index}"`);
    assert.equal(silent.status, 0);
    assert.equal(silent.stdout.trim(), "", `call ${index} must stay silent`);
  }
  const nudged = runHook('ipa view "Some Note" --full && ipa view "Other Note" --full');
  assert.equal(nudged.status, 0);
  const payload = JSON.parse(nudged.stdout);
  assert.equal(payload.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(payload.hookSpecificOutput.additionalContext, /11 ipa calls/);
  assert.match(payload.hookSpecificOutput.additionalContext, /converging/);

  // Counts are per session: a different session starts from zero.
  const otherSession = runHook('ipa search "other"', "sess-other");
  assert.equal(otherSession.stdout.trim(), "");

  // The claude settings registration uses the Bash matcher on PostToolUse.
  const settings = JSON.parse(await readFile(join(home, ".claude", "settings.json"), "utf8"));
  const counterGroups = (settings.hooks.PostToolUse ?? []).filter((group) =>
    (group.hooks ?? []).some((hook) => hook.command.includes("ipa-call-counter.mjs"))
  );
  assert.equal(counterGroups.length, 1);
  assert.equal(counterGroups[0].matcher, "Bash");

  await harnessUninstall(vault, "claude", options);
  assert.equal(existsSync(script), false);
});

test("call-counter thresholds come from vault config, baked into the generated script", async () => {
  // Given: a vault that lowers the call-counter thresholds in config.
  const vault = await fixtureVault();
  await writeFile(
    join(vault, ".ipa", "config.yaml"),
    `${await readFile(join(vault, ".ipa", "config.yaml"), "utf8")}\nharness:\n  call_counter:\n    warn_at: 3\n    repeat_every: 2\n`,
    "utf8"
  );
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test", components: { with: ["hook:call-counter"] } };
  await harnessInstall(vault, "claude", options);

  // Then: the generated script bakes the configured constants, not the defaults.
  const script = await readFile(join(home, ".claude", "hooks", "ipa-call-counter.mjs"), "utf8");
  assert.match(script, /const WARN_AT = 3;/);
  assert.match(script, /const REPEAT_EVERY = 2;/);

  // Then: install and the outdated-check render the same constants — no false-positive drift.
  const doctor = await harnessDoctor(vault, options);
  assert.ok(
    !(doctor.issues ?? []).some((issue) => issue.code === "harness.component_outdated" && /call-counter/.test(issue.message)),
    JSON.stringify(doctor.issues)
  );

  await harnessUninstall(vault, "claude", options);

  // And: a vault with no call_counter config keeps the 10/6 defaults.
  const plain = await fixtureVault();
  const plainHome = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const plainOptions = { homeDir: plainHome, profile: "ipa-test", components: { with: ["hook:call-counter"] } };
  await harnessInstall(plain, "claude", plainOptions);
  const plainScript = await readFile(join(plainHome, ".claude", "hooks", "ipa-call-counter.mjs"), "utf8");
  assert.match(plainScript, /const WARN_AT = 10;/);
  assert.match(plainScript, /const REPEAT_EVERY = 6;/);
  await harnessUninstall(plain, "claude", plainOptions);
});

test("CLI-owned mutation ledger records previews per session and clears on apply", async () => {
  const vault = await fixtureVault();
  const ledgerPath = join(vault, ".ipa", "harness", "mutation-pending.json");
  const readLedger = async () => JSON.parse(await readFile(ledgerPath, "utf8")).mutations;

  await recordHarnessMutation(vault, "rename", false, { session: "sess-mut" });
  await recordHarnessMutation(vault, "link", false, { session: "sess-mut" });
  assert.deepEqual(new Set((await readLedger()).map((item) => item.command)), new Set(["rename", "link"]));

  await recordHarnessMutation(vault, "rename", true, { session: "sess-other" });
  assert.deepEqual(new Set((await readLedger()).map((item) => item.command)), new Set(["rename", "link"]));
  await recordHarnessMutation(vault, "rename", true, { session: "sess-mut" });
  assert.deepEqual((await readLedger()).map((item) => item.command), ["link"]);
  await recordHarnessMutation(vault, "link", true, { session: "sess-mut" });
  assert.equal(existsSync(ledgerPath), false);
});

test("scaffolded plugin types expose pending_mutations and the disabled example gate", async () => {
  const vault = await fixtureVault();
  await pluginInit(vault);
  const types = await readFile(join(vault, ".ipa", "plugins", "types", "ipa-plugin.d.ts"), "utf8");
  assert.match(types, /pending_mutations/);
  assert.match(types, /GatePendingMutation/);
  assert.ok(
    existsSync(join(vault, ".ipa", "plugins", "gates", "_example-unapplied-mutation-gate.js")),
    "the unapplied-mutation example gate ships disabled (underscore prefix)"
  );
});

test("core-backed writes sync the mapped updated_at field automatically", async () => {
  const vault = await fixtureVault();
  const before = await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8");
  assert.match(before, /date_modified: 2026\/05\/10/);

  const result = await replaceInNote(vault, "Alpha", "Alpha mentions Beta in plain text.", "Alpha mentions Beta loudly.", { apply: true });
  assert.equal(result.applied, true);
  assert.equal(result.updated_at_synced, true);
  assert.equal(result.postflight.operation, "note-finalize");
  assert.equal(result.postflight.formatting.applied >= 0, true);
  const after = await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8");
  assert.doesNotMatch(after, /date_modified: "?2026\/05\/10/);
  assert.match(after, /date_created: 2026\/05\/10/);

  // Preview writes nothing and reports what would change.
  const preview = await replaceInNote(vault, "Alpha", "Alpha mentions Beta loudly.", "Alpha whispers.", { apply: false });
  assert.equal(preview.applied, false);
  const untouched = await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8");
  assert.match(untouched, /Alpha mentions Beta loudly\./);
});

test("finalizeNotes formats and validates raw Markdown edits in one call", async () => {
  const vault = await fixtureVault();
  const path = join(vault, "00 Inbox", "Alpha.md");
  const raw = await readFile(path, "utf8");
  await writeFile(path, raw.replace(/date_modified: .+/, "date_modified: 2026-06-23T06:48:04.214Z"), "utf8");

  const result = await finalizeNotes(vault, ["Alpha"]);
  assert.equal(result.operation, "note-finalize");
  assert.deepEqual(result.notes, ["Alpha"]);
  assert.equal(result.formatting.applied, 1);
  assert.equal(result.validation.status, "ok");
  assert.doesNotMatch(await readFile(path, "utf8"), /2026-06-23T06:48:04.214Z/);
});

test("setNoteField edits scalars and lists without exact matching", async () => {
  const vault = await fixtureVault();

  const scalar = await setNoteField(vault, "Alpha", "obsidianUIMode", { value: "source", apply: true });
  assert.equal(scalar.applied, true);
  assert.match(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /obsidianUIMode: source/);

  const missing = await setNoteField(vault, "Alpha", "brand-new-field", { value: "hello", apply: true });
  assert.equal(missing.applied, true);
  assert.match(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /brand-new-field: hello/);

  const refs = await setNoteField(vault, "Beta", "ref", { add: ["🏷️ Topic Root"], apply: true });
  assert.equal(refs.applied, true);
  assert.match(await readFile(join(vault, "00 Inbox", "Beta.md"), "utf8"), /\[\[🏷️ Topic Root\]\]/);

  await assert.rejects(() => setNoteField(vault, "Alpha", "tags", { apply: true }), /requires --value, --add, or --remove/);
  await assert.rejects(() => setNoteField(vault, "Alpha", "tags", { value: "x", add: ["y"], apply: true }), /cannot combine/);
});

test("digestNote returns children with snippets and dates in one call", async () => {
  const vault = await fixtureVault();
  const digest = await digestNote(vault, "🔖 Topic Index");
  assert.equal(digest.operation, "digest");
  assert.ok(digest.children_total >= 2);
  const alpha = digest.items.find((item) => item.id === "Alpha");
  assert.ok(alpha, "Alpha child present");
  assert.match(alpha.snippet, /Alpha mentions Beta/);
  assert.equal(alpha.modified, "2026/05/10 (Sun) 00:00:00");
  assert.ok(alpha.headings.length >= 1);

  const capped = await digestNote(vault, "🔖 Topic Index", { max: 1 });
  assert.equal(capped.children_shown, 1);
  assert.equal(capped.children_total, digest.children_total);
});

test("redirectNotes rewires wikilinks and refs to the target and archives sources", async () => {
  const vault = await fixtureVault();

  const preview = await redirectNotes(vault, ["Alpha"], "Beta", { archive: true });
  assert.equal(preview.apply, false);
  assert.ok(preview.changes.some((item) => item.note === "🔖 Topic Index" && item.links));
  assert.match(await readFile(join(vault, "01 Project", "🔖 Topic Index.md"), "utf8"), /\[\[Alpha\]\]/);
  assert.equal(existsSync(join(vault, "00 Inbox", "Alpha.md")), true);

  const applied = await redirectNotes(vault, ["Alpha"], "Beta", { archive: true, apply: true });
  assert.equal(applied.apply, true);
  const index = await readFile(join(vault, "01 Project", "🔖 Topic Index.md"), "utf8");
  assert.doesNotMatch(index, /\[\[Alpha\]\]/);
  assert.match(index, /\[\[Beta\]\]/);
  const beta = await readFile(join(vault, "00 Inbox", "Beta.md"), "utf8");
  assert.doesNotMatch(beta, /Beta links to \[\[Alpha\]\]/);
  assert.equal(existsSync(join(vault, "00 Inbox", "Alpha.md")), false);
  assert.equal(existsSync(join(vault, "02 Archive", "Alpha.md")), true);

  await assert.rejects(() => redirectNotes(vault, ["Beta"], "Beta", { apply: false }), /source equals target/);
});

test("deleteNote deletes one note by default and, with subgraph, the notes that only hang under it", async () => {
  const vault = await fixtureVault();
  const note = (title, refs, body = "") => writeFile(
    join(vault, "00 Inbox", `${title}.md`),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref:\n${refs.map((ref) => `  - "[[${ref}]]"\n`).join("")}tags: []\ntype: note\n---\n# ${title}\n\n${body}\n`,
    "utf8"
  );
  await note("Child", ["🔖 Topic Index"], "Child points out to [[Gamma]].");
  await note("Grandchild", ["Child"]);
  await note("Both Inside", ["Child", "🔖 Topic Index"]);
  await note("Shared", ["🔖 Topic Index", "🏷️ Topic Root"]);
  await note("Under Shared", ["Shared"]);
  await note("Gamma", ["🏷️ Topic Root"]);
  await note("Mentions", ["🏷️ Topic Root"], "See [[Grandchild]].");
  await mkdir(join(vault, ".trash"), { recursive: true });
  await writeFile(join(vault, ".trash", "Child.md"), "older trash\n", "utf8");

  const single = await deleteNote(vault, "🔖 Topic Index");
  assert.deepEqual(single.deleted.map((item) => item.note), ["🔖 Topic Index"]);
  assert.deepEqual(single.unref.map((item) => item.note).sort(), ["Both Inside", "Shared"]);
  assert.deepEqual(single.orphaned.map((item) => item.note).sort(), ["Alpha", "Beta", "Child"]);

  const preview = await deleteNote(vault, "🔖 Topic Index", { subgraph: true });
  assert.deepEqual(preview.orphaned, []);
  const deleted = preview.deleted.map((item) => item.note);
  assert.deepEqual([...deleted].sort(), ["Alpha", "Beta", "Both Inside", "Child", "Grandchild", "🔖 Topic Index"].sort());
  assert.equal(deleted[0], "🔖 Topic Index");
  assert.deepEqual(preview.unref.map((item) => [item.note, item.removed]), [["Shared", ["🔖 Topic Index"]]]);
  assert.deepEqual(preview.dangling_links.map((item) => item.note), ["Mentions"]);
  assert.match(preview.warning, /\.trash/);
  assert.equal(existsSync(join(vault, "00 Inbox", "Child.md")), true);
  await assert.rejects(() => deleteNote(vault, "Chil"), /exact title required/);

  const applied = await deleteNote(vault, "🔖 Topic Index", { subgraph: true, apply: true });
  assert.equal(applied.deleted.find((item) => item.note === "Child").trash, ".trash/Child 1.md");
  assert.equal(await readFile(join(vault, ".trash", "Child.md"), "utf8"), "older trash\n");
  for (const title of ["Child", "Grandchild", "Both Inside", "Alpha"]) assert.equal(existsSync(join(vault, "00 Inbox", `${title}.md`)), false);
  assert.equal(existsSync(join(vault, "01 Project", "🔖 Topic Index.md")), false);
  for (const title of ["Under Shared", "Gamma", "Mentions"]) assert.equal(existsSync(join(vault, "00 Inbox", `${title}.md`)), true);
  const shared = await readFile(join(vault, "00 Inbox", "Shared.md"), "utf8");
  assert.doesNotMatch(shared, /Topic Index/);
  assert.match(shared, /\[\[🏷️ Topic Root\]\]/);
});

test("cascadeNote plans ref/link wiring and reports overlaps without editing content", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, "00 Inbox", "Gamma.md"),
    "---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: []\ntags: []\ntype: note\n---\n# Gamma\n\nGamma extends Alpha with new findings.\n\n## Details\n\nMore on the topic index subject.\n",
    "utf8"
  );

  const plan = await cascadeNote(vault, "Gamma");
  assert.equal(plan.apply, false);
  assert.ok(plan.forward_links.some((item) => item.target === "Alpha"), "plain-text Alpha mention becomes a forward link");
  assert.ok(plan.ref_suggestions.some((item) => item.ref === "🔖 Topic Index"), "ref suggestion from related notes");
  assert.ok(Array.isArray(plan.overlaps));
  const untouched = await readFile(join(vault, "00 Inbox", "Gamma.md"), "utf8");
  assert.doesNotMatch(untouched, /\[\[Alpha\]\]/);

  const applied = await cascadeNote(vault, "Gamma", { apply: true, only: ["refs", "links"] });
  assert.ok(applied.applied.length >= 2);
  const gamma = await readFile(join(vault, "00 Inbox", "Gamma.md"), "utf8");
  assert.match(gamma, /\[\[Alpha\]\]/);
  assert.match(gamma, /\[\[🔖 Topic Index\]\]/);
});

test("write paths stamp vault-format dates and formatter fixes mixed ISO pollution", async () => {
  const vault = await fixtureVault();

  await refactorVault(vault, "tag-add", ["fresh"], { apply: true });
  const alpha = await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8");
  const stamp = alpha.match(/date_modified: (.*)/)[1];
  assert.match(stamp, /^"?\d{4}\/\d{2}\/\d{2} \([A-Z][a-z]{2}\) \d{2}:\d{2}:\d{2}"?$/, `vault format expected, got ${stamp}`);

  // Simulate legacy ISO pollution in one field only (mixed formats).
  await writeFile(
    join(vault, "00 Inbox", "Mixed.md"),
    "---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# Mixed\n\nBody\n",
    "utf8"
  );
  const plan = await formatVault(vault, false, { notes: ["Mixed"], ruleApply: true });
  assert.ok(plan.patches.some((patch) => patch.rules.includes("ipa.frontmatter.date_format")));
  await formatVault(vault, true, { notes: ["Mixed"] });
  const mixed = await readFile(join(vault, "00 Inbox", "Mixed.md"), "utf8");
  assert.doesNotMatch(mixed, /date_modified: 2026-06-23T/);
  // apply re-stamps updated_at at write time, so only the format is asserted.
  assert.match(mixed, /date_modified: "?\d{4}\/\d{2}\/\d{2} \([A-Z][a-z]{2}\)/);
});

test("review exposes only generic IPA audit scopes", async () => {
  const vault = await fixtureVault();
  for (const scope of ["all", "convention", "inbox", "duplicates"]) {
    const review = await reviewVault(vault, scope);
    assert.equal(review.scope, scope);
  }
  await assert.rejects(() => reviewVault(vault, "tags"), /unknown review scope: tags/);
  await assert.rejects(() => reviewVault(vault, "sot"), /unknown review scope: sot/);
});

test("formatter apply keeps plan clean afterwards even when non-date patches move mtime", async () => {
  const vault = await fixtureVault();
  // Note with a spacing violation the obsidian rules would fix — but the
  // fixture vault has no plugin rules, so simulate with a mixed-ISO date
  // (date_format fix) plus verify updated_at is stamped at write time.
  await writeFile(
    join(vault, "00 Inbox", "Converge.md"),
    "---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# Converge\n\nBody\n",
    "utf8"
  );
  const first = await formatVault(vault, true, { notes: ["Converge"] });
  assert.ok(first.applied.length >= 1);
  const after = await formatVault(vault, false, { notes: ["Converge"], ruleApply: true });
  assert.equal(after.summary.patches, 0, JSON.stringify(after.patches));
  const raw = await readFile(join(vault, "00 Inbox", "Converge.md"), "utf8");
  assert.match(raw, /date_modified: "?\d{4}\/\d{2}\/\d{2}/);
});

function gitCmd(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test("cliVersionInfo reports workspace version, commit, and repo root", () => {
  const info = cliVersionInfo();
  assert.match(info.version, /^\d+\.\d+\.\d+/);
  assert.ok(info.repo_root && existsSync(join(info.repo_root, "package.json")));
  assert.match(info.commit ?? "", /^[0-9a-f]{6,}$/);
});

test("cliVersionInfo uses version metadata embedded in a release bundle", () => {
  const previousVersion = process.env.IPA_BUNDLE_VERSION;
  const previousCommit = process.env.IPA_BUNDLE_COMMIT;
  process.env.IPA_BUNDLE_VERSION = "9.8.7";
  process.env.IPA_BUNDLE_COMMIT = "abc1234";
  try {
    assert.deepEqual(cliVersionInfo(), { version: "9.8.7", commit: "abc1234", repo_root: null });
  } finally {
    if (previousVersion === undefined) delete process.env.IPA_BUNDLE_VERSION;
    else process.env.IPA_BUNDLE_VERSION = previousVersion;
    if (previousCommit === undefined) delete process.env.IPA_BUNDLE_COMMIT;
    else process.env.IPA_BUNDLE_COMMIT = previousCommit;
  }
});

test("selfUpdate plans behind commits and applies a fast-forward pull on a fixture checkout", async () => {
  const work = await mkdtemp(join(tmpdir(), "ipa-update-test-"));
  const origin = join(work, "origin");
  await mkdir(origin, { recursive: true });
  gitCmd(origin, "init", "-b", "main");
  gitCmd(origin, "config", "user.email", "test@example.com");
  gitCmd(origin, "config", "user.name", "test");
  await writeFile(join(origin, "README.md"), "v1\n", "utf8");
  gitCmd(origin, "add", ".");
  gitCmd(origin, "commit", "-m", "first");
  const clone = join(work, "clone");
  gitCmd(work, "clone", origin, clone);
  await writeFile(join(origin, "README.md"), "v2\n", "utf8");
  gitCmd(origin, "add", ".");
  gitCmd(origin, "commit", "-m", "second change");

  const plan = await selfUpdate({ repoRoot: clone });
  assert.equal(plan.mode, "plan");
  assert.equal(plan.behind, 1);
  assert.equal(plan.up_to_date, false);
  assert.match(plan.changes[0], /second change/);
  assert.deepEqual(plan.commands, ["git pull --ff-only", "pnpm install", "pnpm run build"]);
  assert.match(plan.hint, /ipa update --apply/);

  await writeFile(join(clone, "local.txt"), "dirty\n", "utf8");
  const dirty = await selfUpdate({ repoRoot: clone, apply: true, steps: [["git", "pull", "--ff-only"]] });
  assert.equal(dirty.status, "error");
  assert.equal(dirty.reason, "dirty_worktree");
  await rm(join(clone, "local.txt"));

  const applied = await selfUpdate({ repoRoot: clone, apply: true, steps: [["git", "pull", "--ff-only"]] });
  assert.equal(applied.applied, true);
  assert.equal(applied.steps.length, 1);
  assert.equal(applied.steps[0].ok, true);
  assert.match(applied.commit_after ?? "", /^[0-9a-f]{6,}$/);
  assert.match(applied.next, /ipa harness update/);

  const after = await selfUpdate({ repoRoot: clone, apply: true });
  assert.equal(after.up_to_date, true);
  assert.equal(after.applied, false);

  // Regression: a local commit leaves git up to date while the built bundle
  // is stale — `--apply` must still run the build steps in that case.
  const bundle = join(clone, "packages", "cli", "dist", "main.js");
  await mkdir(dirname(bundle), { recursive: true });
  await writeFile(bundle, "old bundle\n", "utf8");
  await utimes(bundle, new Date("2000-01-01"), new Date("2000-01-01"));

  const stalePlan = await selfUpdate({ repoRoot: clone });
  assert.equal(stalePlan.up_to_date, true);
  assert.equal(stalePlan.dist_stale, true);
  assert.match(stalePlan.hint, /rebuild/);

  const rebuilt = await selfUpdate({ repoRoot: clone, apply: true, steps: [["git", "--version"]] });
  assert.equal(rebuilt.applied, true);
  assert.equal(rebuilt.rebuilt, true);
  assert.equal(rebuilt.steps.length, 1);
  assert.equal(rebuilt.steps[0].ok, true);

  await utimes(bundle, new Date(), new Date());
  const fresh = await selfUpdate({ repoRoot: clone, apply: true });
  assert.equal(fresh.dist_stale, false);
  assert.equal(fresh.applied, false);
});

test("harness status/doctor flag outdated components and harness update reinstalls with preserved selection", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "codex", { ...options, components: { without: ["hook:evidence"] } });

  let status = await harnessStatus(vault, options);
  assert.deepEqual(status.outdated, {});
  assert.equal(status.update_hint, null);
  assert.match(status.global.codex.cli_version ?? "", /^\d+\.\d+\.\d+/);

  // Simulate files written by an older CLI: managed marker intact, content stale.
  const ledgerHook = join(home, ".codex", "hooks", "ipa-md-write-nudge.mjs");
  await writeFile(ledgerHook, `${await readFile(ledgerHook, "utf8")}\n// stale template line\n`, "utf8");
  const localPrompt = join(vault, "AGENTS.md");
  const promptText = await readFile(localPrompt, "utf8");
  await writeFile(localPrompt, promptText.replace("<!-- IPA_HARNESS_MANAGED_BEGIN:ipa-harness -->", "<!-- IPA_HARNESS_MANAGED_BEGIN:ipa-harness -->\nSTALE"), "utf8");

  status = await harnessStatus(vault, options);
  assert.deepEqual([...status.outdated.codex].sort(), ["hook:markdown-nudge", "local-prompt"]);
  assert.match(status.update_hint, /ipa harness update codex/);
  assert.deepEqual(status.global.codex.outdated_components.sort(), ["hook:markdown-nudge", "local-prompt"]);
  const doctorReport = await harnessDoctor(vault, options);
  const outdatedIssues = doctorReport.issues.filter((issue) => issue.code === "harness.component_outdated");
  assert.equal(outdatedIssues.length, 2);
  assert.match(outdatedIssues[0].message, /ipa harness update codex/);

  const updated = await harnessUpdate(vault, "codex", options);
  assert.equal(updated.status, "ok");
  assert.equal(updated.updated, true);
  assert.ok(!updated.components.includes("hook:evidence"));
  assert.ok(updated.omitted_components.includes("hook:evidence"));
  assert.ok(updated.omitted_components.includes("local-skills"));

  status = await harnessStatus(vault, options);
  assert.deepEqual(status.outdated, {});
  assert.equal(existsSync(join(home, ".codex", "hooks", "ipa-prompt-evidence.mjs")), false, "omitted evidence hook must stay uninstalled after update");
  assert.equal(existsSync(ledgerHook), true);

  const missing = await harnessUpdate(vault, "claude", options);
  assert.equal(missing.status, "error");
  assert.equal(missing.reason, "not_installed");
});

test("session gate combines formatter pending with vault-owned gate plugins", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "gates"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "gates", "pair-gate.js"),
    `export default {
  name: "pair-gate",
  check(ctx) {
    const edited = new Set(ctx.session.edits.map((edit) => edit.title));
    if (edited.has("Alpha") && !edited.has("Beta")) {
      return { block: true, message: "editing Alpha requires updating Beta in the same session" };
    }
    return null;
  }
};\n`,
    "utf8"
  );

  // Then: the plugin surface (list/validate/dry-run) covers the gates kind.
  const plugins = await listPlugins(vault);
  assert.ok(plugins.plugins.some((item) => item.kind === "gates" && item.path.endsWith("pair-gate.js")));
  const validation = await validatePlugin(join(vault, ".ipa", "plugins", "gates", "pair-gate.js"), "gates");
  assert.deepEqual(validation.issues, []);
  const dry = await pluginDryRun(vault, "gates", ".ipa/plugins/gates/pair-gate.js", { notes: ["Alpha"] });
  assert.equal(dry.gate, "pair-gate");
  assert.equal(dry.result.block, true);

  // Given: this session edited Alpha (formatter-clean) but not Beta.
  await formatVault(vault, true, { notes: ["Alpha", "Beta"] });
  const pendingPath = join(vault, ".ipa", "harness", "formatter-pending.json");
  await mkdir(dirname(pendingPath), { recursive: true });
  const seedLedger = (titles) => writeFile(
    pendingPath,
    JSON.stringify({ version: 1, notes: titles.map((title) => ({ title, session_id: "sess-1", updated_at: new Date().toISOString() })) }, null, 2) + "\n",
    "utf8"
  );
  await seedLedger(["Alpha"]);

  // Then: the gate blocks this session and keeps the ledger.
  const blocked = await harnessSessionGate(vault, { session: "sess-1" });
  assert.equal(blocked.block, true);
  assert.ok(blocked.blocks.some((item) => item.source === "pair-gate"));
  assert.equal(existsSync(pendingPath), true, "ledger must survive a blocked gate");

  // Then: another session is not gated by sess-1 edits.
  const other = await harnessSessionGate(vault, { session: "sess-2" });
  assert.equal(other.block, false);

  // When: the same session also updates Beta — the gate passes and clears the ledger.
  await seedLedger(["Alpha", "Beta"]);
  const passed = await harnessSessionGate(vault, { session: "sess-1" });
  assert.equal(passed.block, false, JSON.stringify(passed.blocks));
  assert.equal(existsSync(pendingPath), false, "ledger cleared on pass");

  // Then: a crashing gate reports an error but never blocks the session.
  await writeFile(
    join(vault, ".ipa", "plugins", "gates", "broken-gate.js"),
    'export default { name: "broken", check() { throw new Error("boom"); } };\n',
    "utf8"
  );
  const withBroken = await harnessSessionGate(vault, { session: "sess-3" });
  assert.equal(withBroken.block, false);
  assert.ok(withBroken.errors.some((item) => item.source === "broken"));
});

test("session gate clears a clean note whose ledger entry carries a foreign session_id", async () => {
  const vault = await fixtureVault();
  const pendingPath = join(vault, ".ipa", "harness", "formatter-pending.json");
  await mkdir(dirname(pendingPath), { recursive: true });

  // Given: Alpha is formatter-clean, but its ledger entry was recorded under a
  // different session (a multi-turn --resume rotates the id between the
  // write-nudge and the Stop gate).
  await formatVault(vault, true, { notes: ["Alpha"] });
  const seed = (notes) => writeFile(pendingPath, JSON.stringify({ version: 1, notes }, null, 2) + "\n", "utf8");
  await seed([{ title: "Alpha", path: "00 Inbox/Alpha.md", session_id: "sess-writer", updated_at: new Date().toISOString() }]);

  // Then: a gate in another session clears the clean entry instead of stranding it
  // to the 48h TTL (before the fix a mismatched session_id kept it forever).
  const cleared = await harnessSessionGate(vault, { session: "sess-gate" });
  assert.equal(cleared.block, false, JSON.stringify(cleared.blocks));
  assert.equal(existsSync(pendingPath), false, "clean note must not be stranded by a foreign session_id");

  // But: a genuinely pending foreign note is kept — ownership never drops real work.
  await writeFile(
    join(vault, "00 Inbox", "Needs Format.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: [format]\n---\n# Needs Format\n\nBody\n`,
    "utf8"
  );
  await seed([{ title: "Needs Format", path: "00 Inbox/Needs Format.md", session_id: "sess-writer", updated_at: new Date().toISOString() }]);
  const kept = await harnessSessionGate(vault, { session: "sess-gate" });
  assert.equal(kept.block, false);
  assert.equal(existsSync(pendingPath), true, "dirty foreign work must survive a gate in another session");
});

test("session gate does not rewrite a note changed after the recorded edit", async () => {
  const vault = await fixtureVault();
  const pendingPath = join(vault, ".ipa", "harness", "formatter-pending.json");
  await mkdir(dirname(pendingPath), { recursive: true });
  const notePath = join(vault, "00 Inbox", "Needs Format.md");
  const text = `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026-06-23T06:48:04.214Z\ntype: note\nref: ["[[🔖 Topic Index]]"]\ntags: [format]\n---\n# Needs Format\n\nBody\n`;
  await writeFile(notePath, text, "utf8");
  const seed = (updatedAt) => writeFile(pendingPath, JSON.stringify({
    version: 1,
    notes: [{ title: "Needs Format", path: "00 Inbox/Needs Format.md", session_id: "sess-1", updated_at: updatedAt }]
  }, null, 2) + "\n", "utf8");

  // Given: the file was written after the agent's recorded edit (another
  // device synced a change in). Then: the gate lints it but leaves it as is,
  // so the formatter write cannot race that change into a sync conflict.
  await seed(new Date(Date.now() - 60_000).toISOString());
  const skipped = await harnessSessionGate(vault, { session: "sess-1" });
  assert.deepEqual(skipped.errors, []);
  assert.deepEqual(skipped.notes, ["Needs Format"]);
  assert.equal(await readFile(notePath, "utf8"), text, "a note changed elsewhere must not be rewritten");

  // When: the agent's edit is the latest write. Then: the gate formats it as before.
  await seed(new Date().toISOString());
  const finalized = await harnessSessionGate(vault, { session: "sess-1" });
  assert.deepEqual(finalized.errors, []);
  assert.notEqual(await readFile(notePath, "utf8"), text, "the agent's own edit is still finalized");
});

test("generated formatter-gate hook surfaces gate-plugin errors as a non-blocking warning", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "claude", options);

  // Given: a gate plugin that throws — it must never block, but must not fail silently.
  await mkdir(join(vault, ".ipa", "plugins", "gates"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "gates", "boom-gate.js"),
    'export default { name: "boom-gate", check() { throw new Error("gate exploded"); } };\n',
    "utf8"
  );

  const formatterGate = join(home, ".claude", "hooks", "ipa-formatter-gate.mjs");
  const hookEnv = { ...process.env, IPA_VAULT_PATH: vault };
  const result = spawnSync(process.execPath, [formatterGate], { input: "{}", env: hookEnv, encoding: "utf8" });

  // Then: exit 0 (a plugin error never blocks) and the error is surfaced via additionalContext.
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.hookSpecificOutput.hookEventName, "Stop");
  assert.match(payload.hookSpecificOutput.additionalContext, /not blocking/);
  assert.match(payload.hookSpecificOutput.additionalContext, /boom-gate/);
  assert.match(payload.hookSpecificOutput.additionalContext, /gate exploded/);

  await harnessUninstall(vault, "claude", options);
});

test("session gate exposes pending_mutations to gate plugins without clearing the ledger", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "gates"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "gates", "mutation-gate.js"),
    `export default {
  name: "mutation-gate",
  check(ctx) {
    const pending = ctx.session.pending_mutations ?? [];
    if (!pending.length) return null;
    return { block: true, message: "unapplied mutation(s): " + pending.map((m) => m.command).join(",") };
  }
};\n`,
    "utf8"
  );

  const mutationPath = join(vault, ".ipa", "harness", "mutation-pending.json");
  await mkdir(dirname(mutationPath), { recursive: true });
  const seed = (entries) => writeFile(mutationPath, JSON.stringify({ version: 1, mutations: entries }, null, 2) + "\n", "utf8");
  await seed([{ command: "rename", session_id: "sess-1", ts: new Date().toISOString() }]);

  // Then: the owning session's gate sees the pending mutation and blocks.
  const blocked = await harnessSessionGate(vault, { session: "sess-1" });
  assert.equal(blocked.block, true);
  assert.ok(blocked.blocks.some((item) => item.source === "mutation-gate" && /rename/.test(item.message)));
  // Then: the gate never clears the mutation ledger (only --apply/TTL do).
  assert.equal(existsSync(mutationPath), true, "gate must not clear the mutation ledger");

  // Then: a foreign session does not see sess-1's pending mutation.
  const other = await harnessSessionGate(vault, { session: "sess-2" });
  assert.equal(other.block, false);
  assert.equal(existsSync(mutationPath), true);

  // Then: a null-session gate sees every entry (single-session harness fallback).
  const all = await harnessSessionGate(vault, {});
  assert.equal(all.block, true);

  // And: pluginDryRun hands the same session shape, so the example gate is dry-runnable.
  const dry = await pluginDryRun(vault, "gates", ".ipa/plugins/gates/mutation-gate.js", { mutations: ["move"] });
  assert.equal(dry.result.block, true);
  assert.match(dry.result.message, /move/);
});

test("session gate surfaces a non-blocking gate warning to the agent", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "claude", options);

  // Given: a gate that returns {block:false, message} — an advisory warning, the
  // shape of the shipped _example-unapplied-mutation-gate.js.
  await mkdir(join(vault, ".ipa", "plugins", "gates"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "gates", "warn-gate.js"),
    'export default { name: "warn-gate", check() { return { block: false, message: "warn-me: advisory only" }; } };\n',
    "utf8"
  );

  // Then: the result lands in warnings (not blocks) and never blocks the session.
  const gated = await harnessSessionGate(vault, { session: "sess-warn" });
  assert.equal(gated.block, false);
  assert.ok(gated.warnings.some((item) => item.source === "warn-gate" && /warn-me/.test(item.message)));
  assert.ok(!gated.blocks.some((item) => item.source === "warn-gate"), JSON.stringify(gated.blocks));

  // Then: the generated Stop hook exits 0 and surfaces the warning via additionalContext.
  const formatterGate = join(home, ".claude", "hooks", "ipa-formatter-gate.mjs");
  const result = spawnSync(process.execPath, [formatterGate], {
    input: "{}",
    env: { ...process.env, IPA_VAULT_PATH: vault },
    encoding: "utf8"
  });
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.hookSpecificOutput.hookEventName, "Stop");
  assert.match(payload.hookSpecificOutput.additionalContext, /not blocking/);
  assert.match(payload.hookSpecificOutput.additionalContext, /warn-me/);

  await harnessUninstall(vault, "claude", options);

  // Codex Stop hooks use a different output schema: advisory context is a
  // top-level systemMessage and hookSpecificOutput is not accepted.
  await harnessInstall(vault, "codex", options);
  const codexFormatterGate = join(home, ".codex", "hooks", "ipa-formatter-gate.mjs");
  const codexResult = spawnSync(process.execPath, [codexFormatterGate], {
    input: "{}",
    env: { ...process.env, IPA_VAULT_PATH: vault },
    encoding: "utf8"
  });
  assert.equal(codexResult.status, 0, codexResult.stderr);
  const codexPayload = JSON.parse(codexResult.stdout);
  assert.deepEqual(Object.keys(codexPayload), ["systemMessage"]);
  assert.match(codexPayload.systemMessage, /not blocking/);
  assert.match(codexPayload.systemMessage, /warn-me/);

  await harnessUninstall(vault, "codex", options);
});

test("obsidian plugin sync deploys the built bundle into the vault plugin folder", async () => {
  const vault = await fixtureVault();
  const repoRoot = await mkdtemp(join(tmpdir(), "ipa-obsidian-repo-"));
  const distDir = join(repoRoot, "packages", "obsidian", "dist");
  await mkdir(distDir, { recursive: true });

  // Then: an unbuilt bundle is reported, not silently skipped.
  const missing = await obsidianPluginSync(vault, { repoRoot });
  assert.equal(missing.status, "error");
  assert.equal(missing.reason, "dist_missing");
  assert.equal(missing.operation, "obsidian-sync");

  for (const file of ["main.js", "manifest.json", "styles.css", "versions.json"]) {
    await writeFile(join(distDir, file), `content of ${file}\n`, "utf8");
  }

  // Then: without { install }, a vault that never installed the plugin is left alone.
  const untouched = await obsidianPluginSync(vault, { repoRoot });
  assert.equal(untouched.synced, false);
  assert.equal(untouched.reason, "not_installed");
  assert.equal(existsSync(join(vault, ".obsidian", "plugins", "ipa-obsidian")), false);

  // When: install creates the folder and copies the release assets.
  const installed = await obsidianPluginSync(vault, { repoRoot, install: true });
  assert.equal(installed.synced, true);
  const target = join(vault, ".obsidian", "plugins", "ipa-obsidian");
  assert.match(await readFile(join(target, "main.js"), "utf8"), /content of main\.js/);

  // Then: sync refreshes assets but never touches user settings (data.json).
  await writeFile(join(target, "data.json"), '{"user":"settings"}\n', "utf8");
  await writeFile(join(distDir, "main.js"), "updated bundle\n", "utf8");
  const synced = await obsidianPluginSync(vault, { repoRoot });
  assert.equal(synced.synced, true);
  // Regression: the payload must carry its renderer discriminator — without it
  // the CLI duck-types this into the harness renderer and prints "uninstall".
  assert.equal(synced.operation, "obsidian-sync");
  assert.match(await readFile(join(target, "main.js"), "utf8"), /updated bundle/);
  assert.match(await readFile(join(target, "data.json"), "utf8"), /user/);
});

test("harness update auto-joins new default components and honors --with/--without", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "codex", options);

  // Simulate a manifest written by an older CLI that predates the Stop gate:
  // the component is neither selected nor recorded as explicitly omitted.
  const manifestPath = join(vault, ".ipa", "harness", "codex", "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.components = manifest.components.filter((c) => c !== "hook:formatter-gate");
  manifest.omitted_components = (manifest.omitted_components ?? []).filter((c) => c !== "hook:formatter-gate");
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  // Then: doctor flags the pending new default.
  const doctor = await harnessDoctor(vault, options);
  assert.ok(
    doctor.issues.some((issue) => issue.code === "harness.component_new_default" && /hook:formatter-gate/.test(issue.message)),
    "doctor must flag defaults missing from an older manifest"
  );

  // When: update runs without flags — the new default auto-joins.
  const updated = await harnessUpdate(vault, "codex", options);
  assert.ok(updated.components.includes("hook:formatter-gate"));
  assert.equal(existsSync(join(home, ".codex", "hooks", "ipa-formatter-gate.mjs")), true);

  // When: update --without removes a component and records it as omitted.
  const trimmed = await harnessUpdate(vault, "codex", { ...options, components: { without: ["hook:evidence"] } });
  assert.ok(!trimmed.components.includes("hook:evidence"));
  assert.ok(trimmed.omitted_components.includes("hook:evidence"));
  assert.equal(existsSync(join(home, ".codex", "hooks", "ipa-prompt-evidence.mjs")), false);

  // Then: the omitted component stays out on the next plain update…
  const again = await harnessUpdate(vault, "codex", options);
  assert.ok(!again.components.includes("hook:evidence"));
  assert.deepEqual(again.components_added, []);

  // …until --with brings it back.
  const restored = await harnessUpdate(vault, "codex", { ...options, components: { with: ["hook:evidence"] } });
  assert.ok(restored.components.includes("hook:evidence"));
  assert.equal(existsSync(join(home, ".codex", "hooks", "ipa-prompt-evidence.mjs")), true);

  await harnessUninstall(vault, "codex", options);
});

test("harness update migrates legacy all-component manifests to the lean default", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "codex", {
    ...options,
    components: { with: ["local-skills", "plugin-scaffold", "hook:call-counter", "hook:vault-ref", "hook:evidence"] }
  });
  const manifestPath = join(vault, ".ipa", "harness", "codex", "manifest.json");
  const legacy = JSON.parse(await readFile(manifestPath, "utf8"));
  legacy.version = 1;
  delete legacy.selection_mode;
  await writeFile(manifestPath, JSON.stringify(legacy, null, 2) + "\n", "utf8");

  const updated = await harnessUpdate(vault, "codex", options);
  for (const component of ["local-skills", "plugin-scaffold", "hook:call-counter", "hook:vault-ref", "hook:evidence"]) {
    assert.ok(!updated.components.includes(component), `${component} must not survive legacy default migration`);
  }
  assert.equal(existsSync(join(vault, ".agents", "skills", "ipa-rule", "SKILL.md")), false);
  assert.equal(existsSync(join(home, ".codex", "hooks", "ipa-call-counter.mjs")), false);
});

test("search plugins receive prepared data, config, lookup, phase targeting, and postRank", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "search"), { recursive: true });

  // Channel plugin scoring against ctx.prepared (no body re-normalization),
  // reading its own key from ctx.config and resolving via ctx.lookup.
  await writeFile(
    join(vault, ".ipa", "plugins", "search", "prepared-channel.js"),
    `export const channel = {
      name: "prepared_channel",
      defaultWeight: 1,
      search(ctx) {
        if (ctx.query !== "prepared-probe") return {};
        if (!Array.isArray(ctx.prepared) || !ctx.prepared[0]?.bodyTokenSet) throw new Error("prepared missing");
        if (!ctx.config || typeof ctx.config !== "object") throw new Error("config missing");
        const target = ctx.lookup ? ctx.lookup("Alpha") : null;
        if (!target) throw new Error("lookup missing");
        return { [target.id]: 0.9 };
      }
    };\n`,
    "utf8"
  );
  // postRank plugin: force Beta to the top for one query.
  await writeFile(
    join(vault, ".ipa", "plugins", "search", "boost-beta.js"),
    `export async function postRank(hits, ctx) {
      if (ctx.query !== "prepared-probe") return;
      return [...hits].sort((a, b) => (a.note === "Beta" ? -1 : b.note === "Beta" ? 1 : 0));
    }\n`,
    "utf8"
  );

  const result = await searchVault(vault, "prepared-probe", { showAll: true });
  const alpha = result.results.find((hit) => hit.note === "Alpha");
  assert.ok(alpha, "channel plugin hit must surface");
  assert.ok(alpha.reasons.prepared_channel, "channel reason must be recorded");
  assert.equal(result.results[0].note, "Beta", "postRank must own the final order");

  // Phase declaration: unrecognized phases fall back to base, related/project accepted.
  await writeFile(
    join(vault, ".ipa", "plugins", "search", "related-phase.js"),
    `export const channel = {
      name: "related_extra",
      defaultWeight: 1,
      phase: "related",
      search(ctx) {
        return ctx.query === "phase-probe" ? { Beta: 0.8 } : {};
      }
    };\n`,
    "utf8"
  );
  const phased = await searchVault(vault, "phase-probe", { showAll: true });
  const beta = phased.results.find((hit) => hit.note === "Beta");
  assert.ok(beta?.reasons?.related_extra, "related-phase plugin channel must score in the related pass");

  // Dry-run hands the same context shape as live search.
  const dry = await pluginDryRun(vault, "search", ".ipa/plugins/search/prepared-channel.js", { query: "prepared-probe" });
  assert.ok(dry.results.some((hit) => hit.note === "Alpha"));
});

test("bm25 cache persists across searches and invalidates when a note changes", async () => {
  const vault = await fixtureVault();

  // Cold search builds and persists the index; results captured as reference.
  const cold = await searchVault(vault, "alpha");
  const cachePath = join(vault, ".ipa", "cache", "bm25.bin");
  assert.equal(existsSync(cachePath), true, "bm25 cache must be written after a cold search");

  // Warm search loads the persisted index and must score identically.
  const warm = await searchVault(vault, "alpha");
  assert.deepEqual(warm.results, cold.results, "cached index must reproduce identical results");

  // Editing a note invalidates the cache: new body content must be findable.
  const alphaPath = join(vault, "00 Inbox", "Alpha.md");
  await writeFile(alphaPath, (await readFile(alphaPath, "utf8")) + "\nzebraword unique marker\n", "utf8");
  const after = await searchVault(vault, "zebraword", { showAll: true });
  assert.ok(after.results.some((hit) => hit.note === "Alpha"), "stale bm25 cache must be rebuilt after a note edit");
});

test("read paths accept injected caches without reloading the vault", async () => {
  const vault = await fixtureVault();
  const { mapping } = await readVaultConfig(vault);
  const notes = await loadNotes(vault, mapping);

  // traversal resolves against the injected list — an empty list proves the
  // injection is used instead of an internal reload.
  await assert.rejects(() => traversal(vault, "up", "Alpha", { notes: [] }), /note not found/);
  const up = await traversal(vault, "up", "Alpha", { notes });
  assert.equal(up.note, "Alpha");

  // suggestLinks with a host-cached context matches the self-built path.
  const context = await prepareSearchContext(vault, notes);
  const injected = await suggestLinks(vault, "Alpha", { context });
  const fresh = await suggestLinks(vault, "Alpha");
  assert.deepEqual(injected, fresh);

  // viewNote resolves the target through injected notes.
  const view = await viewNote(vault, "Alpha", { notes });
  assert.ok(String(view).includes("Alpha"));
});

test("bm25 incremental rebuild matches a full rebuild after edit, add, and delete", async () => {
  const vault = await fixtureVault();
  const cachePath = join(vault, ".ipa", "cache", "bm25.bin");

  // Given: a warm persisted index for the original vault shape.
  await searchVault(vault, "Alpha", { threshold: 0, maxResults: 5 });
  assert.equal(existsSync(cachePath), true);

  // When: one note is edited, one added, one deleted.
  const alphaPath = join(vault, "00 Inbox", "Alpha.md");
  await writeFile(alphaPath, `${await readFile(alphaPath, "utf8")}\nzebraword incremental line\n`, "utf8");
  await writeFile(
    join(vault, "00 Inbox", "Gamma Fresh.md"),
    "---\ndate_created: 2026/07/04 (Sat) 10:00:00\ndate_modified: 2026/07/04 (Sat) 10:00:00\nref: []\ntags: []\ntype: note\n---\n감마 신규 노트 gamma fresh token\n",
    "utf8"
  );
  await rm(join(vault, "00 Inbox", "Beta.md"), { force: true });

  // Then: the incremental path (stale cache present) and a cold full rebuild
  // produce identical rankings and scores for every query.
  const queries = ["Alpha", "gamma", "zebraword", "감마 신규", "Beta"];
  const incremental = await searchVaultMany(vault, queries, { threshold: 0, maxResults: 10 });
  await rm(cachePath, { force: true });
  const full = await searchVaultMany(vault, queries, { threshold: 0, maxResults: 10 });
  assert.deepEqual(
    incremental.queries.map((item) => item.results),
    full.queries.map((item) => item.results)
  );
});

test("searchVaultMany runs several queries against one prepared context", async () => {
  const vault = await fixtureVault();
  const many = await searchVaultMany(vault, ["Alpha", "Beta"], { showAll: true });
  assert.equal(many.count, 2);
  assert.equal(many.queries[0].query, "Alpha");
  assert.equal(many.queries[1].query, "Beta");
  assert.ok(many.queries[0].results.some((hit) => hit.note === "Alpha"));
  assert.ok(many.queries[1].results.some((hit) => hit.note === "Beta"));

  // Per-query output must match a standalone search of the same query.
  const single = await searchVault(vault, "Alpha", { showAll: true });
  assert.deepEqual(many.queries[0].results, single.results);
});

test("doctor --check runs a single check and rejects unknown names", async () => {
  const vault = await fixtureVault();
  await rm(join(vault, ".ipa", "config.yaml"), { force: true });
  await mkdir(join(vault, ".ipa", "cache"), { recursive: true });
  await writeFile(join(vault, ".ipa", "cache", "stale.json"), JSON.stringify({ path: vault }), "utf8");

  const full = await doctor(vault);
  assert.ok(full.issues.some((issue) => issue.code === "doctor.config.missing"));
  assert.ok(full.issues.some((issue) => issue.code === "doctor.cache.absolute_path"));

  const cacheOnly = await doctor(vault, { check: "cache" });
  assert.ok(cacheOnly.issues.length >= 1);
  assert.ok(cacheOnly.issues.every((issue) => issue.code.startsWith("doctor.cache.")));

  const configOnly = await doctor(vault, { check: "config" });
  assert.deepEqual(configOnly.issues.map((issue) => issue.code), ["doctor.config.missing"]);
  assert.match(configOnly.issues[0].message, /ipa config init/);

  await assert.rejects(doctor(vault, { check: "nope" }), /unknown doctor check: nope/);
});

test("config init writes the default mapping, honors folder overrides and --force", async () => {
  const vault = await fixtureVault();
  await rm(join(vault, ".ipa", "config.yaml"), { force: true });

  const created = await configInit(vault);
  assert.equal(created.created, true);
  assert.equal(created.overwritten, false);
  assert.deepEqual(created.next_steps, ["ipa doctor", "ipa convention"]);
  const written = await readFile(join(vault, ".ipa", "config.yaml"), "utf8");
  // Comment guides the human/agent to match folders to the vault, not vice versa.
  assert.match(written, /폴더 이름을 볼트에 맞추세요/);

  // config init also seeds an empty operating-rules fragment so onboarding has
  // a place to write policy that has no config slot.
  const fragmentPath = join(vault, ".ipa", "harness", "fragments", "prompt.md");
  assert.equal(created.fragment_created, true);
  assert.equal(created.fragment_path, ".ipa/harness/fragments/prompt.md");
  const fragment = await readFile(fragmentPath, "utf8");
  assert.match(fragment, /## Vault Operating Rules/);
  assert.match(fragment, /ipa harness update <target>/);
  // A second config init must never overwrite the vault-owned fragment.
  await writeFile(fragmentPath, "작업 문서는 99 Workbench에 둔다.\n", "utf8");
  const reinit = await configInit(vault, { force: true });
  assert.equal(reinit.fragment_created, false);
  assert.equal(await readFile(fragmentPath, "utf8"), "작업 문서는 99 Workbench에 둔다.\n");

  // The written config round-trips to the shipped defaults (single source of truth).
  const { mapping } = await readVaultConfig(vault);
  assert.equal(mapping.refs, "ref");
  assert.equal(mapping.note_type, "type");
  assert.equal(mapping.inbox_dir, "00 Inbox");
  assert.equal(mapping.project_dir, "01 Project");
  assert.equal(mapping.archive_dir, "02 Archive");
  assert.equal(mapping.date_format, "YYYY/MM/DD (ddd) HH:mm:ss");
  assert.deepEqual(mapping.exclude, []);

  // Refuses to clobber an existing config without --force.
  await assert.rejects(configInit(vault), /already exists.*--force/s);

  // Folder overrides land in the mapping; --force overwrites.
  const forced = await configInit(vault, { force: true, inbox: "Inbox", project: "Projects", archive: "Archive" });
  assert.equal(forced.created, false);
  assert.equal(forced.overwritten, true);
  assert.equal(forced.inbox, "Inbox");
  const remapped = await readVaultConfig(vault);
  assert.equal(remapped.mapping.inbox_dir, "Inbox");
  assert.equal(remapped.mapping.project_dir, "Projects");
  assert.equal(remapped.mapping.archive_dir, "Archive");
});

test("plugin doctor attributes issues to the failing plugin path", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "rules"), { recursive: true });
  await writeFile(join(vault, ".ipa", "plugins", "rules", "broken.js"), "export const nope = {", "utf8");
  const report = await pluginDoctor(vault);
  assert.equal(report.status, "error");
  const broken = report.issues.find((issue) => issue.code === "plugin.load_failed");
  assert.ok(broken, JSON.stringify(report.issues));
  assert.match(broken.path ?? "", /broken\.js/);
});

test("plugin doctor flags a fix rule that keeps changing its own output", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "rules"), { recursive: true });
  await writeFile(
    join(vault, ".ipa", "plugins", "rules", "fixes.js"),
    `export const rules = [
      { code: "sample.settles", fix: (note) => note.id === "Alpha" ? note.raw.replace("Alpha mentions Beta", "Alpha formatted Beta") : null },
      { code: "sample.grows", fix: (note) => note.id === "Alpha" ? note.raw + "!" : null },
      { code: "sample.on_apply", fix: (note, ctx) => ctx.apply ? note.raw + "?" : null }
    ];\n`,
    "utf8"
  );
  const report = await pluginDoctor(vault);
  const unstable = report.issues.filter((issue) => issue.code === "rule.unstable_fix");
  // Only the rule that rewrites its own output is reported; apply-gated rules
  // never run in the in-memory check.
  assert.deepEqual(unstable.map((issue) => issue.message.match(/fix rule (\S+)/)[1]), ["sample.grows"], JSON.stringify(unstable));
  assert.equal(unstable[0].path, ".ipa/plugins/rules/fixes.js");
  assert.match(unstable[0].message, /\(Alpha\)/);
  assert.equal(report.status, "ok", "an unstable fix is a warning, not a broken plugin");
});

test("harness doctor flags an invalid vault plugin as harness.plugin_invalid", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "claude", options);

  // Given: a clean vault (only the disabled _example plugins) — no plugin issues.
  const clean = await harnessDoctor(vault, options);
  assert.ok(
    !(clean.issues ?? []).some((issue) => issue.code === "harness.plugin_invalid"),
    JSON.stringify(clean.issues)
  );

  // When: an enabled gate plugin is syntactically broken (the same class of file
  // that feeds the session gate hooks).
  await mkdir(join(vault, ".ipa", "plugins", "gates"), { recursive: true });
  await writeFile(join(vault, ".ipa", "plugins", "gates", "broken.js"), "export default { name: 'x', check() {", "utf8");

  // Then: harness doctor surfaces it (fed by plugin doctor) without crashing.
  const report = await harnessDoctor(vault, options);
  const invalid = (report.issues ?? []).filter((issue) => issue.code === "harness.plugin_invalid");
  assert.ok(invalid.length >= 1, JSON.stringify(report.issues));
  assert.match(invalid[0].message, /broken\.js/);

  await harnessUninstall(vault, "claude", options);
});

test("harness doctor flags installed hook scripts that lost their hooks-config registration", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "codex", options);

  let report = await harnessDoctor(vault, options);
  assert.ok(
    report.issues.every((issue) => !issue.code.includes("_hook_unregistered") && issue.code !== "harness.hooks_config_invalid"),
    JSON.stringify(report.issues)
  );

  const hooksConfigPath = join(home, ".codex", "hooks.json");
  const config = JSON.parse(await readFile(hooksConfigPath, "utf8"));
  config.hooks.Stop = (config.hooks.Stop ?? []).filter(
    (group) => !(group.hooks ?? []).some((hook) => (hook.command ?? "").includes("ipa-formatter-gate.mjs"))
  );
  await writeFile(hooksConfigPath, JSON.stringify(config, null, 2), "utf8");

  report = await harnessDoctor(vault, options);
  const unregistered = report.issues.filter((issue) => issue.code === "harness.global_formatter-gate_hook_unregistered");
  assert.equal(unregistered.length, 1, JSON.stringify(report.issues));
  assert.equal(unregistered[0].target, "codex");
  assert.match(unregistered[0].message, /ipa harness update codex/);

  await writeFile(hooksConfigPath, "{ not json", "utf8");
  report = await harnessDoctor(vault, options);
  assert.ok(report.issues.some((issue) => issue.code === "harness.hooks_config_invalid"));
  assert.equal(report.status, "error");
});

test("harness doctor detects a removed vault-local prompt block", async () => {
  const vault = await fixtureVault();
  const home = await mkdtemp(join(tmpdir(), "ipa-harness-home-"));
  const options = { homeDir: home, profile: "ipa-test" };
  await harnessInstall(vault, "codex", options);

  const localPrompt = join(vault, "AGENTS.md");
  const text = await readFile(localPrompt, "utf8");
  await writeFile(
    localPrompt,
    text.replace(/<!-- IPA_HARNESS_MANAGED_BEGIN:ipa-harness -->[\s\S]*?<!-- IPA_HARNESS_MANAGED_END:ipa-harness -->/, ""),
    "utf8"
  );

  const report = await harnessDoctor(vault, options);
  const missing = report.issues.filter((issue) => issue.code === "harness.local_prompt_missing");
  assert.equal(missing.length, 1, JSON.stringify(report.issues));
  assert.match(missing[0].message, /IPA harness block/);
});

test("mapping.date_format drives all core date stamps", async () => {
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  await writeFile(
    configPath,
    (await readFile(configPath, "utf8")).replace("  folders:", "  date_format: \"YYYY-MM-DD HH:mm:ss\"\n  folders:"),
    "utf8"
  );
  const draft = join(vault, ".tmp-draft.md");
  await writeFile(draft, "# Custom Date\n\nBody\n", "utf8");
  await inboxAdd(vault, draft, { title: "Custom Date" });
  const { mapping } = await readVaultConfig(vault);
  const raw = await readFile(join(vault, "00 Inbox", "Custom Date.md"), "utf8");
  assert.match(raw, new RegExp(`${mapping.created_at}: "?\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}`));
  assert.match(raw, new RegExp(`${mapping.updated_at}: "?\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}`));

  // note set syncs updated_at through the same configured format
  await setNoteField(vault, "Custom Date", "ref", { add: ["🔖 Topic Index"], apply: true });
  const after = await readFile(join(vault, "00 Inbox", "Custom Date.md"), "utf8");
  assert.match(after, new RegExp(`${mapping.updated_at}: "?\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}`));
});

test("validator honors custom mapping.date_format for date values", async () => {
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  await writeFile(
    configPath,
    (await readFile(configPath, "utf8")).replace("  folders:", "  date_format: \"DD.MM.YYYY HH:mm\"\n  folders:"),
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "CustomOk.md"),
    "---\ndate_created: 10.05.2026 00:00\ndate_modified: 10.05.2026 00:00\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# CustomOk\n\nBody\n",
    "utf8"
  );
  // A date in the previous (default) convention no longer matches the vault's
  // declared format and must be flagged.
  await writeFile(
    join(vault, "00 Inbox", "CustomBad.md"),
    "---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# CustomBad\n\nBody\n",
    "utf8"
  );
  const issues = (await validateVault(vault)).issues
    .filter((item) => item.code === "ipa.frontmatter.date_format");
  assert.equal(issues.some((item) => item.note === "CustomOk"), false, "date in the declared format must pass");
  assert.equal(issues.some((item) => item.note === "CustomBad"), true, "date in a foreign format must be flagged");
});

test("validDateValue leaves default config behavior unchanged", async () => {
  const vault = await fixtureVault();
  await writeFile(
    join(vault, "00 Inbox", "DefaultOk.md"),
    "---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# DefaultOk\n\nBody\n",
    "utf8"
  );
  // ISO stays accepted when both fields use it consistently (legacy escape hatch).
  await writeFile(
    join(vault, "00 Inbox", "DefaultIso.md"),
    "---\ndate_created: 2026-05-10T00:00:00.000Z\ndate_modified: 2026-05-10T00:00:00.000Z\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# DefaultIso\n\nBody\n",
    "utf8"
  );
  await writeFile(
    join(vault, "00 Inbox", "DefaultBad.md"),
    "---\ndate_created: not-a-date\ndate_modified: not-a-date\nref: [\"[[🔖 Topic Index]]\"]\ntags: []\ntype: note\n---\n# DefaultBad\n\nBody\n",
    "utf8"
  );
  const issues = (await validateVault(vault)).issues
    .filter((item) => item.code === "ipa.frontmatter.date_format");
  assert.equal(issues.some((item) => item.note === "DefaultOk"), false);
  assert.equal(issues.some((item) => item.note === "DefaultIso"), false);
  assert.equal(issues.some((item) => item.note === "DefaultBad"), true);
});

test("core-stamped date under a custom format validates clean", async () => {
  const vault = await fixtureVault();
  const configPath = join(vault, ".ipa", "config.yaml");
  await writeFile(
    configPath,
    (await readFile(configPath, "utf8")).replace("  folders:", "  date_format: \"DD.MM.YYYY HH:mm\"\n  folders:"),
    "utf8"
  );
  const draft = join(vault, ".tmp-roundtrip.md");
  await writeFile(draft, "# RoundTrip\n\nBody\n", "utf8");
  await inboxAdd(vault, draft, { title: "RoundTrip" });
  const { mapping } = await readVaultConfig(vault);
  const raw = await readFile(join(vault, "00 Inbox", "RoundTrip.md"), "utf8");
  assert.match(raw, new RegExp(`${mapping.created_at}: "?\\d{2}\\.\\d{2}\\.\\d{4} \\d{2}:\\d{2}`));
  const issues = (await validateVault(vault)).issues
    .filter((item) => item.code === "ipa.frontmatter.date_format" && item.note === "RoundTrip");
  assert.equal(issues.length, 0, "a date the core itself stamped must never fail its own validator");
});

test("link.ignored_headings and link.stopwords extend link-suggest vocabulary from config", async () => {
  const vault = await fixtureVault();
  const body = (heading) => `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: ["[[🔖 Topic Index]]"]\ntags: []\ntype: note\n---\n# Source Note\n\n## ${heading}\n\nGamma Delta uniquefeature pipeline orchestration details repeated here for weighting.\n`;
  await writeFile(join(vault, "00 Inbox", "Vocab Target.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: ["[[🔖 Topic Index]]"]\ntags: []\ntype: note\n---\n# Vocab Target\n\nGamma Delta uniquefeature pipeline orchestration reference document.\n`, "utf8");
  await writeFile(join(vault, "00 Inbox", "Vocab Source.md"), body("업무 메모"), "utf8");

  const before = await suggestLinks(vault, "Vocab Source");
  const hadTarget = before.suggestions.some((item) => item.target === "Vocab Target");
  assert.equal(hadTarget, true, "semantic suggestion should surface before heading is ignored");

  const configPath = join(vault, ".ipa", "config.yaml");
  await writeFile(configPath, `${await readFile(configPath, "utf8")}link:\n  ignored_headings: [업무 메모]\n`, "utf8");
  const after = await suggestLinks(vault, "Vocab Source");
  const semanticAfter = after.suggestions.filter((item) => item.target === "Vocab Target" && item.sources.some((source) => source.reason === "semantic_search_match"));
  assert.equal(semanticAfter.length, 0, "ignored heading must drop semantic suggestions sourced under it");
});

test("plugin rules receive the vault config through RuleContext", async () => {
  const vault = await fixtureVault();
  await mkdir(join(vault, ".ipa", "plugins", "rules"), { recursive: true });
  const rulePath = join(vault, ".ipa", "plugins", "rules", "config-probe.js");
  await writeFile(rulePath, `
export default {
  code: "vault.test.config_probe",
  severity: "info",
  checkNote(note, ctx) {
    if (note.id !== "Alpha") return null;
    const probe = ctx.config?.test?.file ? "config-present" : "config-missing";
    return { message: probe };
  }
};
`, "utf8");
  const result = await pluginDryRun(vault, "rules", ".ipa/plugins/rules/config-probe.js", { note: "Alpha" });
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].message, "config-present");
});

test("scaffolded plugin type contract documents the graph helpers", async () => {
  const vault = await fixtureVault();
  const init = await pluginInit(vault, { examples: true });
  assert.ok(init.created.includes(".ipa/plugins/rules/_example-overfull-index.js"));
  const contract = await readFile(join(vault, ".ipa", "plugins", "types", "ipa-plugin.d.ts"), "utf8");
  assert.match(contract, /childCount: \(note: Note\) => number;/);
  assert.match(contract, /backlinkCount: \(note: Note\) => number;/);
});

test("shipped over-full index example rule fires via ctx.childCount", async () => {
  const vault = await fixtureVault();
  await pluginInit(vault, { examples: true });
  const rulePath = ".ipa/plugins/rules/_example-overfull-index.js";

  // Build a fresh index with 21 children (> the example's MAX_CHILDREN of 20).
  await writeFile(
    join(vault, "01 Project", "🔖 Big Index.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref:\n  - "[[🏷️ Topic Root]]"\ntags:\n  - index\ntype: index\n---\n# Big Index\n`,
    "utf8"
  );
  for (let i = 0; i < 21; i++) {
    await writeFile(
      join(vault, "00 Inbox", `Child ${i}.md`),
      `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref:\n  - "[[🔖 Big Index]]"\ntags:\n  - note\ntype: note\n---\n# Child ${i}\n`,
      "utf8"
    );
  }

  const overFull = await pluginDryRun(vault, "rules", rulePath, { note: "🔖 Big Index" });
  assert.equal(overFull.issues.length, 1, JSON.stringify(overFull.issues));
  assert.equal(overFull.issues[0].code, "vault.index.over_full");
  assert.match(overFull.issues[0].message, /21 children/);

  // The fixture's own index has 2 children — under threshold, so silent.
  const underThreshold = await pluginDryRun(vault, "rules", rulePath, { note: "🔖 Topic Index" });
  assert.equal(underThreshold.issues.length, 0, JSON.stringify(underThreshold.issues));

  // A plain note is never an index, so the rule ignores it.
  const nonIndex = await pluginDryRun(vault, "rules", rulePath, { note: "Alpha" });
  assert.equal(nonIndex.issues.length, 0, JSON.stringify(nonIndex.issues));
});

test("validateVault --note scoping filters issues to the requested notes", async () => {
  const vault = await fixtureVault();
  // A note with a guaranteed IPA invariant issue: unresolved ref target.
  await writeFile(
    join(vault, "00 Inbox", "Scoped.md"),
    `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: ["[[Missing Target]]"]\ntags: []\ntype: note\n---\n# Scoped\n\nBody\n`,
    "utf8"
  );
  const scoped = await validateVault(vault, null, { notes: ["Scoped"] });
  assert.deepEqual(scoped.scope_notes, ["Scoped"]);
  assert.ok(scoped.issues.length >= 1, "scoped note issues reported");
  assert.ok(scoped.issues.every((item) => item.note === "Scoped" || item.path?.includes("Scoped")), JSON.stringify(scoped.issues));

  const other = await validateVault(vault, null, { notes: ["Alpha"] });
  assert.equal(other.issues.some((item) => item.note === "Scoped"), false, "other-note scope must not include Scoped issues");

  await assert.rejects(() => validateVault(vault, null, { notes: ["존재하지 않는 노트"] }), /note not found/);
});

test("renameNote rewrites only wikilinks whose target is exactly the renamed note", async () => {
  const vault = await fixtureVault();
  const sibling = `---\ndate_created: 2026/05/10 (Sun) 00:00:00\ndate_modified: 2026/05/10 (Sun) 00:00:00\nref: ["[[🔖 Topic Index]]"]\ntags: []\ntype: index\n---\n# Topic Index 2\n`;
  await writeFile(join(vault, "01 Project", "🔖 Topic Index 2.md"), sibling, "utf8");
  const body = "[[🔖 Topic Index]] [[🔖 Topic Index|목차]] [[🔖 Topic Index#Links]] ![[🔖 Topic Index]] [[01 Project/🔖 Topic Index]]\n[[🔖 Topic Index 2]] 🔖 Topic Index 언급\n";
  await writeFile(join(vault, "00 Inbox", "Gamma.md"), `---\nref: ["[[🔖 Topic Index 2]]"]\ntags: []\ntype: note\n---\n${body}`, "utf8");
  await writeFile(join(vault, "00 Inbox", "Delta.md"), "---\ntype: note\n---\n🔖 Topic Index 를 평문으로만 언급한다.\n", "utf8");

  const plan = await renameNote(vault, "🔖 Topic Index", "🏷️ Topic Hub", false);
  const planned = plan.changes.filter((item) => item.path).map((item) => item.path).sort();
  assert.deepEqual(planned, ["00 Inbox/Alpha.md", "00 Inbox/Beta.md", "00 Inbox/Gamma.md", "01 Project/🔖 Topic Index 2.md"]);

  await renameNote(vault, "🔖 Topic Index", "🏷️ Topic Hub", true);
  assert.ok(existsSync(join(vault, "01 Project", "🏷️ Topic Hub.md")));
  assert.match(await readFile(join(vault, "00 Inbox", "Alpha.md"), "utf8"), /"\[\[🏷️ Topic Hub\]\]"/);
  assert.equal(
    await readFile(join(vault, "00 Inbox", "Gamma.md"), "utf8"),
    `---\nref: ["[[🔖 Topic Index 2]]"]\ntags: []\ntype: note\n---\n[[🏷️ Topic Hub]] [[🏷️ Topic Hub|목차]] [[🏷️ Topic Hub#Links]] ![[🏷️ Topic Hub]] [[01 Project/🏷️ Topic Hub]]\n[[🔖 Topic Index 2]] 🔖 Topic Index 언급\n`
  );
  assert.equal(await readFile(join(vault, "01 Project", "🔖 Topic Index 2.md"), "utf8"), sibling.replace('ref: ["[[🔖 Topic Index]]"]', 'ref: ["[[🏷️ Topic Hub]]"]'));
  assert.match(await readFile(join(vault, "00 Inbox", "Delta.md"), "utf8"), /🔖 Topic Index 를 평문으로만/);
});

test("parseYaml reads a key with no value and no children as null", () => {
  const parsed = parseYaml("obsidianUIMode:\nref:\n  - \"[[A]]\"\ntags:\ntype: note\nnested:\n  child: 1\n");
  assert.deepEqual(parsed, { obsidianUIMode: null, ref: ["[[A]]"], tags: null, type: "note", nested: { child: 1 } });
});

test("inline tags skip numeric-only hashes and YAML keeps numeric-looking text as strings", () => {
  const doc = new MarkdownDocument("---\ntype: note\n---\n'개선' PR(#311)로 병합했습니다. #todo #ai_1355\n");
  assert.deepEqual(doc.inlineTags().map((item) => item.tag), ["todo", "ai_1355"]);
  assert.deepEqual(parseYaml(dumpYaml({ tags: ["330", "true", "scrum"] })), { tags: ["330", "true", "scrum"] });
});
