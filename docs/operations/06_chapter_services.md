# Chapter service decisions

Use this log before enabling a hosted service in a Chapter build. A working development build needs no Chapter cloud account. Never copy credentials or publishing targets from another product.

## Product analytics

Keep collection off for the MVP. If we introduce analytics, start with questions that tell us whether Chapter is doing useful work.

| Question                          | Candidate measure                                                               |
| --------------------------------- | ------------------------------------------------------------------------------- |
| Can someone delegate work?        | First recurring task scheduled and first successful run                         |
| Does Chapter follow through?      | Runs completed on time, interrupted runs recovered, duplicate actions prevented |
| Where does work stall?            | Time waiting for approval, retries, failed handoffs                             |
| Does the product stay responsive? | Startup duration, connection failures and slow interactions                     |

These are proposals. Before collecting events, choose a Chapter endpoint, decide what consent is required, and publish the fields, retention period and deletion procedure. Keep prompts, outputs, file names, account identifiers and provider credentials out of usage reports. Keep manual feedback separate and show the full report before sending it.

## Replacement services

- **Support.** Use [Chapter Issues](https://github.com/suyogsavalkar/chapter/issues) for public bugs. Review diagnostics for personal information before posting. Choose a private security contact before public distribution.
- **Privacy and legal.** The repository documents [diagnostics](../user/telemetry.md) and the [software license](../../LICENSE). Have the owner supply a privacy notice and terms before offering hosted accounts.
- **Releases.** Use [Chapter releases](https://github.com/suyogsavalkar/chapter/releases) for binaries. Verify signing, checksums and the update feed against a Chapter build before distributing it.
- **Mobile.** Supply Chapter's store listings, signing credentials, push credentials and update project before enabling store promotion. The iOS update link needs the numeric Apple listing ID in `EXPO_PUBLIC_CHAPTER_APP_STORE_ID`.
- **Remote access.** Local pairing and private networking remain available. A hosted service needs its own relay, identity provider, callback origins, account support and deletion email configuration. Review crash and connection diagnostics separately before enabling them.
- **Model catalog.** Review provider changes in Chapter before publishing new defaults. Keep a bundled catalog for offline use.
- **Build cache.** Local builds work without a remote cache. Before enabling native client CI, configure a Chapter-owned endpoint in `.task-cache.json` and issue separate credentials.
