# Tasks and delegation

An agent can hand off research, edits or reviews to other agents. Each piece of handed-off work is a **task**. Some providers call the agent doing it a subagent.

For parallel edits, ask the agent to delegate each task in a separate Git worktree. **Uncommitted edits stay behind.** Without isolation, agents can edit the same files.

- **Same machine**. The task stays in this thread's project. The worktree starts at the parent thread's commit. Commit any required edits first.
- **[Linked machine](./remote-access.md#link-another-environment)**. The worktree uses the target project's remote default branch when available. If it needs changes from your feature branch, give the agent a patch or a commit it can fetch.

Use `@` to suggest another model. A delegated agent can't exceed the parent's [permissions](./permission-modes.md).

Expand the work duration, or tap the agent count on mobile, to open **Tasks**. Open a delegated task to send instructions or approve work. Provider-native agents are read-only here. Message their parent instead.

Stopping the parent also stops delegated work. Finish or cancel it before archiving. Ask the parent to [watch PRs](./source-control.md#linked-pull-requests-and-watching).
