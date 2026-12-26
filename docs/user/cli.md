# CLI reference (`chapter`)

The `chapter` command runs and manages Chapter servers, background services, remote access, threads, workflows, and diagnostics. Run `chapter --help` or `chapter <command> --help` for full flags.

See [Install Chapter](./install.md#command-line) for setup.

## Running and connecting

| Command                            | Description                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `chapter [path]` / `chapter start` | Start a foreground server and open the web app (optionally in a project directory).                                                   |
| `chapter serve`                    | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                          |
| `chapter app [path]`               | Open a directory as a project/thread in the running desktop app.                                                                      |
| `chapter up`                       | Interactive setup for remote access (Chapter Connect and/or LAN) plus background service (`--connect`, `--lan`, `--no-lan`, `--yes`). |
| `chapter connect`                  | Manage Chapter Connect (`chapter connect`, `--for <email>`, `request`, `status`, `login`, `logout`, `link`, `unlink`).                |
| `chapter status`                   | Show how other devices can reach this host (`--json`).                                                                                |
| `chapter pair`                     | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                         |

## Background service and updates

| Command                    | Description                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chapter service`          | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `chapter update [version]` | Update `chapter` and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                               |
| `chapter install`          | Install this version as the `chapter` command. To install the background service, run `chapter service install`.                                    |
| `chapter uninstall`        | Remove the launcher, background service, and downloaded versions (keeps `~/.chapter/userdata` and `service.env`).                                   |

## Threads, projects, and workflows

| Command            | Description                                                                                                                                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chapter thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `settle`, `unsettle`, `list`; supports `--wait`, `--json`, `--worktree`, `--local`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-chapter-thread). |
| `chapter project`  | Manage projects on the host (e.g. `chapter project add <path> --track <folder>`).                                                                                                                                                                                |
| `chapter workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                                                           |

## Environments, auth, themes, and policy

| Command               | Description                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `chapter environment` | Name this environment on every device (`chapter environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `chapter auth`        | Manage pairing codes, sessions, and Chapter Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`).                                |
| `chapter theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                        |
| `chapter policy`      | Validate, inspect, sign, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`, `sign`).                                    |

## Diagnostics and maintenance

| Command                 | Description                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `chapter doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `chapter browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `chapter browser open`  | Open a URL in the thread's built-in browser or the default browser; Linux terminals use it as `BROWSER`.   |
| `chapter trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `chapter triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the Chapter triage playbook.               |
| `chapter feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
