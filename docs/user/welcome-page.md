# Welcome page

When you first open Chapter on a computer, three short steps get you to your first chat:

1. **Connect an AI subscription**: Use the plan you already have, such as Claude or ChatGPT, or Gemini with your Google account. One is enough. A subscription still being checked, one that needs a sign-in, and one that is ready each say so.
2. **Name your first assistant**: Pick any name. If it can't be created, the name stays and you can try again without getting a second assistant.
3. **Start chatting**: Chapter opens your assistant's chat, ready for your first message.

You can go back a step, or choose **Skip for now** to start a chat without an assistant. Finished setup does not open by itself again.

- On a fresh desktop install, Chapter first offers an optional sign-in to Chapter Connect. Signing in opens Chapter Connect setup, where you choose what to share. **Skip for now** goes straight to the three steps, and you can sign in later from the bottom of the Settings sidebar.
- After setup, open the full Welcome page anytime from **Settings → About → Welcome page → Open**. The rest of this page describes it.
- To import projects and their conversations, open **Settings → Projects → Import projects and their threads**. It scans the environment shown there and opens the full project list; pick another environment in Settings to import from it.
- On your phone, sign in or pair with your computer first. Your AI subscriptions stay on that computer. Chapter then helps you name your first assistant if you have no chats yet.
- A self-hosted web app skips setup and prompts you to sign in to Chapter Connect and run `chapter connect` on your computer instead.

## Agents

Claude Code, Codex, and Antigravity are always listed first. Other agents on the computer follow, then **Add more agents** for everything else.

**Set up** opens one agent and walks you through numbered steps. Only one agent is open at a time.

1. **Install**: Installs the official CLI with the vendor's own installer. **Show command** shows what runs. Skipped when the CLI is already installed.
2. **Sign in**: Press **Open** to open the vendor's sign-in page in a new tab. Nothing opens until you press it.
3. **Paste the code**: When the page shows a code, paste it and press **Finish**. On the same computer the page finishes the sign-in by itself, so there is no third step.

Codex on another device shows a code instead: copy it, then enter it on the page that **Open** shows. **Other ways to sign in** lists other methods, such as an API key, and a terminal. **Cancel** stops the agent's install or sign-in.

- **Set up all**: Installs every agent that is not ready at the same time, then opens them one by one. When one is ready, the next one opens.
- **Older servers**: When the computer cannot install or sign in for you, the step opens a terminal with the command typed in.
- **Outdated or other agents**: **Update** or selecting the agent opens its page in **Settings → Providers**. **Browse** opens the ACP Registry.
- **Desktop CLI**: Click **Add to PATH** if the `chapter` command isn't yet on your shell `PATH`.
- **From a chat**: When an agent is not installed or not signed in, its banner offers **Set up**, which opens this page with that agent's setup started.

Projects and the phone open once one agent is ready. Click **Start** then, or **Start without an agent** to enter the app immediately.

## Phone

Select **Set up** to scan the QR code for iOS or Android, then sign in to Chapter Connect on both devices. If Chapter Connect is unavailable or disabled by policy, pair with a code from **Settings → Sharing & access**.

## Projects and conversation import

Chapter scans directories used by Claude Code, Codex, and Pi (turn on Pi under **Add more agents** to include Pi sessions).

- Git repositories active in the last 30 days with at least three conversations are pre-selected (excluding already-added projects). Use **Review all** to customize the selection.
- Your home directory, the system temporary directory, and `Downloads` are never offered on their own. Add one as a project first, for example `chapter project add ~`, and it appears in **Review all** with its conversations.
- Codex chats kept in its scratch folder count toward their Codex project.
- Conversations active in the last 30 days are imported so you can continue them in Chapter.

### Import limits

Conversation import is best-effort:

- Keeps the first user prompt and the most recent visible user/assistant messages (up to 200 messages total), omitting tool activity and attachments.
- Skips malformed/empty sessions, files over 4 GiB, sessions over 32 MiB of kept text/metadata, or sessions with over 100,000 records.
- Each import pass reads up to 100 conversations and 4 GiB per project. Reopen the Welcome page and select the project in **Review all** to continue importing a larger batch; already-imported conversations are skipped.
