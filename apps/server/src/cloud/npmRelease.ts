import {
  ServerNpmReleaseError,
  ServerNpmReleaseInput,
  type ServerNpmRelease,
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

/**
 * Reads Chapter's GitHub releases. The npm name is the wire method's: npm's `t3` package is Chapter.
 * Releases carry no `databaseMigration`, so hosts and clients refuse to leave Nightly in place.
 */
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
    const url = cliReleaseAssetUrl(
      version,
      CLI_RELEASE_CHECKSUMS_FILE,
      environment[CLI_RELEASE_BASE_URL_ENV],
    );
    const response = yield* http.head(url).pipe(Effect.mapError(unreachable));
    if (response.status === 404) return null;
    if (response.status < 200 || response.status >= 300) return yield* unreachable();
    return { version };
  });
  const lookupNewest = (channel: "stable" | "nightly") =>
    resolveNewestVersion(channel).pipe(
      Effect.provideService(HttpClient.HttpClient, http),
      Effect.map((version) => ({ version })),
      Effect.tapError((error) => Effect.logInfo("release lookup failed", { cause: error.cause })),
      Effect.mapError((error) => new ServerNpmReleaseError({ reason: error.reason })),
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
