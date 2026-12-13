#!/usr/bin/env node
"use strict";

const os = require("node:os");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { run, VERSION } = require("../lib/installer");

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "codex-home": { type: "string" },
      "dry-run": { type: "boolean" },
      "no-rules": { type: "boolean" },
      backup: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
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
