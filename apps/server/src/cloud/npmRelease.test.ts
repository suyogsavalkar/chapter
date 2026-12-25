import { expect, it } from "@effect/vitest";
import { ServerNpmReleaseError } from "@t3tools/contracts/server";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Result from "effect/Result";
import * as TestClock from "effect/testing/TestClock";

import * as NpmRelease from "./npmRelease.ts";

const nightly = "0.1.5-nightly.20261030.1";
const index = JSON.stringify([{ tag_name: `v${nightly}` }, { tag_name: "v0.1.4" }]);

const makeService = (respond: (url: string) => Response, urls: string[] = []) =>
  NpmRelease.make().pipe(
    Effect.provideService(HostProcess.Environment, {}),
    Effect.provideService(
      HttpClient.HttpClient,
      HttpClient.make((request) => {
        const url = `${request.method} ${request.url}`;
        urls.push(url);
        return Effect.succeed(HttpClientResponse.fromWeb(request, respond(url)));
      }),
    ),
  );

it.effect.each([
  { spec: "latest", version: "0.1.4" },
  { spec: "nightly", version: nightly },
])("resolves $spec from Chapter's release index and caches it for a minute", (fixture) =>
  Effect.gen(function* () {
    const urls: string[] = [];
    const service = yield* makeService(() => new Response(index), urls);
    expect(yield* service.get({ spec: fixture.spec })).toEqual({ version: fixture.version });
    expect(yield* service.get({ spec: fixture.spec })).toEqual({ version: fixture.version });
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("https://api.github.com/repos/suyogsavalkar/chapter/releases?");
    yield* TestClock.adjust("1 minute");
    yield* service.get({ spec: fixture.spec });
    expect(urls).toHaveLength(2);
  }),
);

it.effect("finds an exact version by its published checksums, and reads a 404 as unpublished", () =>
  Effect.gen(function* () {
    const urls: string[] = [];
    const service = yield* makeService(
      (url) => new Response(null, { status: url.includes("v9.9.9") ? 404 : 200 }),
      urls,
    );
    expect(yield* service.get({ spec: nightly })).toEqual({ version: nightly });
    expect(yield* service.get({ spec: "9.9.9" })).toBeNull();
    expect(urls[0]).toBe(
      `HEAD https://github.com/suyogsavalkar/chapter/releases/download/v${nightly}/SHA256SUMS`,
    );
  }),
);

it.effect("reports an unavailable lookup, not an unpublished release, and retries it", () =>
  Effect.gen(function* () {
    let calls = 0;
    const service = yield* makeService(
      () => new Response(null, { status: (calls += 1) === 1 ? 503 : 200 }),
    );
    const first = yield* service.get({ spec: nightly }).pipe(Effect.flip);
    expect(first).toBeInstanceOf(ServerNpmReleaseError);
    expect(yield* service.get({ spec: nightly })).toEqual({ version: nightly });
  }),
);

it.effect("gives up on a stalled release index", () =>
  Effect.gen(function* () {
    const service = yield* makeService(() => new Response(new ReadableStream()));
    const stalled = yield* service.get({ spec: "latest" }).pipe(Effect.result, Effect.forkChild);
    yield* TestClock.adjust("15 seconds");
    expect(Result.isFailure(yield* Fiber.join(stalled))).toBe(true);
  }),
);

it.effect("rejects an invalid release spec before any request", () =>
  Effect.gen(function* () {
    const service = yield* makeService(() => new Response(index));
    const found = yield* service
      .get({ spec: "--registry=https://example.com" })
      .pipe(Effect.result);
    expect(Result.isFailure(found)).toBe(true);
  }),
);
