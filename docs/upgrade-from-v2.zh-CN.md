# 从 v2 升级

[English](upgrade-from-v2.md)

v3 取消了自动初始化和后台整理。装过 v2 的用户要主动迁移一次，才能停掉旧 Hook。已有的 `.codex-memory/` 可以继续使用。

## 运行迁移

1. 先退出 Codex，避免升级时旧 Hook 还在运行。
2. 用 Node.js 18 或更新版本预览迁移。确认要改的文件以后，再跑正式命令。

```sh
pkg=https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v3.0.0/codex-memory-lite-3.0.0.tgz
npx --yes --package="$pkg" codex-memory-lite migrate-v2 --dry-run
npx --yes --package="$pkg" codex-memory-lite migrate-v2
```

3. 记下命令打印的备份目录，再开一个 Codex 会话。如果命令列出了其他 Hook，可以在 Codex CLI 输入 `/hooks`，按提示重新审核。

如果命令停在自定义 Hook 或同名 Skill，按提示核对文件是谁装的。先备份你的改动，再重试。v1 的旧说明还可以在 [v2.0.0 标签](https://github.com/AKin-lvyifang/codex-memory-lite/blob/v2.0.0/docs/migration-v1.zh-CN.md)下查看。

## 回到 v2

先退出 Codex。把下面的目录换成迁移时打印的实际备份目录。升级时用了自定义配置目录，回滚时也传同一个 `--codex-home` 或保持同一个 `CODEX_HOME`。

```sh
npx --yes --package="$pkg" codex-memory-lite rollback --backup "/path/to/printed-backup"
```

命令会逐项恢复备份，并移除那次迁移新建的文件。如果迁移后某个文件又改过，回滚会先报冲突。核对该文件和备份、处理完冲突后再执行。

恢复后重启 Codex。需要旧安装器时，请使用[固定的 v2.0.0 Release](https://github.com/AKin-lvyifang/codex-memory-lite/releases/tag/v2.0.0)和[带版本号的安装包](https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v2.0.0/codex-memory-lite-2.0.0.tgz)。
