# Codex Memory Lite v3.0.0

[English](README.md)

用几行文字记下项目做到哪了，开新会话后 Codex 可以接着做。Skill 会顺着项目本来就有的规则、规范和任务记录查找资料。v3 由当前会话读写进度，取消了自动初始化和后台整理。

## 复制文件安装

1. 下载并解压 [v3.0.0 ZIP](https://github.com/AKin-lvyifang/codex-memory-lite/releases/download/v3.0.0/codex-memory-lite-3.0.0.zip)。
2. 把整个 `skills/codex-memory` 目录复制到 `~/.agents/skills/codex-memory`。只想让一个项目使用，就放在该项目的 `.agents/skills/` 下。
3. 新开一个 Codex 会话，请它用 `$codex-memory` 找到当前进度。想让 Codex 做项目时自己想起这套规则，可以把[规则片段](templates/AGENTS-snippet.md)加到项目或 Codex 全局的 `AGENTS.md`。如果实际生效的是非空的 `AGENTS.override.md`，就加到那个文件。

已经装了 v2 的用户先看[升级指南](docs/upgrade-from-v2.zh-CN.md)。只复制新 Skill，旧版自动整理仍可能运行。

## 怎么记项目进度

项目已有进度文件就沿用。任务要跨会话、项目又没有进度文件时，可以用 [current.md 模板](templates/current.md) 起步。每件没做完的事写一行。

```markdown
- 导入错误待验｜试一次上传失败｜docs/import.md#error-handling
```

阶段完成、交接或你请 Codex 记下来时，更新进度文件。长期规则写回[项目原有规则文件](templates/project-rules.md)，设计和实施细节继续放在原来的规范或任务记录里。

## 可选的命令行安装

命令行安装需要 Node.js 18 或更新版本。用其中的 `npx` 可以从 GitHub Release 安装。

```sh
npx --yes --package=https://github.com/AKin-lvyifang/codex-memory-lite/releases/latest/download/codex-memory-lite.tgz codex-memory-lite install
```

加 `--no-rules` 就只装 Skill。[安装和卸载说明](docs/install.zh-CN.md)列出了其余命令和自定义 Codex 配置目录的用法。升级或卸载后，项目记录仍在原处。

[更新记录](CHANGELOG.zh-CN.md) · [MIT 许可证](LICENSE)
