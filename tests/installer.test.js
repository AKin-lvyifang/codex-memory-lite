"use strict";

const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { parse } = require("smol-toml");

const root = path.join(__dirname, "..");
const cli = path.join(root, "bin", "codex-memory-lite.js");
const { fingerprint } = require("../lib/changes");
const { pathsFor } = require("../lib/installer");

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

function json(file, data) {
  write(file, JSON.stringify(data, null, 2) + "\n");
}

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "memory-lite-test-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "Personal Home");
  const codexHome = path.join(base, "Codex Home");
  fs.mkdirSync(home);
  const paths = pathsFor(codexHome, home);
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: codexHome };
  return { base, home, codexHome, paths, env, files: paths.targets };
}

function call(f, args, expected = 0) {
  const result = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd: f.base, env: f.env, encoding: "utf8" });
  assert.equal(result.status, expected, result.stderr + result.stdout);
  return result.stdout ? JSON.parse(result.stdout) : result.stderr;
}

function v2File(file) {
  return execFileSync("git", ["show", `v2.0.0:${file}`], { cwd: root });
}

function legacy(f, { layout = "tables", editSkill = false } = {}) {
  const v2Skill = path.join(f.files.legacySkill, "SKILL.md");
  const engine = path.join(f.files.legacySkill, "scripts", "memory-hook.js");
  write(v2Skill, Buffer.concat([v2File("skills/codex-memory/SKILL.md"), Buffer.from(editSkill ? "\nMy notes\n" : "")]));
  write(engine, v2File("skills/codex-memory/scripts/memory-hook.js"));
  write(f.files.bootstrap, v2File("ai/hooks/codex-memory-bootstrap-first-prompt.js"));
  json(f.files.runtime, { installed_version: "2.0.0", enabled: true, project_roots: ["a-fake-project"], custom: true });
  const handler = (command) => ({ type: "command", command });
  const node = (file) => handler(`node "${file.replace(/\\/g, "\\\\")}"`);
  const project = path.join(f.base, "project", ".codex-memory");
  write(path.join(project, "current.md"), "User's progress\n");
  write(path.join(project, ".runtime", "payload"), Buffer.from([0, 32, 255]));
  json(f.files.hooks, { metadata: "keep", hooks: {
    UserPromptSubmit: [
      { hooks: [node(f.files.bootstrap), handler("printf disabled")] },
      { hooks: [node(engine)] },
      { hooks: [handler("printf keep")] },
    ],
    Stop: [{ hooks: [node(engine)] }],
  } });
  const prefix = `${f.files.hooks}:user_prompt_submit:`;
  const header = (key) => `[hooks.state.${JSON.stringify(key)}]`;
  const toml = layout === "tables"
    ? [
      "# keep comment", "[features]", "hooks = true",
      header(prefix + "0:0"), "enabled = true", 'trusted_hash = "legacy"',
      header("file:" + prefix + "0:0"), 'trusted_hash = "legacy-alias"',
      header(prefix + "0:1"), "enabled = false", 'trusted_hash = "disabled-own"',
      header(prefix + "2:0"), 'trusted_hash = "untouched"',
      "[mcp_servers.example]", 'command = "keep"',
    ].join("\n") + "\n"
    : `[hooks.state]\n${JSON.stringify(prefix + "0:0")} = { enabled=true }\n`;
  write(f.files.toml, toml);
  return { project, prefix };
}

test("fresh install, custom Codex home, doctor, and ownership-aware uninstall", (t) => {
  const f = fixture(t);
  const old = "Existing rules without newline";
  write(f.files.agents, old);
  write(f.paths.override, "This file takes precedence\n");
  const unusedHome = path.join(f.base, "unused");
  f.env.CODEX_HOME = unusedHome;
  const options = [`--codex-home=${f.codexHome}`];
  assert(call(f, ["install", "--dry-run", ...options]).dryRun);
  assert(!fs.existsSync(f.files.skill));
  const result = call(f, ["install", ...options]);
  assert(result.warnings.some((line) => line.includes("override")));
  assert(!fs.existsSync(unusedHome));
  const installed = fs.readFileSync(f.files.agents, "utf8");
  assert.equal(installed.match(/codex-memory-lite:start/g).length, 1);
  assert.equal(call(f, ["install", ...options]).backup, null);
  const beforeDoctor = fingerprint(f.codexHome);
  assert(call(f, ["doctor", ...options]).healthy);
  assert.equal(fingerprint(f.codexHome), beforeDoctor);
  assert(!fs.existsSync(f.files.toml));
  call(f, ["uninstall", ...options]);
  assert(!fs.existsSync(f.files.skill));
  assert.equal(fs.readFileSync(f.files.agents, "utf8"), old);
});

