# Install and uninstall

[简体中文](install.zh-CN.md)

Follow the [README](../README.md#install-by-copying-the-files) to install by copying the Skill. For manual uninstall, remove the copy you added and any rule you pasted.

For the CLI, use this versioned package URL for a repeatable install.

```sh
pkg=https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v3.0.0/codex-memory-lite-3.0.0.tgz
npx --yes --package="$pkg" codex-memory-lite install
npx --yes --package="$pkg" codex-memory-lite doctor
npx --yes --package="$pkg" codex-memory-lite uninstall
```

- `install --no-rules` installs only the Skill. Otherwise, the CLI adds the marked rule to global `AGENTS.md`. If a non-empty `AGENTS.override.md` is present, the CLI points you to it.
- `--codex-home PATH` or `CODEX_HOME` selects the directory holding Codex configuration and backups. The personal Skill goes in the current user's `~/.agents/skills/`.
- `doctor` reads the installed Skill, optional rule, and v2 remnants. `--json` returns a structured report.
- `uninstall` removes the Skill and rule only where the CLI has an installation record and the installed content still matches. It leaves project records and previous backups in place.
- `--dry-run` lists what a write command would change. If v2 files or Hooks are present, see [Upgrade from v2](upgrade-from-v2.md). The old `update` command now runs `migrate-v2`. The v2 option `--purge-config` is no longer available.
