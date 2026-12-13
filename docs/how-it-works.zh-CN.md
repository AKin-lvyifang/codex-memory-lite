# 项目记忆怎么用

[English](how-it-works.md)

Skill 告诉当前会话到哪里看进度和规则。可选的 AGENTS 规则会在做项目时提醒 Codex 使用这个 Skill。

进度记在项目现有的任务文件或 `.codex-memory/current.md`。项目已经用 `project-rules.md` 记长期规则，就继续写在那里。细节指向已有规范或任务记录。移出一条完成事项前，先确认结果在哪里能找到。如果还没有出处，可以在 `.codex-memory/archive/YYYY-MM.md` 追加一行。

旧版的记录可以留在原目录。v3 按任务读取相关 Markdown，安装时无需添加 Hook 或后台程序。
