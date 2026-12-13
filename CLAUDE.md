# MOTEXA — Claude Code instructions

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
