"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const { parse } = require("smol-toml");
const { stat } = require("./changes");

const V2 = "2.0.0";
const V2_FILES = {
  "SKILL.md": "b06a983ba025e3abe32d0a9d1af20e28b93c205b2037c6fe37cca01a636b263e",
  "scripts/memory-hook.js": "567f12c2cb6ed68e38e94e2d64ef02de46ca8928e88fe8bf529c7dc5553dc3f7",
  "scripts/memoryctl.py": "fd1166a7d913ec04f47421b6d32cb4185ef8760e4e4d517bc10a8a4b5e84f316",
};
const BOOTSTRAP_HASH = "cddbf872636323108bff1fb045e4c682c82c7c17a8dcaaa7c8000fd44af34f6b";
const EVENTS = {
  SessionStart: "session_start",
  UserPromptSubmit: "user_prompt_submit",
  PostToolUse: "post_tool_use",
  PreCompact: "pre_compact",
  SubagentStart: "subagent_start",
  SubagentStop: "subagent_stop",
  Stop: "stop",
};
const V1_SKILLS = ["bootstrap", "task-init", "sync", "promote-global"];

function readJson(file) {
  if (!stat(file)) return null;
  if (!stat(file).isFile()) throw new Error(`Expected a regular file: ${file}`);
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Expected a JSON object: ${file}`);
  return value;
}

function hasHash(file, hash) {
  return stat(file)?.isFile() && createHash("sha256").update(fs.readFileSync(file)).digest("hex") === hash;
}

function ownedCommand(file) {
  const quoted = file.replace(/([\\"$`])/g, "\\$1");
  return `node "${quoted}"`;
}

function mentionsScript(command) {
  return /(?:codex-memory[\\/]scripts[\\/]memory-hook\.js|codex-memory-bootstrap-first-prompt\.js)/.test(command);
}

function inspectLegacy(paths) {
  const { legacySkill, bootstrap, hooks, runtime, toml } = paths.targets;
  const config = readJson(runtime);
  const hooksFile = readJson(hooks);
  const hasLegacySkill = Boolean(stat(legacySkill));
  const ownedSkill = stat(legacySkill)?.isDirectory()
    && Object.entries(V2_FILES).some(([name, hash]) => hasHash(path.join(legacySkill, name), hash));
  const ownsBootstrap = hasHash(bootstrap, BOOTSTRAP_HASH);
  const oldCommands = new Set([ownedCommand(path.join(legacySkill, "scripts", "memory-hook.js")), ownedCommand(bootstrap)]);
  const locations = [];
  const ambiguous = [];
  const configText = stat(toml) ? fs.readFileSync(toml, "utf8") : "";
  const tomlHooks = configText ? parse(configText).hooks || {} : {};
  for (const [event, value] of Object.entries(tomlHooks)) {
    if (event !== "state" && mentionsScript(JSON.stringify(value))) ambiguous.push(`config.toml ${event}`);
  }
  const hookGroups = hooksFile?.hooks || {};
  if (typeof hookGroups !== "object" || Array.isArray(hookGroups)) throw new Error(`Expected a hooks object in ${hooks}`);
  for (const [event, groups] of Object.entries(hookGroups)) {
    if (!Array.isArray(groups)) continue;
    groups.forEach((group, groupIndex) => {
      if (!Array.isArray(group?.hooks)) return;
      group.hooks.forEach((handler, index) => {
        const command = handler?.command;
        if (typeof command !== "string") return;
        if (handler.type === "command" && EVENTS[event] && oldCommands.has(command)) {
          locations.push({ event, groupIndex, index });
        } else if (mentionsScript(command)) {
          ambiguous.push(`${event} group ${groupIndex + 1}, command ${index + 1}`);
        }
      });
    });
  }
  const v1 = V1_SKILLS.some((name) => stat(path.join(paths.codexHome, "skills", `codex-memory-${name}`)));
  return { ambiguous, config, configText, hooksFile, locations, hasLegacySkill, ownedSkill, ownsBootstrap, v1 };
}

function legacyPresent(old, paths) {
  return old.hasLegacySkill || Boolean(stat(paths.targets.bootstrap)) || old.locations.length > 0
    || old.ambiguous.length > 0 || (old.config?.installed_version === V2 && old.config.enabled !== false);
}

