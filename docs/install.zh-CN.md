# 安装与卸载

[English](install.md)

复制文件安装见 [README](../README.zh-CN.md#复制文件安装)。手动卸载时，移除你复制进去的 Skill 和规则片段。

用命令行时，这个固定链接每次都下载 v3.0.0。

```sh
pkg=https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v3.0.0/codex-memory-lite-3.0.0.tgz
npx --yes --package="$pkg" codex-memory-lite install
npx --yes --package="$pkg" codex-memory-lite doctor
npx --yes --package="$pkg" codex-memory-lite uninstall
```

- `install --no-rules` 只装 Skill。普通安装会给全局 `AGENTS.md` 加一段带标记的规则。如果有非空的 `AGENTS.override.md`，命令会提示去那里设置。
- `--codex-home PATH` 或 `CODEX_HOME` 指定配置和备份所在的目录。个人 Skill 放在当前用户的 `~/.agents/skills/`。
- `doctor` 只读检查 Skill、可选规则和 v2 残留。加 `--json` 可以得到便于脚本读取的结果。
- `uninstall` 根据安装记录移除仍和安装时一致的 Skill 和规则。项目记录和旧备份都留在原处。
- 写入类命令支持 `--dry-run` 预览。装过 v2 的用户请看[升级指南](upgrade-from-v2.zh-CN.md)。旧的 `update` 现在会运行 `migrate-v2`，旧版的 `--purge-config` 已取消。
