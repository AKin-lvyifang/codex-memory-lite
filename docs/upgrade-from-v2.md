# Upgrade from v2

[简体中文](upgrade-from-v2.zh-CN.md)

v3 removes automatic initialization and background organization. Run the migration once to retire the old v2 Hooks. Your existing `.codex-memory/` can still be used.

## Run the migration

1. Quit Codex so old Hooks cannot run during the upgrade.
2. Preview the changes, then run the migration using Node.js 18 or newer.

```sh
pkg=https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v3.0.0/codex-memory-lite-3.0.0.tgz
npx --yes --package="$pkg" codex-memory-lite migrate-v2 --dry-run
npx --yes --package="$pkg" codex-memory-lite migrate-v2
```

3. Keep the backup path printed by the command. Open a new Codex session. If the migration lists any of your other Hooks, inspect them with `/hooks` in the Codex CLI and review them if prompted.

If the migration stops on a customized Hook or Skill, use the path in the message to review ownership and back up the customized files before retrying. Older v1 manuals remain available [at the v2.0.0 tag](https://github.com/AKin-lvyifang/codex-memory-lite/blob/v2.0.0/docs/migration-v1.md).

## Return to v2

Quit Codex. Use the migration's printed backup path in the following command. If you used a custom Codex home, pass the same `--codex-home` or keep the same `CODEX_HOME`.

```sh
npx --yes --package="$pkg" codex-memory-lite rollback --backup "/path/to/printed-backup"
```

The command restores the backed-up files and removes files created by that migration. If a destination has changed since migration, it reports the conflict before restoring anything. Compare the file with its backup and resolve the conflict first.

With your previous configuration restored, restart Codex. If you need the previous installer, use the [fixed v2.0.0 release](https://github.com/AKin-lvyifang/codex-memory-lite/releases/tag/v2.0.0) and its [versioned package](https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v2.0.0/codex-memory-lite-2.0.0.tgz).
