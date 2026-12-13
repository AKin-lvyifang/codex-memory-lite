"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");

function stat(file) {
  return fs.lstatSync(file, { throwIfNoEntry: false });
}

function assertPath(root, file) {
  root = path.resolve(root);
  let current = path.resolve(file);
  const relative = path.relative(root, current);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    throw new Error(`Path escaped the installation directory: ${file}`);
  }
  for (;;) {
    if (stat(current)?.isSymbolicLink()) throw new Error(`Review the symbolic link first: ${current}`);
    if (current === root) break;
    current = path.dirname(current);
  }
}

function fingerprint(file) {
  const info = stat(file);
  if (!info) return null;
  const hash = createHash("sha256");
  if (info.isDirectory()) {
    const contents = fs.readdirSync(file).sort().map((name) => [name, fingerprint(path.join(file, name))]);
    return `directory:${hash.update(JSON.stringify(contents)).digest("hex")}`;
  }
  if (info.isFile()) return `file:${hash.update(fs.readFileSync(file)).digest("hex")}`;
  throw new Error(`Review the unsupported file type first: ${file}`);
}

function replace(destination, source) {
  if (!source && !stat(destination)) return;
  const parent = path.dirname(destination);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const temporary = fs.mkdtempSync(path.join(parent, ".codex-memory-lite-"));
  try {
    if (source) fs.cpSync(source, path.join(temporary, "new"), { recursive: true });
    const existing = stat(destination);
    if (existing && (!source || existing.isDirectory())) {
      fs.renameSync(destination, path.join(temporary, "old"));
    }
    try {
      if (source) fs.renameSync(path.join(temporary, "new"), destination);
    } catch (error) {
      if (stat(path.join(temporary, "old"))) fs.renameSync(path.join(temporary, "old"), destination);
      throw error;
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

function withLock(paths, callback) {
  assertPath(paths.codexHome, paths.lock);
  fs.mkdirSync(path.dirname(paths.lock), { recursive: true, mode: 0o700 });
  let lock;
  try {
    lock = fs.openSync(paths.lock, "wx", 0o600);
  } catch (error) {
    if (error.code === "EEXIST") throw new Error(`Another operation has the lock at ${paths.lock}. Close it before retrying.`);
    throw error;
  }
  try {
    return callback();
  } finally {
    fs.closeSync(lock);
    fs.unlinkSync(paths.lock);
  }
}

function applyChanges(paths, changes, expected) {
  const keys = Object.keys(changes);
  if (!keys.length) return null;
  assertPath(paths.codexHome, paths.backups);
  const backup = path.join(paths.backups, `v3-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID()}`);
  const before = path.join(backup, "before");
  const after = path.join(backup, "after");
  fs.mkdirSync(before, { recursive: true, mode: 0o700 });
  fs.mkdirSync(after, { mode: 0o700 });

  const entries = keys.map((key) => {
    const destination = paths.targets[key];
    const original = expected[key];
    if (fingerprint(destination) !== original) throw new Error(`Changed before backup: ${destination}`);
    const desired = changes[key];
    if (original) {
      const copy = path.join(before, key);
      fs.cpSync(destination, copy, { recursive: true });
      if (fingerprint(copy) !== original) throw new Error(`Changed while making the backup: ${destination}`);
    }
    if (desired?.source) fs.cpSync(desired.source, path.join(after, key), { recursive: true });
    else if (desired !== null) {
      fs.writeFileSync(path.join(after, key), desired, { mode: stat(destination)?.mode ?? 0o600 });
    }
    return { key, destination, before: original, after: fingerprint(path.join(after, key)) };
  }).filter((entry) => entry.before !== entry.after);
  const manifest = { version: 1, entries };
  fs.writeFileSync(path.join(backup, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });

  const applied = [];
  try {
    for (const entry of entries) {
      if (fingerprint(entry.destination) !== entry.before) throw new Error(`Changed during this operation: ${entry.destination}`);
      replace(entry.destination, entry.after && path.join(after, entry.key));
      applied.push(entry);
    }
  } catch (error) {
    try {
      restoreEntries(applied.reverse(), before);
    } catch (restoreError) {
      throw new Error(`${error.message}\nAutomatic recovery stopped. Backup: ${backup}\n${restoreError.message}`);
    }
    throw new Error(`${error.message}\nCompleted changes were rolled back. Backup: ${backup}`);
  }
  return backup;
}

function restoreEntries(entries, before) {
  for (const entry of entries) {
    if (fingerprint(entry.destination) === entry.before) continue;
    if (fingerprint(entry.destination) !== entry.after) throw new Error(`Changed since backup: ${entry.destination}`);
    replace(entry.destination, entry.before && path.join(before, entry.key));
  }
}

function rollback(paths, location, dryRun) {
  const backup = path.resolve(location);
  if (path.dirname(backup) !== paths.backups || !path.basename(backup).startsWith("v3-")) {
    throw new Error(`Select a v3 backup from ${paths.backups}`);
  }
  const before = path.join(backup, "before");
  const manifestFile = path.join(backup, "manifest.json");
  assertPath(paths.codexHome, manifestFile);
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  if (manifest.version !== 1 || !Array.isArray(manifest.entries)) throw new Error("Unrecognized backup manifest");
  const entries = [...manifest.entries].reverse();
  for (const entry of entries) {
    if (!Object.hasOwn(paths.targets, entry.key) || paths.targets[entry.key] !== entry.destination) {
      throw new Error("The backup targets a different installation");
    }
    const original = path.join(before, entry.key);
    assertPath(paths.codexHome, original);
    if (fingerprint(original) !== entry.before) throw new Error(`Backup copy is missing or changed: ${entry.key}`);
    const current = fingerprint(entry.destination);
    if (current !== entry.before && current !== entry.after) {
      throw new Error(`Changed since backup: ${entry.destination}. Review and merge that file with its backup before retrying.`);
    }
  }
  if (!dryRun) restoreEntries(entries, before);
  return entries.map((entry) => entry.destination);
}

module.exports = { applyChanges, assertPath, fingerprint, rollback, stat, withLock };
