# Chapter

Chapter is an always-on AI assistant for work, built on the user's existing AI subscriptions. Think of a trusted employee who understands the goal, takes responsibility for ongoing work, and figures out what to do next without waiting for a fresh assignment every morning. Users should be able to delegate that work without knowing what a repository, worktree, or provider session is.

## What to build for

Imagine a founder who has set up an Instagram content pipeline and asks Chapter to make one video every day. The goal is to get more independent shop owners to try the founder's bookkeeping app. That goal should guide which stories Chapter pitches and how it evaluates the videos.

Make it easy for the founder to teach Chapter about the account as they work. They can share a few past posts, add notes about their audience, or say, "Our best videos answer real questions from shop owners." Chapter should carry that knowledge into tomorrow's work. The founder should be able to see and edit what Chapter has learned in one place.

Each morning, Chapter should come prepared with ideas and a recommendation. If the founder wants to choose the topic, Chapter might ask:

> What should we cover today? I'd go with "Why did I make a profit but run out of cash?" We can show how buying inventory affects a shop's bank balance and walk through it in the app. Another option is a 30-second guide to setting aside sales tax. Do you have a different topic in mind?

Once the founder picks a topic, Chapter should move the video through the agreed workflow, from script to finished cut. If the founder has delegated topic selection too, Chapter should go ahead with its recommendation. If a decision is overdue, follow up and keep working on whatever can proceed. Use feedback and available results, especially trial signups, to improve future pitches.

- **Work toward the goal.** Keep the purpose behind each recurring task in view. Take the next authorized step and bring the user a recommendation when their judgment is needed.
- **Follow through.** Make background work recoverable after interruptions. Before retrying, check what already happened so a restart can't send the same message twice.
- **Respect the user's limits.** Work within granted permissions, active hours, and spending limits. Ask before taking consequential actions outside an existing authorization. Make it easy to pause or stop ongoing work.
- **Make progress easy to verify.** Show what happened, what comes next, and what needs a decision. Distinguish a failed check from a successful check that found nothing. Interrupt the user only when the result warrants their attention.

## Engineering priorities

Chapter is an unofficial fork of T3 Code. Preserve the [MIT license](LICENSE) and attribution. Use Chapter's own branding as required by the [trademark policy](TRADEMARK.md).

A Node WebSocket server wraps provider CLIs and agents (Codex, Claude Code, Cursor, Grok, OpenCode, Antigravity, Kiro, Pi, Muse Code, fx, GitHub Copilot) and serves the desktop and mobile clients.

### 1. Open at the core

Work in the open. Share the reasoning behind engineering decisions so contributors can understand and build on them.

### 2. Performance without compromise

Lots of apps have gotten bogged down with bad tech decisions and "slop". We regularly audit for performance regressions, often caused by sending too much data over websockets, css animations causing gpu spikes, lists being hard to render, and more. Make sure all changes are considerate of performance impact.

### 3. Remote ready

Chapter's WebSocket layer lets users manage work on another machine. Support direct connections over the local network, Tailscale, and tunnels through Chapter Connect.

### 4. Desktop and mobile

Build for Electron desktop (`apps/desktop` with `apps/web` as its renderer) and React Native mobile (`apps/mobile` on iOS and Android). Desktop can host the server for remote mobile clients. Standalone web deployments are outside the default scope.

### 5. Engineering velocity

Optimize for the time it takes to deliver a verified change. Start with the smallest change that fully solves the problem. Run independent work and checks in parallel when that saves time. If one step is blocked, keep moving on the others. When several agents contribute, give each a clear scope and make one responsible for verifying the combined result.

Scale parallelism by workload, not a flat agent count. On a 16 GB machine, up to **8 light agents** (editing, specs, audits, reviews, PR babysitting) can run in parallel as long as heavy local work (type-checking, full builds, multi-file tests, browsers, simulators) stays capped at **1–2 at a time**. Subagents run only the 1–2 test files they touched and never launch dev servers or full suites; let the feature owner serialize `vp run check:changed` and let GitHub CI own the full test suite. On larger or remote hosts, raise concurrency with available RAM.

