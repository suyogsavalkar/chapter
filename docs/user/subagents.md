# Tasks and delegation

Chapter supports running parallel agents—either spawned natively by a provider or delegated through Chapter's orchestration tools—so a parent thread can split up research, implementation, or reviews across models, worktrees, or machines. Each piece of handed-off work is a **task**. Some providers call the agent doing it a subagent.

## Two kinds of tasks

| Type                       | How it starts                                                                                                                                                        | Interactive?                                | Where approvals go                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------- |
| **Chapter-delegated task** | Agent calls `delegate_task` (supports choosing another provider/model, an isolated git worktree, or a [linked machine](./remote-access.md#link-another-environment)) | Yes—has its own composer                    | In the child thread (and surfaced via parent)        |
| **Provider-native task**   | Spawned internally by Claude, Codex, Grok Build, GitHub Copilot, Antigravity, fx, or Pi                                                                              | Read-only—message the parent thread instead | Bubbles up to the parent thread with the task's name |

> Tip: Type `@` and part of a model name (such as `@opus` or `@opus:opencode`) in your prompt to tell the agent which model to delegate to without changing the current thread's model.

## Follow and manage tasks

- Expand the work duration and select a task to see its timeline. Use **Show more** to reveal the remaining tasks in place and **Show less** to shorten the list. On mobile, tap the agent count beside the collapsed duration to open **Tasks**.
- **Side panel vs. main view**: On web and desktop, tasks open as a tab in the right panel by default (`Cmd`/`Ctrl`-click or middle-click opens in the main view). Change the default in **Settings → Chat → Open tasks and side chats in**.
- **Stopping & archiving**: Pressing **Stop** on a parent thread also stops its tasks. Wait for or cancel active tasks before archiving the parent thread.
- **Deleting**: On web and desktop, open the task in the main view and choose **Delete** from its title menu. On mobile, touch and hold a finished task in **Tasks** and choose **Delete**.
- **Permissions**: A delegated task can never exceed its parent thread's [permission mode](./permission-modes.md).
- **PR watching**: Tasks cannot watch pull requests—the parent thread watches PRs instead.
- **Linked machines**: Delegating to a linked machine runs a regular thread on that host and wakes the parent when done; you can watch it live (read-only) without pairing directly ([Read a linked machine's threads](./remote-access.md#read-a-linked-machines-threads)).