test("manual installation and edited CLI files survive uninstall", (t) => {
  const f = fixture(t);
  const source = path.join(root, "skills", "codex-memory");
  fs.mkdirSync(path.dirname(f.files.skill), { recursive: true });
  fs.cpSync(source, f.files.skill, { recursive: true });
  call(f, ["install", "--no-rules"]);
  call(f, ["uninstall"]);
  assert.equal(fingerprint(f.files.skill), fingerprint(source));
  fs.rmSync(f.files.skill, { recursive: true });
  call(f, ["install"]);
  fs.appendFileSync(path.join(f.files.skill, "SKILL.md"), "My edit\n");
  fs.appendFileSync(f.files.agents, "My notes\n");
  call(f, ["uninstall"]);
  assert(fs.existsSync(f.files.skill));
  assert.equal(fs.readFileSync(f.files.agents, "utf8"), "My notes\n");
});

test("v2 detection, preview, mixed Hook state, repeat, and byte-for-byte rollback", (t) => {
  const f = fixture(t);
  const { project, prefix } = legacy(f, { editSkill: true });
  const before = Object.fromEntries(Object.entries(f.files).map(([key, file]) => [key, fingerprint(file)]));
  const projectBefore = fingerprint(project);
  assert(call(f, ["install"], 1).migrationRequired);
  assert(call(f, ["migrate-v2", "--dry-run"]).dryRun);
  assert(!fs.existsSync(f.paths.backups));
  const migration = call(f, ["migrate-v2"]);
  assert(migration.warnings.some((line) => line.includes("/hooks")));
  const hooks = JSON.parse(fs.readFileSync(f.files.hooks, "utf8"));
  assert.deepEqual(hooks.hooks.UserPromptSubmit.map((group) => group.hooks.map((handler) => handler.command)),
    [["printf disabled"], [], ["printf keep"]]);
  assert.equal(hooks.metadata, "keep");
  const toml = parse(fs.readFileSync(f.files.toml, "utf8"));
  assert.equal(toml.features.hooks, true);
  assert.deepEqual({ ...toml.hooks.state[prefix + "0:0"] }, { enabled: false });
  assert.equal(toml.hooks.state[prefix + "0:1"], undefined);
  assert.equal(toml.hooks.state["file:" + prefix + "0:0"], undefined);
  assert.equal(toml.hooks.state[prefix + "2:0"].trusted_hash, "untouched");
  assert.equal(toml.mcp_servers.example.command, "keep");
  assert.deepEqual(JSON.parse(fs.readFileSync(f.files.runtime)), {
    installed_version: "2.0.0", enabled: false, project_roots: ["a-fake-project"], custom: true,
  });
  assert(!fs.existsSync(f.files.legacySkill));
  assert(!fs.existsSync(f.files.bootstrap));
  assert.match(fs.readFileSync(path.join(migration.backup, "before", "legacySkill", "SKILL.md"), "utf8"), /My notes/);
  assert.equal(call(f, ["update"]).backup, null);
  assert(call(f, ["doctor"]).healthy);
  assert.equal(fingerprint(project), projectBefore);
  assert(call(f, ["rollback", "--backup", migration.backup, "--dry-run"]).dryRun);
  const migratedRules = fs.readFileSync(f.files.agents);
  fs.appendFileSync(f.files.agents, "New edit\n");
  assert.match(call(f, ["rollback", "--backup", migration.backup], 1), /Changed since backup/);
  assert(!fs.existsSync(f.files.legacySkill));
  write(f.files.agents, migratedRules);
  call(f, ["rollback", "--backup", migration.backup]);
  call(f, ["rollback", "--backup", migration.backup]);
  assert.deepEqual(Object.fromEntries(Object.entries(f.files).map(([key, file]) => [key, fingerprint(file)])), before);
  assert.equal(fingerprint(project), projectBefore);
});

test("ambiguous Skill or TOML stops before touching installation files", (t) => {
  const f = fixture(t);
  legacy(f, { layout: "inline" });
  const before = fingerprint(f.files.hooks);
  assert.match(call(f, ["migrate-v2"], 1), /manual review/);
  assert.equal(fingerprint(f.files.hooks), before);
  assert(!fs.existsSync(f.files.skill));
  fs.rmSync(f.files.legacySkill, { recursive: true });
  write(path.join(f.files.legacySkill, "SKILL.md"), "Unrelated custom Skill");
  assert.match(call(f, ["migrate-v2"], 1), /no matching v2 files/);
  assert.equal(fingerprint(f.files.hooks), before);
});

test("symbolic links at owned paths are left alone", (t) => {
  const f = fixture(t);
  const other = path.join(f.base, "other");
  write(other, "Existing rules");
  fs.mkdirSync(f.codexHome);
  fs.symlinkSync(other, f.files.agents);
  assert.match(call(f, ["install"], 1), /symbolic link/);
  assert.equal(fs.readFileSync(other, "utf8"), "Existing rules");
  assert(!fs.existsSync(f.files.skill));
});