When time is tight, cut optional scope. Never weaken types, silence a failing check, or skip required tests, review, or client verification to ship faster.

## A note from Theo

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

Developers may be working remotely through the same machine. Protect their data and keep their running tools and dev servers available.

## Terminology

- **you** = the agent reading this file. **we / us / maintainers** = the people building Chapter. **user** = person using Chapter. **assistant** = the user's persistent AI assistant in Chapter. **agent** = a coding agent that executes work.
- Domain terms (environment, project, thread, turn, provider, checkpoint, etc.): [00_glossary.md](docs/internals/00_glossary.md).

## The four ways to hurt yourself

1. **Killing by pattern.** Never `pkill -f`, `pgrep | kill`, or `kill` a PID you found by matching a name, path, or worktree string. Your own agent process has this worktree's path in its argv, and this machine runs several other dev servers at once. Kill only a PID you captured at spawn, or the owner of your port from `ss -H -ltnp` after confirming `/proc/<pid>/cwd` is your worktree.
2. **Writing to the live install.** `~/.t3/userdata` and `~/.chapter/userdata` are live application data directories. Reading or copying from it is fine. Never start a server against it, never open it read-write, never clean it up.
3. **Baking in origins.** Never set `VITE_HTTP_URL` or `VITE_WS_URL` for dev. Dev is single-origin and Vite proxies `/api`, `/ws`, `/oauth`, and `/.well-known`. Setting them bakes localhost into the bundle and silently breaks every remote browser.
4. **Unbounded loop scripts.** Cap ad hoc scripts that build, bundle, or replay data in a loop. Filling RAM gets other agents' sessions killed too. On Linux, wrap the command: `systemd-run --user --scope --quiet --collect --slice-inherit -p MemoryMax=4G -p MemorySwapMax=0 -- timeout -k 10 300 <command>` (`--scope` keeps it in your shell rather than detaching; `-k 10` kills it if it ignores SIGTERM). Where unavailable, cap item count and run time. After an unexpected kill (exit 137), make the job smaller before you run it again.

## Check desktop and mobile

The most common defect in this repo is a change that works on the path you tested and is missing everywhere else. Before calling any feature or fix done, walk this list and fill in the PR's **Surfaces** section (the `Surface Parity` review check reads it):

