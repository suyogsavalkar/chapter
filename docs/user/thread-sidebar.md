# Working with threads

## Show coding threads in the sidebar

The sidebar, and the chat list on mobile, show only your assistants. To list your other threads below them, with drafts and the Working, Snoozed, and Settled sections, turn on **Settings → Labs → Show coding threads in sidebar**, or choose it in the command palette. Each device keeps its own setting.

While they are hidden, your threads keep running, and **Search** and the command palette still find them. The sections, groups, and folders described below apply when coding threads are shown.

## Keep an assistant in your list

Assistants list at the top, with their latest message. Choose **+** next to Search, or search for **New assistant** in the command palette, and give it a name. You can also choose its role and look, an active heartbeat cadence, and a provider alone or with a specific model. Instructions you add are saved as the goal in the assistant's [ROLE.md](./assistants.md) (or wait as an unsent first message when creating an assistant inside an existing project). On mobile, it's also on the **Choose project** screen. You don't need a project. Chapter makes a folder for the assistant's files and lists it as a project. If you use more than one machine, pick the one it should work on, because the assistant stays there. The folder stays if you rename or delete the assistant.

To have an assistant work in an existing project, choose **New assistant** from that project's menu. To keep an existing conversation, choose **Convert to assistant** from an active thread's menu. The messages stay in place.

