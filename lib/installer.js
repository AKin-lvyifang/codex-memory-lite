"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { applyChanges, assertPath, fingerprint, rollback, stat, withLock } = require("./changes");
const { inspectLegacy, legacyPresent, planLegacy, readJson } = require("./legacy");

const ROOT = path.join(__dirname, "..");
const VERSION = require("../package.json").version;
const RELEASE_PACKAGE = `https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v${VERSION}/codex-memory-lite-${VERSION}.tgz`;
const SKILL_SOURCE = path.join(ROOT, "skills", "codex-memory");
const RULE = fs.readFileSync(path.join(ROOT, "templates", "AGENTS-snippet.md"), "utf8").trimEnd();
const MARKER = "<!-- codex-memory-lite:";
const shellQuote = (value) => "'" + value.replaceAll("'", "'\"'\"'") + "'";

function pathsFor(codexHome, home = os.homedir()) {
  const target = path.resolve(codexHome);
  const state = path.join(target, "codex-memory-lite");
  const userHome = path.resolve(home);
  return {
    home: userHome,
    codexHome: target,
    backups: path.join(target, "backups", "codex-memory-lite"),
    lock: path.join(state, "lock"),
    override: path.join(target, "AGENTS.override.md"),
    targets: {
      skill: path.join(userHome, ".agents", "skills", "codex-memory"),
      agents: path.join(target, "AGENTS.md"),
      receipt: path.join(state, "install.json"),
      legacySkill: path.join(target, "skills", "codex-memory"),
      bootstrap: path.join(target, "ai", "hooks", "codex-memory-bootstrap-first-prompt.js"),
      hooks: path.join(target, "hooks.json"),
      toml: path.join(target, "config.toml"),
      runtime: path.join(target, "memory-v2", "config.json"),
    },
  };
}

function readText(file) {
  return stat(file) ? fs.readFileSync(file, "utf8") : "";
}

function receiptFor(paths) {
  const receipt = readJson(paths.targets.receipt);
  if (receipt && (receipt.format !== 1 || receipt.skillPath !== paths.targets.skill)) {
    throw new Error(`The installation record does not match this home: ${paths.targets.receipt}`);
  }
  return receipt;
}

function overrideWarning(paths) {
  if (!readText(paths.override).trim()) return [];
  return [`Codex loads ${paths.override} before AGENTS.md. Add the rule to that file yourself if you want it enabled there.`];
}

function planInstall(paths, options) {
  const receipt = receiptFor(paths);
  const installed = fingerprint(paths.targets.skill);
  const source = fingerprint(SKILL_SOURCE);
  if (installed && installed !== source) {
    throw new Error(`A different Skill already exists at ${paths.targets.skill}. Back it up separately before installing.`);
  }
  const changes = {};
  const warnings = [];
  const next = receipt ? { ...receipt } : { format: 1, skillPath: paths.targets.skill };
  if (!installed) {
    changes.skill = { source: SKILL_SOURCE };
    next.skill = source;
  }
  if (!options.noRules) {
    const agents = readText(paths.targets.agents);
    warnings.push(...overrideWarning(paths));
    if (!agents.includes(MARKER)) {
      const prefix = !agents || agents.endsWith("\n\n") ? "" : agents.endsWith("\n") ? "\n" : "\n\n";
      next.rules = { block: `${prefix}${RULE}\n`, createdFile: !stat(paths.targets.agents) };
      changes.agents = agents + next.rules.block;
    } else if (!agents.includes(RULE)) {
      warnings.push("The existing marked rule was edited or is incomplete. It was kept as-is.");
    }
  }
  if ((next.skill || next.rules) && (!receipt || Object.keys(changes).length)) {
    changes.receipt = JSON.stringify(next, null, 2) + "\n";
  }
  return { changes, warnings };
}

