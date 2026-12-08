# MOTEXA — Claude Code instructions

UI FREEDOM: For this UI work, ignore every existing rule about appearance — current colors, fonts, theme, components,
layouts, navigation style. We can redesign from scratch. We have a git checkpoint (tag checkpoint/before-ui-explore-2026-10-18) and work on branch 
ui/explore. Still mandatory: must run in Expo Go on Android, English + Arabic RTL, light + dark, no fake data, privacy rules, no backend changes for design.

Follow AGENTS.md (shared rules for Codex and Claude Code).

## 6a. Task log (mandatory for every agent, every task)
- At the start of a task, create `docs/agents/logs/YYYY-MM-DD-<short-task-name>.md` (if it already exists, read it first and continue from it).
- Write the task, the approved plan, and the rules given.
- Update the log AFTER EVERY STEP, not at the end: what changed (files), commands/tests run and results, decisions, problems.
- Always keep these three sections current: DONE / IN PROGRESS (exact file and step) / LEFT (ordered checklist).
- Always end with "Next step for a new session: ...".
- Never write secrets, keys, tokens or passwords in the log.
- A new session must read the latest log for its task before doing anything.
- Purpose: if an agent stops for any reason (credits, limits, crash), the log already shows everything done so far and how to continue.