An assistant keeps its name until you rename it. It stays active even after a quiet scheduled run. It can delegate work to separate threads, which can still settle normally. On desktop, point at an assistant's row and use its arrow to list its tasks. A task opens in the right panel, beside the assistant's chat. With a [heartbeat](./assistants.md#let-it-work-on-its-own), it also wakes up on a schedule to work on its own.

An assistant's chat leaves out coding tools: Git, pull requests, diffs, the terminal, devices, opening the folder in an editor, and the model's speed and context options. Files, the browser, attachments, voice and permissions stay, and the model picker moves to the assistant's details. To bring the tools back for one assistant, choose **Show coding tools** from its thread menu or the command palette. On mobile it's in the menu under the thread's title and in the model settings too. **Hide coding tools** puts them away again. This changes only what you see on that device: running terminals keep running, and what the assistant is allowed to do stays the same.

To change an assistant's model, reasoning effort or cover, or to open its files, open **Assistant** in the right panel, or **Assistant details** from the menu in the chat on mobile. The model picker is there instead of the message box, and typing `/model` opens it. While you edit a queued message, the message box has its own picker for that message. On mobile, permissions are in the model settings too. Delegated work is under **Tasks**. To rename an assistant, right-click it in the sidebar, or long-press it in the thread list on mobile.

Choose **Convert to regular thread** to make settling and snoozing available again. You can also archive an assistant and restore it later.

## Start a thread

On web and desktop, choose **New thread** in the command palette (`Cmd/Ctrl+K`), or press `mod+n` in the desktop app (`mod+shift+o` also works in a browser). Press `mod+shift+n` to use the current project. On mobile, choose **New thread** above the list, or in the list's options menu on Android and iPad. It reuses the last project unless you turn off **Settings → General → Use last project**.

Threads in one checkout share files and a branch. Choose **New worktree** for isolation, or **New thread in this worktree** in the branch toolbar to share one. On web and desktop, Shift-click several models in a new Git thread to give each the same prompt in its own worktree.

Press `Cmd/Ctrl+Enter` to send and open another draft or, from an idle thread, advance to the next thread. Add Shift if that's already your send shortcut.

### Start without a project

Pick **No project** (`mod+alt+n` on web or desktop). **Turn into project** keeps the scratch folder in place. Use [Git actions](./source-control.md#show-git-actions) → **Initialize Git** for version control. Deleting the thread leaves its folder under `~/.chapter/scratch`. Scratch threads aren't available inside a Git-managed Chapter data directory.

## Move or repair a thread

Choose **Move to project…** on an idle thread. The conversation, its side chats and [tasks](./subagents.md), and its link follow you. Files stay behind. A side chat or task that is still working, or a task with its own worktree, blocks the move. [Moving between machines](./remote-access.md#continue-a-thread-on-another-machine) can transfer files too.

For a missing workspace, restore it and choose **Check again**, **Choose folder** for a worktree, or **Continue without project** for an empty folder. **Change project folder** affects every thread using that project folder.

## Find and organize work

- Search by title, branch, PR, project or message with `Cmd/Ctrl+K` or mobile thread search. Quote an exact phrase. A project or environment filter you saved in an earlier version still applies. Click its label under Search, or choose **Show all threads** on mobile, to clear it. Drag the left window edge to restore a hidden sidebar.
- **Copy reference** prefers the PR. Use **Copy link** (**Copy thread** on mobile) for the conversation or **Copy other → Thread ID** for scripts.
- Pin or drag threads to reorder them. On mobile use **Arrange threads**. **Settings → General → Working section** moves busy threads out of Active until they finish or need you. **Boring sidebar (group by project)** disables this and manual thread ordering.
- Enable **Settings → Labs → Thread groups** on each machine. From the thread menu choose **Add to group**, **Move to group** or **Remove from group** (long-press → **More** on mobile). Use the group menu to start a thread, edit or ungroup. Reopen a settled member to find a fully settled group. Joining an entirely snoozed group can snooze the new member too.

## Settle, snooze, and archive

Use the thread menu. On web and desktop, `mod+z` undoes a change while the notice is visible.

- **Snooze** until a preset time, **Custom…** or **Indefinitely**. Work continues. Input requests, errors and messages can wake it early. Expand **Snoozed** in the sidebar and choose **Wake thread**. Edit presets in **Settings → Threads → Snooze options**.
- **Settle** keeps the thread searchable. Reopen from **Settled** or send a message. Idle terminals close and [settle actions](./t3-json.md) can run. Check [worktree cleanup](./project-settings.md#storage-cleanup) before leaving uncommitted work.
- **Archive** removes it from search and blocks messages, including scheduled tasks. Restore in **Settings → Archive**.

On web and desktop, drag from **Settle**, **Un-settle** or **Wake** across several rows. Press `Esc` to cancel.

![Dragging down from one thread's Settle button selects the threads below it; releasing settles all of them and the Settled count goes up](./images/drag-to-settle.webp)

## Link a pull request

Open PRs matching the branch link automatically. Right-click a PR link on web or desktop to link or unlink it. By default, seven idle days or a merged or closed PR can settle a thread. Other open linked PRs prevent PR-based settlement. Active work and pending input block automatic settlement.

Change the rules in **Settings → Threads** or choose the thread title → **Auto-settle behavior → Never**. See [PR watching](./source-control.md#linked-pull-requests-and-watching).

## Resume after a usage limit

Choose **Resume** in an empty composer after reset. If the provider gives a reset time, choose **Resume at reset** or **Snooze until reset**. Set defaults in **Settings → Threads**. A thread set to resume continues early once its usage readings show the used-up limit clearing. Choose **Cancel auto-resume** to stop retries.

- **Delegated work** can wait up to five minutes for a known quota reset. For longer waits, the parent receives the limit and reset time. Settling or archiving the parent prevents automatic retries of its local tasks. A **Resume at reset** choice on the child still applies. Cancel a task you’ve replaced so it stays stopped.
- **Workflow steps** follow the workflow’s retry policy. You can still choose **Resume at reset** on a specific step.

## Side chats

On web or desktop send `/side <question>` or `/btw <question>`, or select reply text and choose **Ask in side chat**. The side chat shares the parent's folder, permissions and starting context. Find it under **Side chats** in thread details or above the mobile composer. Choose **Add to chat** to bring back results. Deleting or archiving the parent also affects its side chats.

![The right panel, highlighted, open beside a thread. Its + button opens a new tab: Browser, Terminal, Files, Diff, Pull request, Linked items, Device, or Side chat](./images/right-panel.webp)

Side chats and [tasks](./subagents.md) open beside the thread. Cmd/Ctrl-click to open in the main view. Change the default in **Settings → Chat**. For a separate desktop window enable **Settings → Labs → Thread pop-out windows** and choose **Pop out into window** from the thread menu.
