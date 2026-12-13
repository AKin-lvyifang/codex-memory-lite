# How project memory works

[简体中文](how-it-works.zh-CN.md)

The Skill tells Codex where to look for progress and rules in the current session. The optional AGENTS rule reminds it to use the Skill during ongoing work.

Keep progress in an existing task file or `.codex-memory/current.md`. Use `project-rules.md` for confirmed project rules if that is already the project's convention. Link to the existing spec or task for details. Before removing a finished item from the progress file, make sure its outcome has a durable reference. If it has none, archive a line in `.codex-memory/archive/YYYY-MM.md`.

The folder can contain records from earlier versions. The v3 Skill reads relevant Markdown on demand. It installs no Hooks or background workers.
