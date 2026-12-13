# Codex Memory Lite v3.0.0

[简体中文](README.zh-CN.md)

Keep a short project progress file that Codex can pick up in a new session. The Skill follows your project's existing rules, specs, and task notes. v3 works in the current session without automatically initializing projects or launching a background organizer.

## Install by copying the files

1. Download the [v3.0.0 ZIP](https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v3.0.0/codex-memory-lite-3.0.0.zip) and unzip it.
2. Copy the whole `skills/codex-memory` folder to `~/.agents/skills/codex-memory`. To share it with a project, put it in that project's `.agents/skills/`.
3. Start a new Codex session and ask it to use `$codex-memory` to find the project's current progress. To make Codex pick it up during ongoing work, optionally copy [the rule](templates/AGENTS-snippet.md) into the project's `AGENTS.md` or the global `AGENTS.md` in your Codex home. If a non-empty `AGENTS.override.md` takes precedence, put the rule there instead.

If you still have v2, follow the [upgrade guide](docs/upgrade-from-v2.md) first. Copying the new Skill alone leaves the old automation running.

## Use it in a project

Use your existing progress file. If work spans sessions and the project has no progress file, start with [the current.md template](templates/current.md). Keep one line per open item.

```markdown
- Import error handling needs review | Check a rejected upload | docs/import.md#error-handling
```

Update the file at a milestone, handoff, or when you ask Codex to record a change. Store lasting rules in the [project's existing rule file](templates/project-rules.md) and keep details in their original specs or task notes.

## Optional CLI

The CLI needs Node.js 18 or newer with `npx`. Get the latest installer from the GitHub Release.

```sh
npx --yes --package=https://github.com/AKin-lvyifang/codex-memory-lite/releases/latest/download/codex-memory-lite.tgz codex-memory-lite install
```

Use `--no-rules` to install just the Skill. See [CLI commands, custom Codex homes, and uninstall](docs/install.md). Project records stay in place when you upgrade or uninstall.

[Changelog](CHANGELOG.md) · [MIT License](LICENSE)
