#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const release = path.join(root, "release");
const basename = `codex-memory-lite-${version}`;
const stable = "codex-memory-lite.tgz";
const versioned = `${basename}.tgz`;
const zip = `${basename}.zip`;
const assets = [stable, versioned, zip];

function run(command, args, options = {}) {
  return execFileSync(command, args, { cwd: root, encoding: "utf8", timeout: 120000, ...options }).trim();
}

const forbidden = /(?:^|\/)(?:\.git|\.codex-memory|node_modules|tests?|release|AGENTS\.md|\.env[^/]*)(?:\/|$)/i;
const patterns = [
  /\/(?:Users|home)\/[\w.-]+\b/i,
  /[A-Z]:\\Users\\[\w.-]+\b/i,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\b(?:gh[oprsu]_|github_pat_)[A-Za-z0-9_]{20,}\b/,
  /\bAKIA[A-Z0-9]{16}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];
const privateTerms = process.env.RELEASE_PRIVATE_TERMS_FILE
  ? fs.readFileSync(process.env.RELEASE_PRIVATE_TERMS_FILE, "utf8").split(/\r?\n/).filter(Boolean)
  : [];

function scan(base, relative, source = false) {
  if (!source || !relative.startsWith("tests/")) assert.doesNotMatch(relative, forbidden);
  const file = path.join(base, relative);
  assert(fs.lstatSync(file).isFile(), `Expected regular file: ${relative}`);
  const bytes = fs.readFileSync(file);
  if (!bytes.includes(0)) {
    const content = bytes.toString("utf8");
    assert(!patterns.some((pattern) => pattern.test(content)), `Private path or credential pattern: ${relative}`);
    assert(!privateTerms.some((term) => (relative + "\n" + content).toLowerCase().includes(term.toLowerCase())),
      `Private term: ${relative}`);
  }
  return createHash("sha256").update(bytes).digest("hex");
}

function walk(base, dir = "") {
  const files = new Map();
  for (const entry of fs.readdirSync(path.join(base, dir), { withFileTypes: true })) {
    const relative = dir ? `${dir}/${entry.name}` : entry.name;
    assert.doesNotMatch(relative, forbidden);
    if (entry.isDirectory()) {
      for (const [name, hash] of walk(base, relative)) files.set(name, hash);
    } else {
      files.set(relative, scan(base, relative));
    }
  }
  return files;
}

function listEntries(entries, prefix) {
  for (const entry of entries.split("\n")) {
    assert(entry === prefix || entry.startsWith(prefix + "/"), `Unexpected archive prefix: ${entry}`);
    assert(!entry.split("/").includes(".."), `Unsafe archive path: ${entry}`);
    assert.doesNotMatch(entry, forbidden);
  }
}

const source = run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"])
  .split("\0").filter(Boolean);
for (const file of new Set(source)) scan(root, file, true);
console.log(`Scanned ${new Set(source).size} source files for private paths and credentials.`);

const sums = fs.readFileSync(path.join(release, "SHA256SUMS"), "utf8").trim().split("\n");
assert.equal(sums.length, assets.length);
for (const asset of assets) {
  const hash = createHash("sha256").update(fs.readFileSync(path.join(release, asset))).digest("hex");
  assert(sums.includes(`${hash}  ${asset}`), `Wrong checksum for ${asset}`);
}
assert(fs.readFileSync(path.join(release, stable)).equals(fs.readFileSync(path.join(release, versioned))));
listEntries(run("tar", ["-tzf", path.join(release, versioned)]), "package");
listEntries(run("unzip", ["-Z1", path.join(release, zip)]), basename);

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "memory-lite-release-"));
try {
  const tarRoot = path.join(temporary, "tar");
  const zipRoot = path.join(temporary, "zip");
  fs.mkdirSync(tarRoot);
  fs.mkdirSync(zipRoot);
  run("tar", ["-xzf", path.join(release, versioned), "-C", tarRoot]);
  run("unzip", ["-q", path.join(release, zip), "-d", zipRoot]);
  const files = walk(path.join(tarRoot, "package"));
  assert.deepEqual(walk(path.join(zipRoot, basename)), files, "The ZIP and TGZ contain different files");
  for (const required of ["bin/codex-memory-lite.js", "templates/AGENTS-snippet.md", "templates/current.md",
    "templates/project-rules.md", "skills/codex-memory/SKILL.md", "docs/upgrade-from-v2.md",
    `docs/releases/v${version}.md`, "README.md", "README.zh-CN.md", "LICENSE"]) {
    assert(files.has(required), `Missing archive entry: ${required}`);
  }
  assert(![...files.keys()].some((name) => /(?:\.py$|memory-hook\.js$|\/references\/|^ai\/hooks\/|^config\/)/.test(name)),
    "Legacy runtime was shipped");
  console.log(`Scanned ZIP and both byte-identical TGZ assets (${files.size} files each).`);

  const home = path.join(temporary, "Test Home");
  const codexHome = path.join(home, "Codex Home");
  fs.mkdirSync(home);
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: codexHome,
    npm_config_cache: path.join(temporary, "npm-cache"), npm_config_update_notifier: "false" };
  const args = ["--yes", `--package=${path.join(release, stable)}`, "codex-memory-lite"];
  assert.equal(run("npx", [...args, "version"], { env }), version);
  run("sh", [path.join(root, "scripts", "install.sh")], {
    env: { ...env, CODEX_MEMORY_PACKAGE: path.join(release, stable) },
  });
  const installed = JSON.parse(run("npx", [...args, "doctor", "--json"], { env }));
  assert(installed.healthy && installed.rules);
  assert(fs.existsSync(path.join(home, ".agents", "skills", "codex-memory", "SKILL.md")));
  assert(!fs.existsSync(path.join(codexHome, "hooks.json")));
  assert(!fs.existsSync(path.join(codexHome, "config.toml")));
  run("npx", [...args, "uninstall"], { env });
  assert(!fs.existsSync(path.join(home, ".agents", "skills", "codex-memory")));
  assert(!fs.existsSync(path.join(codexHome, "AGENTS.md")));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}

console.log(`Verified ${version}: archives, checksums, isolated npx install, doctor, and uninstall.`);