function moveHookStates(text, paths, keys, moved) {
  if (!text || !keys.size) return text;
  const parsed = parse(text);
  const states = parsed.hooks?.state;
  if (!states) return text;
  const remove = new Set([...keys].filter((key) => Object.hasOwn(states, key)));
  if (!remove.size) return text;
  const add = new Set(moved.filter(({ from }) => states[from]?.enabled === false).map(({ to }) => to));
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const kept = [];
  let skipping = false;
  for (const line of text.split(/(?<=\n)/)) {
    if (/^\s*\[/.test(line)) {
      const match = line.match(/^\s*\[\s*hooks\s*\.\s*state\s*\.\s*("(?:[^"\\]|\\.)*"|'[^']*')\s*\]\s*(?:#.*)?$/);
      skipping = Boolean(match && remove.has(Object.keys(parse(`[${match[1]}]`))[0]));
    }
    if (!skipping || /^\s*(?:#|$)/.test(line)) kept.push(line);
  }
  let revised = kept.join("");
  for (const key of remove) delete states[key];
  for (const key of add) {
    states[key] = Object.assign(Object.create(null), { enabled: false });
    revised += `${revised.endsWith("\n") ? "" : newline}${newline}[hooks.state.${JSON.stringify(key)}]${newline}enabled = false${newline}`;
  }
  // The text edit must preserve every unrelated setting, including complex TOML.
  const withoutEmptyState = (config) => {
    if (config.hooks?.state && !Object.keys(config.hooks.state).length) delete config.hooks.state;
    if (config.hooks && !Object.keys(config.hooks).length) delete config.hooks;
    return config;
  };
  if (!isDeepStrictEqual(withoutEmptyState(parse(revised)), withoutEmptyState(parsed))) {
    throw new Error(`Hook states use a layout that needs manual review: ${paths.targets.toml}`);
  }
  return revised;
}

function planLegacy(paths, old) {
  const { bootstrap, hooks } = paths.targets;
  if (old.ambiguous.length) throw new Error(`Review custom memory Hook commands first: ${old.ambiguous.join(", ")}`);
  if (old.hasLegacySkill && !old.ownedSkill) {
    throw new Error(`The old Skill has no matching v2 files. Back it up separately before migrating: ${paths.targets.legacySkill}`);
  }
  if (stat(bootstrap) && !old.ownsBootstrap && old.config?.installed_version !== V2) {
    throw new Error(`Review ownership of the modified initialization script: ${bootstrap}`);
  }
  const changes = {};
  const warnings = [];
  const { configText } = old;
  if (old.locations.length) {
    const grouped = new Map();
    for (const { event, groupIndex, index } of old.locations) {
      const id = `${event}:${groupIndex}`;
      if (!grouped.has(id)) grouped.set(id, { event, groupIndex, removed: new Set() });
      grouped.get(id).removed.add(index);
    }
    const keys = new Set();
    const moved = [];
    for (const { event, groupIndex, removed } of grouped.values()) {
      const group = old.hooksFile.hooks[event][groupIndex];
      const remaining = [];
      group.hooks.forEach((handler, index) => {
        const slot = `${hooks}:${EVENTS[event]}:${groupIndex}:`;
        const oldSlot = index !== remaining.length;
        if (removed.has(index) || oldSlot) {
          for (const prefix of ["", "file:"]) keys.add(`${prefix}${slot}${index}`);
        }
        if (removed.has(index)) return;
        if (oldSlot) {
          for (const prefix of ["", "file:"]) {
            moved.push({ from: `${prefix}${slot}${index}`, to: `${prefix}${slot}${remaining.length}` });
          }
          warnings.push(`Review the remaining ${event} Hook in group ${groupIndex + 1} with Codex /hooks. Its position changed.`);
        }
        remaining.push(handler);
      });
      group.hooks = remaining;
    }
    changes.hooks = JSON.stringify(old.hooksFile, null, 2) + "\n";
    const revised = moveHookStates(configText, paths, keys, moved);
    if (revised !== configText) changes.toml = revised;
  }
  if (old.config?.installed_version === V2 && old.config.enabled !== false) {
    changes.runtime = JSON.stringify({ ...old.config, enabled: false }, null, 2) + "\n";
  }
  if (old.ownedSkill) changes.legacySkill = null;
  if (stat(bootstrap)) changes.bootstrap = null;
  if (old.v1) warnings.push("Legacy v1 Skills are present. Review old AGENTS instructions before using v3.");
  return { changes, warnings };
}

module.exports = { inspectLegacy, legacyPresent, planLegacy, readJson };
