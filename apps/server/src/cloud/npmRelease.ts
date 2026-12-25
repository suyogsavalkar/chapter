import {
  ServerNpmReleaseError,
  ServerNpmReleaseInput,
  ServerNpmRelease,
} from "@t3tools/contracts/server";
import {
  CLI_RELEASE_BASE_URL_ENV,
  CLI_RELEASE_CHECKSUMS_FILE,
  cliReleaseAssetUrl,
} from "@t3tools/shared/cliRelease";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Cache from "effect/Cache";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";

import { resolveNewestVersion } from "../cli/update.ts";

const LOOKUP_TIMEOUT = Duration.seconds(15);
const decodeInput = Schema.decodeUnknownEffect(ServerNpmReleaseInput);

const decodeRelease = Schema.decodeUnknownEffect(ServerNpmRelease);

/** The RPC name predates Chapter's move to GitHub release assets. */
export class NpmRelease extends Context.Service<
  NpmRelease,
  {
    readonly get: (
      input: ServerNpmReleaseInput,
    ) => Effect.Effect<ServerNpmRelease | null, ServerNpmReleaseError>;
  }
>()("t3/cloud/npmRelease") {}

export const make = Effect.fn("NpmRelease.make")(function* () {
  const http = yield* HttpClient.HttpClient;
  const environment = yield* HostProcess.Environment;
  const unreachable = () =>
    new ServerNpmReleaseError({ reason: "Chapter's releases could not be reached." });

  const lookupExact = Effect.fn("NpmRelease.lookupExact")(function* (version: string) {
    const base = environment[CLI_RELEASE_BASE_URL_ENV];
    const metadata = yield* http
      .get(cliReleaseAssetUrl(version, "chapter-release.json", base))
      .pipe(Effect.mapError(unreachable));
    if (metadata.status === 200) {
      const release = yield* metadata.json.pipe(
        Effect.flatMap(decodeRelease),
        Effect.mapError(unreachable),
      );
      if (
        release.version !== version ||
        release.databaseMigration === undefined ||
        release.databaseMigration < 1
      ) {
        return yield* unreachable();
      }
      return release;
    }
    if (metadata.status !== 404) return yield* unreachable();
    // A mirror with only checksums can confirm a version but cannot authorize a track switch.
    const url = cliReleaseAssetUrl(version, CLI_RELEASE_CHECKSUMS_FILE, base);
    const response = yield* http.head(url).pipe(Effect.mapError(unreachable));
    if (response.status === 404) return null;
    if (response.status < 200 || response.status >= 300) return yield* unreachable();
    return { version };
  });
  const lookupNewest = (channel: "stable" | "nightly") =>
    resolveNewestVersion(channel).pipe(
      Effect.provideService(HttpClient.HttpClient, http),
      Effect.tapError((error) => Effect.logInfo("release lookup failed", { cause: error.cause })),
      Effect.mapError((error) => new ServerNpmReleaseError({ reason: error.reason })),
      Effect.flatMap(lookupExact),
    );

  const cache = yield* Cache.makeWith(
    (spec: string): Effect.Effect<ServerNpmRelease | null, ServerNpmReleaseError> =>
      (spec === "latest" || spec === "nightly"
        ? lookupNewest(spec === "latest" ? "stable" : "nightly")
        : lookupExact(spec)
      ).pipe(
        Effect.timeoutOrElse({
          duration: LOOKUP_TIMEOUT,
          orElse: () => Effect.fail(unreachable()),
        }),
      ),
    {
      capacity: 32,
      timeToLive: (exit) => (Exit.isSuccess(exit) ? Duration.minutes(1) : Duration.zero),
    },
  );
  return NpmRelease.of({
    get: Effect.fn("NpmRelease.get")(function* (input) {
      const { spec } = yield* decodeInput(input).pipe(
        Effect.mapError(
          // oxlint-disable-next-line t3code/require-error-cause -- RPC wire error with no cause field; the reason already names the invalid input
          () => new ServerNpmReleaseError({ reason: "Invalid release version or track." }),
        ),
      );
      return yield* Cache.get(cache, spec);
    }),
  });
});

export const layer = Layer.effect(NpmRelease, make());