- **Entry points.** Chat view, Settings, command palette, and keybindings. Fixing one is not fixing the feature.
- **Clients.** Ship user-visible changes on desktop and mobile in the same PR. Explain any exception in **Surfaces**. Only platform-specific behavior or a fix for a feature absent from one client qualifies. New features must reach both clients wherever supported. Include core-command shortcuts on iPad hardware keyboards.
- **Shared logic.** Non-rendering logic goes in `packages/client-runtime`, never a new copy in an app, even if only one client uses it today. Before fixing such logic in one app, search both supported clients and `client-runtime` for a copy and fix every copy, or replace them with the shared version.
- **Providers.** Every provider adapter needs a decision, even if the decision is "not supported here".
- **Agents.** Capabilities a user triggers are service methods reachable by MCP tools and scheduled tasks, not inline handler code. A new field on a user command reaches the matching MCP tool's input too.
- **Contracts.** Wire changes go in `packages/contracts` so the server and both clients follow.
- **Reverse states.** Every way in needs a way out and a way to see it (snooze/unsnooze, close/reopen). A one-way door is a bug.
- **Connection modes.** Local, remote/relay, and tunnel; multi-device and multi-environment.
- **Languages.** During MVP, keep English copy inline wrapped for translation (`gt` / `<T>` / `msg`); CI skips `i18n:check` until pre-launch, though local `vp run check:changed` still checks catalogs, so run `vp run i18n:generate` in affected apps to keep them in sync without hand-translating non-English locales. See [14_i18n.md](docs/internals/14_i18n.md).
- **Docs.** Check whether the change makes existing guidance inaccurate. Follow [Documentation](#documentation).

## Dev servers and test data

See [00_development.md](docs/operations/00_development.md) for setup, ports, seeding (`vp run migrate-dev-db`), and [reusable dev auth](docs/operations/00_development.md#reusable-dev-credential). Agent-specific rules:

- **Worktree setup:** Wait while `.t3/setup-running` names a live PID; do not run `vp i` concurrently. If no `.t3/setup-*` marker exists, run `vp i` yourself.
- **Process lifecycle:** Start dev servers, Metro, and builds from your own shell so they exit with your session—never detach with `systemd-run`, `nohup`, `setsid`, or `tmux` unless asked. Stop background tasks with your harness's own stop (`vp` does not forward SIGTERM to child Vite/server processes).
- **Sharing (`vp run dev --share`):** Wait for `pairingUrl:` and hand the full URL to the user. Never wire `tailscale serve` by hand, open the URL yourself, or consume the user's one-time pairing link. Mint another with `node apps/server/src/bin.ts pair` if needed.
- **Test data:** Always copy in (never symlink) and refresh `statev2.sqlite`, not `state.sqlite`. Bring `secrets` / `settings.json` only if the flow under test needs them.
- **Extra checkouts:** Put `git worktree add` next to this worktree, not in `/tmp`, and remove it when done.

## Verifying

- Before you push, the feature owner runs `vp run check:changed` (its lock serializes whole-workspace passes; coordinate scoped runs under the 1–2 heavy-task cap). **Do not run repo-wide checks** (`vp run -r test`) unless asked—GitHub CI owns the full suite, and parallel subagents should stick to the targeted files they changed.
- Iterate with `vp test run <files>` (add `-t "<name>"` for large files) and `vp run check <paths>` (format, lint, type errors and the Effect rules in one pass; without paths it checks the whole workspace, which takes about a minute and 12 GB of RAM). Plain `vp lint` and `vp check` fail with an unknown `effecttsgo` plugin: only this script loads the Effect build of Oxlint. Run `node -e` snippets from the owning package (`effect` does not resolve from repo root).
- Proof of a fix is not automatically a permanent test: commit a new test only when it clears the keep bar in [15_testing.md](docs/internals/15_testing.md) (zero new tests is valid, and almost never add a new standalone test file for a single bug fix). Follow [15_testing.md](docs/internals/15_testing.md) for draining async work (no sleeps/polling), web browser tests (`await using screen = await render(...)`), and real-app [Scenarios](docs/internals/15_testing.md#scenarios) (`vp run scenarios:prove`).
- Verify user-visible changes in each affected client. Use `test-t3-app` for desktop and its renderer and `test-t3-mobile` for React Native (primary agent only; subagents do not launch dev servers). Inspect the rendered result and walk the flow as a user using the feature—checking layout, visual hierarchy, and ergonomics—and fix anything rough until you are satisfied before handing back. Use the free `Replay (dev)` provider unless the change depends on a real provider (then pick its cheapest model, e.g. Haiku or Luna). On mobile, run `vp run mobile:install <ios|android> [device-id]` before Metro rather than rebuilding from scratch.

## Evals

`evals/` checks how real models behave with Chapter's model-facing text: agent instructions, MCP tool descriptions and schemas, and generated titles. Before changing that text, read [evals/README.md](evals/README.md) and run the evals it names. When fixing a model behavior bug, add a case that fails before the fix.

## Branches and worktrees

- Start each independent change on a short-lived branch from freshly fetched `origin/main`. Keep `main` for integration. Publish through a pull request unless the developer explicitly requests a direct push.
- Give parallel writers separate branches and worktrees. A read-only reviewer can inspect the committed diff without another checkout. For each request, name one implementing agent as the feature owner. That agent integrates contributions on one branch, verifies the combined result, opens and updates the PR when authorized, and follows it through review and merge.
- Keep upstream syncs separate. A fork can be ahead and behind at the same time. Never reset Chapter to upstream to clear the comparison.

## Pull requests

- Never make a PR unless the developer explicitly asks you to do so.
- `origin` is not always GitHub. Check `git remote get-url origin` before your first forge command and use that forge's CLI and skill. See [Forge mirror](docs/operations/00_development.md#forge-mirror-optional).
- Before publishing, verify the forge targets `suyogsavalkar/chapter` and the base is `main` unless the developer specifies another target. Check the actual PR destination even when `origin` is correct. Never send a Chapter PR to `pingdotgg/t3code` by default.
- Run the pre-push checks above, inspect the diff against the intended base, and open or update the PR for this branch. Include verification results and any failures.
- Request **one independent review per PR** once the feature owner has verified the complete diff. Ask the reviewer to report all findings in one pass. Record the model and reviewed SHA in the PR body. If the model is unavailable, report the blocker.
- Alternate reviewers by Chapter PR creation order, including closed PRs. GPT-6.3 Astra Medium takes odd positions and Gemini 4 Neon Medium takes even positions. Count PRs only because issues share the number sequence.
- The feature owner resolves findings together, explains any dismissed findings, and inspects the full diff from the reviewed SHA to the final head. Rerun affected checks and client verification. Record the final SHA and evidence in the PR. Follow-up fixes do not trigger another agent review. Keep new scope out of the PR.
- Merge only with developer authorization, the independent review complete, all findings resolved, and required checks and approvals passing. An agent review cannot replace a required GitHub approval. Confirm the PR head still matches the verified SHA at merge time. Prefer squash merge, then fast-forward local `main` and clean up only the task's merged branches and worktrees.
- Conventional commit titles, plain language: `fix(web): new threads no longer spike CPU`.
- Body: the problem in a sentence or two, then how you fixed it. In Verification, list your proof (including ephemeral repro output or captures); `Tests kept: none` is normal when a fix does not clear the keep bar. End with the model and harness that did the work.
- UI changes need before/after images; motion or timing needs a short video. Upload PR evidence to GitHub—never commit PR-only screenshots or assets.
- One request is one PR. Split only when asked. Outside contributions follow [CONTRIBUTING.md](CONTRIBUTING.md#one-problem).
- When babysitting: call `watch_pull_request` and end your turn. Do not poll or sleep. Verify each bot finding against the source, fix real ones, dismiss false positives with a written reason. Stay quiet when nothing is new; stop when bots are green on the latest commit.

## Documentation

Most code changes do not need an internal documentation change. Agents can read the code.

- `docs/internals/` is for architectural decisions and their reasons, constraints that span components, and implementation traps that are hard to discover from the source. Before adding a paragraph, ask what a maintainer would get wrong without it. If reading the relevant code answers the question, leave it out.
- Do not document every feature, enumerate fields, methods, constants, timeouts, or migration numbers, narrate control flow, maintain file catalogs, or append PR summaries. Anything that can drift will drift; types, tests, and code already record the implementation. The glossary defines shared vocabulary; it is not a feature index.
- A local reason the code can't show goes in a short nearby code comment. Use an internal doc when the reasoning crosses boundaries or needs context the code cannot carry well. Link to the relevant source instead of copying it.
- When a documented decision or constraint changes, rewrite or remove the affected text. Do not append another account of the new behavior. A new internal page needs a distinct, durable reason to exist.
- `docs/user/` helps users accomplish tasks in the shipped product's voice, without implementation details or contributor tooling. Focus on what a feature does, how to start, and anything unintuitive—not descriptions of buttons, layouts, or UI tweaks.
- `docs/operations/` holds maintainer setup, release, and debugging runbooks. Keep end-user server instructions in `docs/user/`.

## Plans and work artifacts

- Do not commit implementation plans, research notes, or agent scratch files (keep temporary material outside the worktree).
- Track active maintainer work in its GitHub issue or project item; external proposals belong in Ideas discussions. A merged PR is the implementation record.

## Where code lives

- `apps/server` - WebSocket, event-sourced orchestration (`Orchestrator` → `EventSink` → `EffectWorker`), providers, checkpointing. Read [02_effect-services.md](docs/internals/02_effect-services.md) and `.repos/effect/LLMS.md`.
- `apps/desktop` - Electron shell and IPC. `apps/web` provides the React/Vite renderer. `apps/mobile` is the React Native client.
- `packages/contracts` - Effect/Schema wire contracts plus small derived helpers. No heavy runtime logic.
- `packages/shared` - shared runtime utils, subpath exports, no barrel.
- `packages/client-runtime` - client connection and domain state shared by desktop and mobile.
- `.repos/` - vendored read-only references. Never edit or import from them (`vpr sync:repos` updates them; if sparse-checked-out, read via `git show origin/main:.repos/<path>`).

### Internal docs by area

Read the matching doc before changing code in that area; code review enforces them.

| Area                                       | Read first                                                                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture & orchestration               | [00_glossary.md](docs/internals/00_glossary.md), [01_architecture.md](docs/internals/01_architecture.md)                                                                                          |
| Server Effect services & errors            | [02_effect-services.md](docs/internals/02_effect-services.md)                                                                                                                                     |
| Providers & ACP                            | [03_providers.md](docs/internals/03_providers.md)                                                                                                                                                 |
| Auth, MCP, guest links, assets, security   | [04_environment-auth.md](docs/internals/04_environment-auth.md), [SECURITY.md](SECURITY.md)                                                                                                       |
| Remote routes, peer links, previews        | [05_remote.md](docs/internals/05_remote.md)                                                                                                                                                       |
| Chapter Connect & relay                    | [06_t3-connect.md](docs/internals/06_t3-connect.md)                                                                                                                                               |
| Server updates & crash recovery            | [07_server-updates.md](docs/internals/07_server-updates.md)                                                                                                                                       |
| Telemetry & analytics                      | [08_product-analytics.md](docs/internals/08_product-analytics.md)                                                                                                                                 |
| Client connection & sync runtime           | [09_connection-runtime.md](docs/internals/09_connection-runtime.md)                                                                                                                               |
| Web UI primitives, styles & React Compiler | [10_web-ui.md](docs/internals/10_web-ui.md)                                                                                                                                                       |
| Mobile layout, navigation & dev lifecycle  | [11_mobile-layout.md](docs/internals/11_mobile-layout.md), [12_mobile-navigation.md](docs/internals/12_mobile-navigation.md), [13_mobile-development.md](docs/internals/13_mobile-development.md) |
| Translations & UI copy                     | [14_i18n.md](docs/internals/14_i18n.md)                                                                                                                                                           |
| Writing & reviewing tests                  | [15_testing.md](docs/internals/15_testing.md)                                                                                                                                                     |
| Wire budgets, server metrics & perf        | [16_performance-regressions.md](docs/internals/16_performance-regressions.md)                                                                                                                     |
| Repo & package scripts                     | [17_scripts.md](docs/internals/17_scripts.md)                                                                                                                                                     |
| Desktop and mobile parity                  | [18_client-parity.md](docs/internals/18_client-parity.md)                                                                                                                                         |

## Taste

- Complexity belongs at the adapter boundary. Orchestration stays pure, UI stays dumb.
- Client mutations use `createEnvironmentRpcCommand`, declare protected methods in `CLIENT_GUARDED_RPC_SCOPES`, and gate UI with `permissionAtom` (server stays authoritative). Keep raw RPC clients inside `rpc/`.
- Server features are Effect services using `Effect.fn("Service.operation")` with thin transport handlers; see [02_effect-services.md](docs/internals/02_effect-services.md).
- `apps/web/src/components/ui` exports own their look (`shadcn/no-restyle` enforces this); see [10_web-ui.md](docs/internals/10_web-ui.md).
- Inferred types over annotations. `any` is the enemy.
- Default to no comment. Write one only for a constraint, external quirk, or invariant the code can't show (1–4 lines max; `t3code/no-low-value-comments` enforces this).
- React effects are only for synchronizing with external systems. Derive in render and act in handlers; any remaining effect states its reason via `// oxlint-disable-next-line t3code/no-unreasoned-state-sync -- <why>`.
- No continuously repainting animations; they peg the GPU on high-refresh displays.
- Security matters, but do not over-index on dev-mode or maintainer-only features. Read [SECURITY.md](SECURITY.md) before auditing or triaging reports.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.