function planUninstall(paths) {
  const receipt = receiptFor(paths);
  const changes = {};
  const warnings = [];
  if (!receipt) return { changes, warnings: ["No CLI installation record was found. For a manual installation, remove the Skill and optional rule by hand."] };
  const next = { ...receipt };
  if (receipt.skill) {
    const installed = fingerprint(paths.targets.skill);
    if (installed === receipt.skill) changes.skill = null;
    if (!installed || changes.skill === null) delete next.skill;
    else warnings.push("The installed Skill was modified. It was left in place.");
  }
  if (receipt.rules) {
    const agents = readText(paths.targets.agents);
    const { block, createdFile } = receipt.rules;
    const begin = agents.indexOf(block);
    if (begin >= 0 && begin === agents.lastIndexOf(block)) {
      const remaining = agents.slice(0, begin) + agents.slice(begin + block.length);
      changes.agents = createdFile && !remaining ? null : remaining;
      delete next.rules;
    } else if (!agents.includes(MARKER)) {
      delete next.rules;
    } else {
      warnings.push("The marked rule was edited or could not be identified. It was left in place.");
    }
  }
  if (!next.skill && !next.rules) changes.receipt = null;
  else if (Object.keys(next).length !== Object.keys(receipt).length) changes.receipt = JSON.stringify(next, null, 2) + "\n";
  return { changes, warnings };
}

function diagnose(paths) {
  const issues = [];
  const warnings = overrideWarning(paths);
  const old = inspectLegacy(paths);
  if (legacyPresent(old, paths)) issues.push("v2 files or Hooks remain. Run migrate-v2 --dry-run.");
  if (old.v1) warnings.push("Legacy v1 Skills are present. Check old AGENTS instructions.");
  if (!stat(path.join(paths.targets.skill, "SKILL.md"))?.isFile()) issues.push(`Skill missing: ${paths.targets.skill}`);
  const receipt = receiptFor(paths);
  if (receipt?.skill && fingerprint(paths.targets.skill) !== receipt.skill) warnings.push("The CLI-installed Skill was changed.");
  const rules = readText(paths.targets.agents).includes(RULE);
  return { healthy: issues.length === 0, issues, warnings, rules, skill: paths.targets.skill,
    lines: [`Skill: ${paths.targets.skill}`, `Optional global rule: ${rules ? "present" : "not installed"}`] };
}

function run(command, options) {
  const paths = pathsFor(options.codexHome);
  for (const [key, target] of Object.entries(paths.targets)) {
    assertPath(key === "skill" ? paths.home : paths.codexHome, target);
  }
  assertPath(paths.codexHome, paths.override);

  if (command === "doctor") return diagnose(paths);
  const operate = () => {
    if (command === "rollback") {
      const files = rollback(paths, options.backup, options.dryRun);
      return { healthy: true, dryRun: options.dryRun, files, lines: files.map((file) => `${options.dryRun ? "Would restore" : "Restored"}: ${file}`) };
    }
    const targets = command === "uninstall" ? ["skill", "agents", "receipt"] : Object.keys(paths.targets);
    const expected = options.dryRun ? null : Object.fromEntries(
      targets.map((key) => [key, fingerprint(paths.targets[key])]),
    );
    let plan;
    if (command === "uninstall") {
      plan = planUninstall(paths);
    } else {
      const old = inspectLegacy(paths);
      const detected = legacyPresent(old, paths);
      if (command === "install" && detected) {
        return { healthy: false, migrationRequired: true, lines: ["v2 detected. Run migrate-v2 --dry-run, then migrate-v2. No installation files were changed."] };
      }
      const legacy = command === "migrate-v2" && detected ? planLegacy(paths, old) : { changes: {}, warnings: [] };
      const install = planInstall(paths, options);
      plan = { changes: { ...legacy.changes, ...install.changes }, warnings: [...legacy.warnings, ...install.warnings] };
    }
    const lines = Object.keys(plan.changes).map((key) => `${options.dryRun ? "Would change" : "Changed"}: ${paths.targets[key]}`);
    const backup = options.dryRun ? null : applyChanges(paths, plan.changes, expected);
    if (!lines.length) lines.push("No changes needed.");
    if (backup) {
      lines.push(`Backup: ${backup}`);
      if (command === "migrate-v2") {
        lines.push("To return to v2, quit Codex and run rollback with this backup:");
        lines.push(`npx --yes --package=${RELEASE_PACKAGE} codex-memory-lite rollback --backup ${shellQuote(backup)} --codex-home ${shellQuote(paths.codexHome)}`);
        lines.push("Use the same HOME that you used for migration.");
        lines.push("Start a new Codex session after restoring the files.");
      }
    }
    return { healthy: true, lines, warnings: plan.warnings, backup, dryRun: options.dryRun };
  };

  // A refused install must leave even a previously empty Codex home untouched.
  if (command === "install" && legacyPresent(inspectLegacy(paths), paths)) return operate();
  return options.dryRun ? operate() : withLock(paths, operate);
}

module.exports = { pathsFor, run, VERSION };
