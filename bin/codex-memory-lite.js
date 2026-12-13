#!/usr/bin/env node
"use strict";

const os = require("node:os");
const path = require("node:path");
const { run, VERSION } = require("../lib/installer");

function parseArgs(argv) {
  const positionals = [];
  const values = {};
  const valueFlags = new Set(["codex-home", "backup"]);
  const switches = new Set(["dry-run", "no-rules", "json", "help", "version"]);
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("-")) {
      positionals.push(arg);
      continue;
    }
    const flag = arg === "-h" ? "--help" : arg === "-v" ? "--version" : arg;
    if (!flag.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
    const equals = flag.indexOf("=");
    const name = flag.slice(2, equals < 0 ? undefined : equals);
    if (valueFlags.has(name)) {
      const value = equals < 0 ? argv[++index] : flag.slice(equals + 1);
      if (!value || (equals < 0 && value.startsWith("--"))) throw new Error(`Provide a value for --${name}`);
      values[name] = value;
    } else if (switches.has(name) && equals < 0) {
      values[name] = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return { values, positionals };
}

function main() {
  const { values, positionals } = parseArgs(process.argv.slice(2));
  let [command = "install"] = positionals;
  if (values.help || command === "help") {
    process.stdout.write(`Codex Memory Lite ${VERSION}

Commands
  install [--no-rules]
  migrate-v2 [--no-rules]
  update (alias for migrate-v2)
  rollback --backup PATH
  doctor
  uninstall

Options
  --codex-home PATH  Config location (default: CODEX_HOME or ~/.codex)
  --dry-run          Preview file changes
  --json             Print machine-readable output
  --version          Print the CLI version
`);
    return;
  }
  if (values.version || command === "version") {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  const alias = command === "update";
  if (alias) command = "migrate-v2";
  if (positionals.length > 1 || !["install", "migrate-v2", "rollback", "doctor", "uninstall"].includes(command)) {
    throw new Error("Unknown command. Use --help for available commands.");
  }
  if (command === "rollback" && !values.backup) throw new Error("Provide the backup folder with --backup PATH");
  const result = run(command, {
    codexHome: values["codex-home"] || process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
    dryRun: Boolean(values["dry-run"]),
    noRules: Boolean(values["no-rules"]),
    backup: values.backup,
  });
  if (alias) result.lines.unshift("update now runs migrate-v2.");
  if (values.json) process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  else {
    for (const line of result.lines || []) process.stdout.write(line + "\n");
    for (const issue of result.issues || []) process.stderr.write(`Issue: ${issue}\n`);
    for (const warning of result.warnings || []) process.stderr.write(`Note: ${warning}\n`);
  }
  if (!result.healthy) process.exitCode = 1;
}

try {
  main();
} catch (error) {
  process.stderr.write(`Codex Memory Lite: ${error.message}\n`);
  process.exitCode = 1;
}
