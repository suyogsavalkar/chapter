# Product analytics

[User promises and precedence](../user/telemetry.md) · [Tier resolution](../../packages/shared/src/otelEnvironment.ts)
· [Fleet decisions](../../apps/web/src/lib/telemetryFleet.logic.ts)

## Destinations

- **No default destination.** Chapter is a fork, and none of its product data may reach the upstream service. Each channel sends only to a variable with a `CHAPTER_` name: `CHAPTER_TELEMETRY_HOST` (usage events and feedback), `CHAPTER_RELAY_CLIENT_OTLP_TRACES_*`, `CHAPTER_MOBILE_OTLP_TRACES_*` and `CHAPTER_MOBILE_CRASH_REPORTS_URL`. Do not add a fallback, and do not read the upstream `T3CODE_*` names for these: a copied environment still holds Chapter's hosts and tokens. For the same reason crash reports are not derived from `T3CODE_RELAY_URL`.
- **Gate on the destination, not on consent.** A copied configuration can also carry `full` or `T3CODE_TELEMETRY_ENABLED=true`. `resolveTelemetryStatus` therefore answers `off`, locked by `CHAPTER_TELEMETRY_HOST`, before it reads any opt-in. Error reports, feedback delivery and relay tracing consent follow that status, so relay traces need this variable as well as their own.
- **[`public-config.ts`](../../scripts/lib/public-config.ts) blanks the old trace names.** Build configs still use the `T3CODE_*`, `VITE_*` and `EXPO_PUBLIC_*` names internally, and it merges raw env files. It writes empty strings because callers assign the result to `process.env`, which turns `undefined` into the text "undefined".
- **Feedback is hidden, not only undelivered.** Without a destination the MCP tool, the agent instruction and the `agentFeedback` capability are all absent, which also hides the setting in clients.
- **User OpenTelemetry is not part of this.** `T3CODE_OTLP_*_URL`, `OTEL_EXPORTER_OTLP_*` and the saved endpoints are the user's own receiver. No gate here may touch them.

## Consent

- The default is Off. Unreadable consent also means Off, without a timestamp.
  Desktop sends nothing until the preferred shell answers. A working fallback PATH cannot establish consent.
- Only `server.setTelemetryTier` changes host consent. Keep the saved tier and timestamp together.
  Locks and pauses cap collection without changing saved choices.
  Check consent before and after reading IDs on web and desktop, including for remote connections.
- Until the primary host reports, [web and desktop](../../apps/web/src/lib/telemetryFleet.ts)
  apply the last stored lock, if any. A remote host that connects first can receive client details
  before a new Off lock takes effect or miss them until reconnect after that lock is removed.
- Background sync only lowers. Skip offline, legacy, locked and read-only hosts. Never propagate
  defaults or overwrite a newer choice. Ties favor privacy. Try each choice once per host
  per connection. Retry failed writes after reconnect.
- Raise only explicit, still-eligible targets. Review raises to Minimal. Full applies immediately
  unless a target host is Off, which requires review. Failed local saves can lower but never raise.
- Enforce the tier at collection and delivery. Never backfill past events on a raise.
  On reduction reproject queued batches or drop them, clear pending repeats and invalidate in-flight
  retries even if consent returns. Off neither flushes nor reports the change.
- Web relay tracing needs device and primary-host permission. Respect exporter kill switches.
  [End the consent interval](../../packages/shared/src/relayTracing.ts) immediately on withdrawal.
  Mobile usage follows each host. Mobile crash and trace switches are independent and opt-in.
  A mobile client sends analytics fields only when built with `CHAPTER_TELEMETRY_HOST`.

## Data boundaries

- Generate a random install identity only when permitted. Never derive identity from provider
  accounts. Accept only [hashed IDs](../../packages/shared/src/telemetryId.ts) from clients.
  Ingest keys owner IDs. Resolve owners at query time and never merge distinct Connect accounts.
- Attribute fields to the originating socket. Never infer a client from the server.
  Count turns by command ID. Reconnecting inflates connection counts.
- Deploy ingest allowlists before adding [sender fields](../../apps/server/src/telemetry/eventProjection.ts).
  Drop unknown fields. No repository names, credentials, prompts or paths in usage events.
  At Minimal treat unverified model names as custom. [Provider routes](../../apps/server/src/telemetry/ProviderDimensions.ts)
  must distinguish direct sign-in from custom, tenant and unknown endpoints.
- Even at Full use closed tool names and setting names only. Aggregate calls. Per-call events
  once generated a million rows daily. Client errors need Full on both ends. Extract app frames
  on device after stripping the message. Never send messages or raw stacks.
- For `t3_thread_read` rates, use only `mcp.tool.invoked` rows with `batchSize` and sum that field
  by outcome. These are Full counts at the caller. `delivery` distinguishes local and linked reads.
  On `thread_not_found`, `mode` describes the ID form when known. Minimal and inbound peer
  failures have no denominator. A missing shell can also mean the thread was deleted.
- An MCP call without a calling thread has `callerProvider` `unknown`. Its `callerOrigin` says how
  it connected: `cli`, `linked` or `mcp_client`.
- [Feedback](../../apps/server/src/feedback/FeedbackService.ts) gets no install ID or host context.
  Scrub reports. Conversation text requires preview and explicit send even in Automatic.
  Off keeps approved feedback local.
- Chapter runs no ingest service yet. One must serve `/v2/events` with the allowlists and owner
  keying, and keep network metadata out of its rows, before a build sets the destination.
  Before downgrading to a build that ignores saved consent, set and verify
  `T3CODE_TELEMETRY_ENABLED=false`.
