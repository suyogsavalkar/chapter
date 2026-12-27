# Assistants

An assistant works toward a goal you give it, learns how you like things done, and can keep going between your messages. To create, rename or archive one, see [Keep an assistant in your list](./thread-sidebar.md#keep-an-assistant-in-your-list).

## What an assistant knows

A new assistant that has its own folder starts with four files. You can read and edit all of them, and it reads them before it works. Your edits stay.

- **Role & permissions** (`ROLE.md`): Its goal, where it looks for ideas, what it may do on its own, and what it must ask about first. Instructions you give when you create it become the goal. Only you change its permissions.
- **Evolving taste** (`TASTE.md`): What good work looks like now. When a preference or trend changes, the assistant marks the old rule as superseded and adds the new one, so you can see how its taste changed.
- **Playbook & skills** (`PLAYBOOK.md`): Steps that worked, learned from your corrections and finished work.
- **Journal** (`JOURNAL.md`): Short dated notes on what it did, learned and suggested.

Chapter picks the starting role from the look you choose or the assistant's name. A "Growth Engineer" starts as an engineer, and a "Product Manager" starts in product. To change what it does later, edit `ROLE.md`; renaming the assistant doesn't.

To teach it something, tell it in the chat or edit the file yourself. Don't put passwords or keys in these files.

Assistants you create in an existing project, or convert from a thread, don't get these files or start with a heartbeat.

## Let it work on its own

With a **heartbeat**, an assistant wakes up regularly, usually every 45 to 60 minutes, and does one useful piece of work. It might move a deliverable forward, look for new ideas, or learn from your latest feedback. It then adds a note to its journal and tells you if it needs a decision.

Choose how often it wakes up, or **Off**, when you create the assistant. Afterwards, change it in the assistant's details, or in **Settings → Scheduled tasks**, where it's listed as **Heartbeat** with the assistant's name.

- **Pause and resume**: A paused assistant still answers your messages. Its files and schedule stay as they were.
- **Wake now**: Starts one wake-up right away. It also works while the heartbeat is paused, and doesn't resume it.
- **While it's busy**: A wake-up waits for the current work to finish, and missed ones don't pile up.
- **Usage**: Each wake-up counts toward your AI subscription. The computer it runs on must be on and awake.

A wake-up gives the assistant no extra permissions. It should ask before it publishes, messages other people, spends money, or does anything else under **Ask first** in `ROLE.md`. That file is guidance the assistant follows. To have Chapter ask you before it acts, set the chat's [permission mode](./permission-modes.md).

## Coordinate with a Chief of Staff

A Chief of Staff keeps your work moving across apps and assistants. Choose the **Chief of Staff** look when you create an assistant, then connect the apps it should watch, such as Gmail, Linear or Notion, in **Settings → Connectors**.

It checks those apps for anything new, blocked or overdue, sends work to the assistant that owns it, and brings you the decisions that need you, each with a recommendation. If an app isn't connected or a check fails, it should tell you rather than report that nothing is new.

When no assistant fits the work, it suggests hiring a specialist and asks you first. The new specialist gets its own folder and files for its role. It has no heartbeat until you turn one on.
