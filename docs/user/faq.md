# FAQ

## What do I pay for?

Chapter is free. Use your existing Claude Code subscription or another [provider account](./install.md#providers). Chapter Connect includes three host machines. A phone or browser controls a host and doesn't count toward this limit.

## Can I add a bunch of accounts for one provider?

Chapter isn't the place to manage a pile of accounts. Switching between them automatically can break a provider's terms and get you banned.

A separate work account is fine. Setup for two: [Codex](./providers-codex.md#use-multiple-accounts) · [Claude](./providers-claude.md#multiple-accounts-and-presets). For a bigger pool, manage them outside Chapter with a self-hosted proxy like [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI). After you set up a hub, Chapter can show its pooled limits under Usage. [Connect a hub](./usage.md#connect-a-cliproxyapi-hub)

## Can I use local models or an API key?

See [Claude routers](./providers-claude.md#openrouter-and-local-routers) and [text generation](./text-generation.md) for titles and summaries. Chat requires a configured agent.

## Where does my code go?

Your host runs the agent, which sends context to its provider. [Chapter Connect](./remote-access.md) routes remote sessions through a Cloudflare tunnel when a direct route isn't available. Check [telemetry and mobile diagnostics](./telemetry.md) separately.

## Why is my provider missing?

Check the CLI and sign-in on the host. Set its [Command](./install.md#providers) if the server uses a different `PATH`. For connection failures check [environment diagnostics](./t3-connect-troubleshooting.md).

## Open source licenses

Open **Settings → About → Legal → Open source licenses → View licenses** or **Settings → About Chapter → Open source licenses** on mobile.

## Can I fork or redistribute Chapter?

Chapter is an unofficial fork. The [MIT license](../../LICENSE) covers the source code. The [upstream trademark policy](../../TRADEMARK.md) explains why forks need independent branding.
