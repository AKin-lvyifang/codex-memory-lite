---
name: codex-memory
description: Read and maintain project progress, agreed rules, and references across Codex sessions.
---

# Project memory

Start with the project's AGENTS instructions. Read the existing progress and rules for the task, such as `.codex-memory/current.md` and `project-rules.md`. Follow project links to the relevant sections of specifications or task records. After a scope change or a resumed session, revisit any sources the task now depends on.

At a milestone, handoff, or the user's request, update the existing progress file. Keep one line per unfinished item: status, next step, and source path. Before removing a completed item, link its result to an existing task record, specification, change, or commit. If it has no durable home, add a line to `.codex-memory/archive/YYYY-MM.md`.

Record confirmed rules in the project's existing rule file and stable decisions in the original specification. Personal preferences follow the user's Codex memory settings. Create `.codex-memory/current.md` only when work spans sessions and the project has no progress file.

```markdown
# Work in progress

- Import flow awaiting review | Verify a failed upload | docs/import.md#error-handling
```
