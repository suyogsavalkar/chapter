# Product usage data and diagnostics

Chapter sends no usage events, agent feedback, crash reports or connection traces. Chapter has no default collection endpoint. Logs, traces and crash details stay on your devices.

Someone who runs their own collection service can [set a destination](#set-your-own-destination). Each kind of data then still needs its own opt-in.

## Without a destination

- Telemetry is **Off** and locked on every computer that runs Chapter. **Settings → General → Privacy & telemetry** in the web and desktop apps names `CHAPTER_TELEMETRY_HOST` as the reason.
- Agents are not offered the feedback tool, and `chapter feedback` refuses to send. `chapter feedback list` still shows reports saved on this computer.
- The mobile app hides the crash report and connection trace switches, and gives the computers it connects to no analytics details.
- Settings copied from the upstream app change nothing. Chapter ignores `T3CODE_TELEMETRY_HOST`, `T3CODE_RELAY_CLIENT_OTLP_TRACES_*` and `T3CODE_MOBILE_OTLP_TRACES_*`, and a saved Minimal or Full stays Off.

These keep working: [export to your own OpenTelemetry receiver](#export-diagnostics-to-your-own-opentelemetry-receiver), local logs and [diagnostics](./diagnostics.md), and **Copy crash report** in the mobile app's **Diagnostics** settings. Features that need the network, such as your AI providers, Chapter Connect and update checks, still use it.

## Set your own destination

| Data                                           | Variable                                                     | When it is read            |
| ---------------------------------------------- | ------------------------------------------------------------ | -------------------------- |
| Usage events and agent feedback                | `CHAPTER_TELEMETRY_HOST`                                     | When the server starts     |
| Connection traces from server, desktop and web | `CHAPTER_RELAY_CLIENT_OTLP_TRACES_URL`, `_DATASET`, `_TOKEN` | At build, or by the server |
| Mobile crash reports                           | `CHAPTER_MOBILE_CRASH_REPORTS_URL`                           | When the app is built      |
| Mobile connection traces                       | `CHAPTER_MOBILE_OTLP_TRACES_URL`, `_DATASET`, `_TOKEN`       | When the app is built      |

`CHAPTER_TELEMETRY_HOST` must be an HTTPS address, or HTTP on this computer. Events go to `/v2/events` there. Upstream addresses are refused. Server, desktop and web connection traces need this variable as well as their own. The desktop app does not read it from your login shell profile, so set it in the environment that starts the app.

Whoever runs the destination decides how long data is kept and handles requests to see or delete it.

## Levels

With a destination set, choose a level in **Settings → General → Privacy & telemetry**. The mobile app has no level: the computer a phone is connected to sends the usage events, at that computer's level.

- **Off** (the default) sends no usage events, error reports, connection traces or agent feedback.
- **Minimal** sends [individual usage events](#what-minimal-would-send) with hashed IDs, and connection traces if they have a destination.
- **Full** adds [custom model names and more diagnostics](#what-full-would-add). A custom model name can reveal a private deployment, an internal proxy or a company name. Chapter filters out URLs and common token patterns, but filtering cannot catch every sensitive value.

Usage events never include prompts, responses or file contents.

### What Minimal would send

- **App and host:** app version, release channel, operating system, CPU architecture, WSL distribution family (such as Ubuntu or "other"), server mode, and client type.
- **Clients:** surface (web, desktop, mobile, or CLI), browser name, device type and model, how the client connects, and the number of threads and projects.
- **Turns:** provider, catalog model name, reasoning effort, service tier, permission and interaction mode, how the turn started (for example scheduled or by a subagent), outcome, duration, and token counts.
- **Tools and features:** names of Chapter's own tools that agents call, their outcome and error code, delegated task results, some feature names, and the outcome of ChatGPT sign-in and account transfer.
- **Links:** hashed IDs that link an install to its devices and Chapter Connect account. See [Identifiers](#identifiers).

Each event has its own ID and timestamp. Minimal omits custom model names. No level sends repository names. A model name is sent when Chapter's bundled catalog has it, or when the provider's own list has it and you sign in to the vendor directly: a personal Google account or Gemini API key for Antigravity, a ChatGPT or OpenAI API key account for Codex, a Claude subscription or Anthropic API key for Claude. A direct sign-in can list early-access models, and their names are then sent. Any other model appears as `custom:<driver>`, for example `custom:codex`. This covers a custom endpoint or gateway, a cloud deployment such as Bedrock, Gemini Enterprise or Agent Platform, and a sign-in that Chapter cannot identify. Grok Build, Kiro and Muse Code have no bundled catalog, so they use the provider's own list in the same way.

### What Full would add

- Custom model names, after filtering.
- Provider sign-in type (such as a Claude plan, an API key or a custom endpoint), the number of provider instances, and the provider drivers you enabled.
- Names of settings you changed from their default, never their values. This includes the Labs features you turned on.
- How many tool calls of each kind a turn made: commands, file changes, file searches, web searches, subagents, and other tools. Never a command or a file path.
- How many times a turn used each tool from a fixed list: the built-in tools of a provider, such as Read and Grep, and Chapter's own tools. Every other tool is counted together as "other". Full never sends the name of an MCP server or of a custom tool.
- The version of the provider CLI, when it is a plain version number.
- Time to first output, how long the database took to open at startup, and event-loop stall signals with memory use.
- A summary of slow operations, at most once every 6 hours: how many app requests and Git operations ran, their typical and slowest times, the 10 slowest of each by name, and the size of the database file. Live updates that stay open are not counted. The names are the names of the operations in Chapter's code. The summary has no arguments, paths, branch names or SQL.
- A count each time a provider process stops by itself during a turn, with the provider name.
- A count when the desktop window's process dies or the server did not stop cleanly, with a reason from a fixed list. Chapter sends at most one of these an hour for each.
- The result of a server update: committed, rolled back or failed, with the two version numbers.
- Automatic error reports: the error class or failure code, up to 8 Chapter source file names with line numbers, a fingerprint, and a repeat count. Reports about a provider run add the provider and model. Reports never include the error message or the full stack.

## Identifiers

- **Install ID.** At Minimal or Full, each server creates a random ID in the `anonymous-id` file in its state directory. Events carry a SHA-256 hash of it. Off creates no ID.
- **Device and account IDs.** A connecting client can give the computer hashes of a random device ID and its Chapter Connect account ID. The web and desktop apps do this only at Minimal or Full, and the mobile app only when it was built with `CHAPTER_TELEMETRY_HOST`. Chapter does not use your Claude, OpenAI or other provider account to identify you.

## How your choice applies

Your choice is saved on this device. Chapter also writes it to each connected host that you can change and that is not locked. Settings lists a host when its level differs from this device.

- **Lowering** applies at once to those hosts. Later, a device with the lower choice also lowers a host when it connects, unless the host has a newer choice. This uses the time of each choice, so device clocks can change the result. A tie goes to the more private level.
- **Choosing Full** applies immediately to this device and to your connected computers that are below Full. If one of them is Off, Chapter asks first, and only the computers you select change. A host that connects later keeps its level. To include it, apply Full again.
- **Raising to Minimal** asks first, and applies only to the hosts you select. Hosts you did not select keep their level. Lowering this device never raises a host that is lower, unless you select it.
- **Not changed:** read-only connections, offline hosts, hosts locked by an [environment variable or managed policy](#environment-variables-and-managed-policies), and hosts too old for the three levels. When Chapter asks you to confirm a change, it lists each with the reason. Change a read-only host on the host itself. Old hosts ignore the saved choice, so turn them off with an environment variable. A host that keeps its level also keeps what this device told it when it connected (its hashed ID, app version and operating system, and at Full the names of its Labs toggles) until this device connects again.
- **Paused hosts:** a desktop app sends nothing until your login shell answers (see [below](#environment-variables-and-managed-policies)). Settings shows it as paused with its saved choice. Full does not raise it, and a raise to Minimal does not select it by default.
- **Failed saves:** a host that does not accept the change is listed as not changed. If this device cannot save a lower level, it uses the lower level until you reload or restart the app, and you can apply the level again to retry. If it cannot save a higher level, no host is raised.
- **Unreadable settings:** if a saved choice exists but cannot be read when Chapter starts, Chapter uses Off until it can. A server that is running keeps the last level it read.

## Turning telemetry off

Each device or host that applies Off stops sending telemetry, drops queued events and cancels retries. Turning telemetry back on does not send the discarded events. Requests already in progress can finish, and data already sent stays with whoever runs the destination.

## Environment variables and managed policies

These take precedence over the saved setting and lock it. Settings then shows the locked level and names what locks it.

- **Server / CLI:** set `T3CODE_TELEMETRY_TIER=off|minimal|full`, `T3CODE_TELEMETRY_ENABLED=false`, or `DO_NOT_TRACK=1` before starting. Precedence: managed policy, then a missing `CHAPTER_TELEMETRY_HOST`, then `DO_NOT_TRACK`, then `T3CODE_TELEMETRY_ENABLED=false`, then `T3CODE_TELEMETRY_TIER`, then `T3CODE_TELEMETRY_ENABLED=true`, then CI detection, then the saved setting. An unknown `T3CODE_TELEMETRY_TIER` value means Off. `T3CODE_TELEMETRY_ENABLED=true` turns a saved Off into Minimal.
- **Desktop app:** the app also reads these opt-outs from your login shell profile (macOS and Linux) or PowerShell profile (Windows), and sends nothing until your shell answers.
- **Managed policy:** administrators can set `"telemetry": false` in [managed policy](./managed-policy.md#other-capabilities) for servers and desktop apps.

`T3CODE_OTEL_SDK_DISABLED` and `OTEL_SDK_DISABLED` stop connection traces, and also your own OpenTelemetry export.

## Separate diagnostics

- **Connection traces** contain step timings, request paths, environment and thread IDs, error types, an app session ID and the app version. They leave out addresses, logs, error messages and stack frames.
- **Mobile crash reports** contain the error message, the stack trace, session and install IDs, app and device details, and startup timing.
- **Mobile switches.** In an app built with the matching destination, **Send crash reports** and **Send connection traces** appear in the app's **Diagnostics** settings. Both start off. A computer's telemetry level does not change them.
- **On-device crash details.** The phone can keep raw crash details, including error messages, on the device. **Copy crash report** copies them for you to share. Read the report before you share it.

## Agent feedback

With a destination set and telemetry at Minimal or Full, your agent can report a Chapter problem to that destination. Choose how in **Settings → Maintenance → Agent feedback**.

- **When I ask** (default) shows you a report when you ask for one. Nothing is sent until you approve it.
- **Off** disables the feedback tool and `chapter feedback`.
- **Automatic** also lets agents report problems on their own, and enables `chapter feedback` (up to 10 reports per hour). These reports contain the problem kind, tool or command name, error code, provider and model, and no report or conversation text.

A report you approve contains what the agent expected, what happened, and any workaround (up to 300 characters each), plus an outline of recent turns without their text. If you select **Include the conversation**, it also contains up to 16 KB of conversation text.

Before saving a report, Chapter tries to remove your home folder, username, hostname, workspace paths, branch, project title, Git remotes, and secret-like strings. This is best effort, so read the preview. Reports are sent without your install ID or host details.

Chapter keeps a copy of each report on your machine. See them with `chapter feedback list [--json]`.

## Agent activity for mobile notifications

**Settings → Sharing & access → Publish agent activity** sends project and thread titles, model names, and turn status to the Chapter Connect relay for [mobile notifications and live activities](./remote-access.md#mobile-notifications). This is not telemetry, and neither the telemetry level nor a missing destination changes it. Turn it off on the host if you don't want it.

## Export diagnostics to your own OpenTelemetry receiver

This sends traces, metrics, and logs to a receiver that you run. It is separate from Chapter's telemetry: it needs no `CHAPTER_*` variable, and Off does not stop it.

Open **Settings → Maintenance → Diagnostics** (per environment), enter OTLP HTTP endpoints (for example `http://localhost:4318/v1/traces`), save, and restart the server. Use **Test** to check the connection.

`T3CODE_OTLP_*_URL` and the standard `OTEL_EXPORTER_OTLP_*` variables override saved settings. For auth and protobuf, use `T3CODE_OTLP_HEADERS` / `T3CODE_OTLP_PROTOCOL=http/protobuf` or the standard `OTEL_EXPORTER_OTLP_*` equivalents.

Saved endpoints are sent without headers. For a receiver that needs auth headers, set its endpoint with `T3CODE_OTLP_*_URL` plus `T3CODE_OTLP_HEADERS`, or with `OTEL_EXPORTER_OTLP_ENDPOINT` / `OTEL_EXPORTER_OTLP_<SIGNAL>_ENDPOINT` plus the matching `OTEL_EXPORTER_OTLP_[<SIGNAL>_]HEADERS`.
