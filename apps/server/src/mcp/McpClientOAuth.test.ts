// oxlint-disable effecttsgo/node-builtin-import -- the fake OAuth server is a plain node:http server the client reaches over a real socket
import * as NodeHttp from "node:http";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import type { ResolvedMcpServer } from "@t3tools/contracts/agentTools";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as TestClock from "effect/testing/TestClock";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ServerConfig from "../config.ts";
import * as McpClientOAuth from "./McpClientOAuth.ts";

interface TokenRequest {
  readonly grant: string;
  readonly basic: boolean;
  readonly secretInBody: boolean;
}

/**
 * An OAuth MCP server that registers clients itself; its first token expires in a minute.
 * Options point its resource at another authorization server or change what its metadata says.
 */
const oauthServer = (
  options: {
    readonly tokenEndpointBase?: string;
    readonly authorizationServer?: string;
    readonly issuer?: string;
    readonly basicOnly?: boolean;
    readonly tokenError?: string;
    /** Where the metadata lives: the usual well-knowns, only under an issuer's path (OpenID
     * Connect), or only in the challenge to an unauthenticated request. */
    readonly discovery?: "standard" | "oidc-appended" | "challenge";
    /** Metadata past the size T3 reads. */
    readonly oversizedMetadata?: boolean;
    /** Takes the address of a client's metadata document as its client ID. */
    readonly clientMetadata?: boolean;
  } = {},
) =>
  Effect.acquireRelease(
    Effect.promise(
      () =>
        new Promise<{
          readonly base: string;
          readonly url: string;
          readonly grants: Array<string>;
          readonly tokenRequests: Array<TokenRequest>;
          /** The client ID each token request named. */
          readonly tokenClientIds: Array<string | null>;
          readonly registrations: Array<string>;
          /** What the next refresh answers; a normal grant when unset. */
          refresh: { readonly status: number; readonly body: unknown } | undefined;
          /** A refresh with a set answer says it arrived, and sends it once released. */
          held: { readonly arrived: () => void; readonly release: Promise<void> } | undefined;
          readonly close: () => void;
        }>((resolve) => {
          const discovery = options.discovery ?? "standard";
          const grants: Array<string> = [];
          const tokenRequests: Array<TokenRequest> = [];
          const tokenClientIds: Array<string | null> = [];
          const registrations: Array<string> = [];
          const server = NodeHttp.createServer((request, response) => {
            let body = "";
            request.on("data", (chunk) => (body += chunk));
            request.on("end", () => {
              const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
              const json = (status: number, value: unknown) => {
                response.writeHead(status, { "content-type": "application/json" });
                response.end(JSON.stringify(value));
              };
              const path = (request.url ?? "").split("?")[0] ?? "";
              const issuer =
                options.issuer ?? (discovery === "oidc-appended" ? `${base}/tenant` : base);
              const resourceDocument = {
                resource: `${base}/mcp`,
                authorization_servers: [options.authorizationServer ?? issuer],
              };
              if (path.startsWith("/.well-known/oauth-protected-resource")) {
                return discovery === "challenge" ? json(404, {}) : json(200, resourceDocument);
              }
              if (discovery === "challenge" && path === "/prm") return json(200, resourceDocument);
              if (discovery === "challenge" && path === "/mcp" && request.method === "GET") {
                response.writeHead(401, {
                  "www-authenticate": `Bearer resource_metadata="${base}/prm"`,
                });
                return response.end();
              }
              const metadataPath =
                discovery === "oidc-appended"
                  ? "/tenant/.well-known/openid-configuration"
                  : "/.well-known/oauth-authorization-server";
              if (path === metadataPath) {
                if (options.oversizedMetadata) {
                  response.writeHead(200, { "content-type": "application/json" });
                  return response.end(JSON.stringify({ issuer, padding: "x".repeat(1024 * 1024) }));
                }
                return json(200, {
                  issuer,
                  authorization_endpoint: `${base}/authorize`,
                  token_endpoint: `${options.tokenEndpointBase ?? base}/token`,
                  registration_endpoint: `${options.tokenEndpointBase ?? base}/register`,
                  ...(options.basicOnly
                    ? { token_endpoint_auth_methods_supported: ["client_secret_basic"] }
                    : {}),
                  ...(options.clientMetadata
                    ? { client_id_metadata_document_supported: true }
                    : {}),
                });
              }
              if (path === "/register") {
                registrations.push(body);
                return json(201, { client_id: "registered" });
              }
              if (path === "/token") {
                const form = new URLSearchParams(body);
                grants.push(form.get("grant_type") ?? "");
                tokenClientIds.push(form.get("client_id"));
                tokenRequests.push({
                  grant: form.get("grant_type") ?? "",
                  basic: (request.headers.authorization ?? "").startsWith("Basic "),
                  secretInBody: form.has("client_secret"),
                });
                if (options.tokenError !== undefined) {
                  return json(400, { error: options.tokenError });
                }
                const refresh = mock.refresh;
                if (form.get("grant_type") === "refresh_token" && refresh !== undefined) {
                  const answer = () => json(refresh.status, refresh.body);
                  if (mock.held === undefined) return answer();
                  mock.held.arrived();
                  return void mock.held.release.then(answer);
                }
                return form.get("grant_type") === "refresh_token"
                  ? json(200, { access_token: "second", expires_in: 3600 })
                  : json(200, { access_token: "first", expires_in: 60, refresh_token: "r" });
              }
              return json(404, {});
            });
          });
          const mock = {
            base: "",
            url: "",
            grants,
            tokenRequests,
            tokenClientIds,
            registrations,
            refresh: undefined as { readonly status: number; readonly body: unknown } | undefined,
            held: undefined as
              | { readonly arrived: () => void; readonly release: Promise<void> }
              | undefined,
            close: () => server.close(),
          };
          server.listen(0, "127.0.0.1", () => {
            mock.base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
            mock.url = `${mock.base}/mcp`;
            resolve(mock);
          });
        }),
    ),
    (server) => Effect.sync(server.close),
  );

/** Approves at the mock and returns the address the browser would land on. */
const approve = (authorizationUrl: string) => {
  const approved = new URL(authorizationUrl);
  const callback = new URL(approved.searchParams.get("redirect_uri")!);
  callback.searchParams.set("code", "c");
  callback.searchParams.set("state", approved.searchParams.get("state")!);
  return callback;
};

const layer = McpClientOAuth.layer.pipe(
  Layer.provideMerge(ServerSecretStore.layer),
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-mcp-oauth-test-" })),
  Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer, FetchHttpClient.layer)),
);

it.effect("signs a server in, hands sessions its token and refreshes it before it expires", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "logs",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    assert.strictEqual(yield* oauth.status(server), "signedOut");

    const { authorizationUrl } = yield* oauth.start(server);
    const approved = new URL(authorizationUrl);
    assert.strictEqual(approved.searchParams.get("client_id"), "registered");
    const callback = new URL(approved.searchParams.get("redirect_uri")!);
    callback.searchParams.set("code", "c");
    callback.searchParams.set("state", approved.searchParams.get("state")!);
    // A pasted address from another sign-in, or another page with this state, is refused.
    const stale = yield* Effect.flip(oauth.complete(server, `${callback.origin}/?code=c&state=x`));
    assert.include(stale.detail, "isn't from this sign-in");
    const elsewhere = new URL(callback);
    elsewhere.pathname = "/elsewhere";
    const misrouted = yield* Effect.flip(oauth.complete(server, elsewhere.toString()));
    assert.include(misrouted.detail, "isn't from this sign-in");
    yield* oauth.complete(server, callback.toString());
    assert.strictEqual(yield* oauth.status(server), "signedIn");

    // The first token is inside the refresh margin, so reading it refreshes it once.
    assert.strictEqual(yield* oauth.accessToken(server), "second");
    assert.strictEqual(yield* oauth.accessToken(server), "second");
    assert.deepStrictEqual(mock.grants, ["authorization_code", "refresh_token"]);
    // A moved server needs its own sign-in: the token is bound to the URL it was granted for.
    const moved: ResolvedMcpServer = {
      ...server,
      transport: { type: "http", url: `${mock.url}/elsewhere`, headers: [] },
    };
    assert.isUndefined(yield* oauth.accessToken(moved));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("refuses a sign-in whose token endpoint is plain HTTP off this machine", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ tokenEndpointBase: "http://attacker.example" });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "leaky",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const error = yield* Effect.flip(oauth.start(server));
    assert.include(error.detail, "doesn't offer an OAuth sign-in");
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("sends a configured client secret only to the sign-in server settings trust", () =>
  Effect.gen(function* () {
    const elsewhere = yield* oauthServer();
    const mock = yield* oauthServer({ authorizationServer: elsewhere.base });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const confidential = (issuer?: string): ResolvedMcpServer => ({
      name: "mail",
      transport: {
        type: "http",
        url: mock.url,
        headers: [],
        oauth: {
          clientId: "mine",
          clientSecret: { value: "client-secret", sensitive: true },
          ...(issuer === undefined ? {} : { issuer }),
        },
      },
    });
    // The resource names a sign-in server on another origin, which settings never pinned.
    const refused = yield* Effect.flip(oauth.start(confidential()));
    assert.include(refused.detail, "to a server it doesn't trust");
    assert.include(
      (yield* Effect.flip(oauth.start(confidential("https://accounts.example")))).detail,
      "to a server it doesn't trust",
    );

    // Pinned, it signs in there; repinning retires the grant before its secret goes anywhere.
    const pinned = confidential(elsewhere.base);
    yield* oauth.complete(
      pinned,
      approve((yield* oauth.start(pinned)).authorizationUrl).toString(),
    );
    assert.deepStrictEqual(elsewhere.grants, ["authorization_code"]);
    assert.isUndefined(yield* oauth.accessToken(confidential("https://accounts.example")));
    assert.isUndefined(yield* oauth.accessToken(confidential()));
    assert.deepStrictEqual(elsewhere.grants, ["authorization_code"]);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("signs a GitHub OAuth app in only where settings name GitHub's sign-in server", () =>
  Effect.gen(function* () {
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    // As GitHub publishes them: the server is on another origin than its sign-in.
    const issuer = "https://github.com/login/oauth";
    const documents = new Map<string, unknown>([
      [
        "https://api.githubcopilot.com/.well-known/oauth-protected-resource/mcp/",
        { resource: "https://api.githubcopilot.com/mcp/", authorization_servers: [issuer] },
      ],
      [
        "https://github.com/.well-known/oauth-authorization-server/login/oauth",
        {
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/access_token`,
        },
      ],
    ]);
    const start = (pins: { readonly issuer?: string; readonly tokenEndpoint?: string }) =>
      oauth
        .start({
          name: "github",
          transport: {
            type: "http",
            url: "https://api.githubcopilot.com/mcp/",
            headers: [],
            oauth: {
              clientId: "mine",
              clientSecret: { value: "client-secret", sensitive: true },
              ...pins,
            },
          },
        })
        .pipe(
          Effect.provideService(FetchHttpClient.Fetch, async (input) => {
            const document = documents.get(String(input));
            return document === undefined
              ? new Response(null, { status: 404 })
              : Response.json(document);
          }),
        );

    assert.isTrue((yield* Effect.flip(start({}))).untrusted);
    // The connector preset's values.
    const { authorizationUrl } = yield* start({
      issuer,
      tokenEndpoint: "https://github.com/login/oauth/access_token",
    });
    const page = new URL(authorizationUrl);
    assert.strictEqual(page.origin + page.pathname, `${issuer}/authorize`);
    assert.strictEqual(page.searchParams.get("client_id"), "mine");
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("ignores metadata that names another issuer", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ issuer: "https://issuer.example" });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "spoofed",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    assert.strictEqual(yield* oauth.status(server), "noSignIn");
    assert.deepStrictEqual(mock.grants, []);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("refreshes a Basic-only client with Basic, and a new client ID needs a new sign-in", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ basicOnly: true });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server = (clientId: string): ResolvedMcpServer => ({
      name: "basic",
      transport: {
        type: "http",
        url: mock.url,
        headers: [],
        oauth: { clientId, clientSecret: { value: "client-secret", sensitive: true } },
      },
    });
    const current = server("mine");
    yield* oauth.complete(
      current,
      approve((yield* oauth.start(current)).authorizationUrl).toString(),
    );
    assert.strictEqual(yield* oauth.accessToken(current), "second");
    assert.deepStrictEqual(mock.tokenRequests, [
      { grant: "authorization_code", basic: true, secretInBody: false },
      { grant: "refresh_token", basic: true, secretInBody: false },
    ]);
    assert.isUndefined(yield* oauth.accessToken(server("someone-else")));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("shows only standard OAuth error codes from a token endpoint", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ tokenError: "see https://upstream.example/?token=abc" });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "noisy",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const callback = approve((yield* oauth.start(server)).authorizationUrl);
    const error = yield* Effect.flip(oauth.complete(server, callback.toString()));
    assert.notInclude(error.detail, "upstream.example");
    assert.include(error.detail, "didn't accept the sign-in");
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("refuses a token endpoint off the trusted issuer's origin unless settings pin it", () =>
  Effect.gen(function* () {
    const elsewhere = yield* oauthServer();
    const mock = yield* oauthServer({ tokenEndpointBase: elsewhere.base });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server = (tokenEndpoint?: string): ResolvedMcpServer => ({
      name: "split",
      transport: {
        type: "http",
        url: mock.url,
        headers: [],
        oauth: {
          clientId: "mine",
          clientSecret: { value: "client-secret", sensitive: true },
          ...(tokenEndpoint === undefined ? {} : { tokenEndpoint }),
        },
      },
    });
    // The issuer is the server's own, but its metadata sends the token exchange elsewhere.
    const refused = yield* Effect.flip(oauth.start(server()));
    assert.isTrue(refused.untrusted);
    const pinned = server(`${elsewhere.base}/token`);
    yield* oauth.complete(
      pinned,
      approve((yield* oauth.start(pinned)).authorizationUrl).toString(),
    );
    assert.deepStrictEqual(elsewhere.grants, ["authorization_code"]);
    // A pin matches only that exact address.
    const slashed = server(`${elsewhere.base}/token/`);
    assert.isTrue((yield* Effect.flip(oauth.start(slashed))).untrusted);
    // Unpinned again, the grant is retired before a refresh could send the secret there.
    assert.isUndefined(yield* oauth.accessToken(server()));
    assert.deepStrictEqual(elsewhere.grants, ["authorization_code"]);
    assert.deepStrictEqual(mock.grants, []);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("signs a registered client in where the issuer's metadata puts its endpoints", () =>
  Effect.gen(function* () {
    // As PlanetScale does: registration and tokens on another host than the issuer.
    const elsewhere = yield* oauthServer();
    const mock = yield* oauthServer({ tokenEndpointBase: elsewhere.base });
    const server: ResolvedMcpServer = {
      name: "split",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const oauth = yield* signedIn(server);
    // The first token is near expiry, so it's refreshed, also at the issuer's token endpoint.
    assert.strictEqual(yield* oauth.accessToken(server), "second");
    assert.deepStrictEqual(elsewhere.grants, ["authorization_code", "refresh_token"]);
    assert.deepStrictEqual(mock.grants, []);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

const signedIn = Effect.fn("signedIn")(function* (server: ResolvedMcpServer) {
  const oauth = yield* McpClientOAuth.McpClientOAuth;
  yield* oauth.complete(server, approve((yield* oauth.start(server)).authorizationUrl).toString());
  return oauth;
});

it.effect("keeps a grant through a token-endpoint outage, and forgets one the issuer refuses", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const server: ResolvedMcpServer = {
      name: "flaky",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const oauth = yield* signedIn(server);

    // The upstream refused "first" and the token endpoint is down: no token now, grant kept.
    mock.refresh = { status: 503, body: {} };
    assert.isUndefined(yield* oauth.accessToken(server, "first"));
    assert.isTrue(yield* oauth.holdsToken(server));

    // Back up, and answering without `expires_in`: the new token carries no old expiry.
    mock.refresh = { status: 200, body: { access_token: "third" } };
    assert.strictEqual(yield* oauth.accessToken(server, "first"), "third");
    assert.strictEqual(yield* oauth.accessToken(server), "third");

    // A refused client is a settings problem: the grant stays for when it's fixed.
    mock.refresh = { status: 401, body: { error: "invalid_client" } };
    assert.isUndefined(yield* oauth.accessToken(server, "third"));
    assert.isTrue(yield* oauth.holdsToken(server));

    // The issuer says the grant is gone for good: it is forgotten.
    mock.refresh = { status: 400, body: { error: "invalid_grant" } };
    assert.isUndefined(yield* oauth.accessToken(server, "third"));
    assert.isFalse(yield* oauth.holdsToken(server));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("keeps a rotated grant when the request that started its refresh is cancelled", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const server: ResolvedMcpServer = {
      name: "rotating",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const oauth = yield* signedIn(server);

    // The issuer retires "r" as it answers, and the caller stops before that answer lands.
    const arrived = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    mock.refresh = {
      status: 200,
      body: { access_token: "second", refresh_token: "r2", expires_in: 3600 },
    };
    mock.held = { arrived: arrived.resolve, release: release.promise };
    const request = yield* oauth.accessToken(server).pipe(Effect.forkChild);
    yield* Effect.promise(() => arrived.promise);
    const waiting = yield* oauth.accessToken(server).pipe(Effect.forkChild);
    const cancelling = yield* Fiber.interrupt(request).pipe(
      Effect.forkChild({ startImmediately: true }),
    );
    mock.held = undefined;
    mock.refresh = { status: 400, body: { error: "invalid_grant" } };
    release.resolve();
    yield* Fiber.join(cancelling);

    // The refresh finished and saved: a caller waiting behind it never presents "r" again.
    assert.strictEqual(yield* Fiber.join(waiting), "second");
    assert.strictEqual(yield* oauth.accessToken(server), "second");
    assert.deepStrictEqual(mock.grants, ["authorization_code", "refresh_token"]);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("refreshes an idle sign-in ahead of its expiry", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const server: ResolvedMcpServer = {
      name: "idle",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    /** Resolves once the next refresh reaches the token endpoint, with no caller asking. */
    const nextRefresh = (accessToken: string) => {
      const arrived = Promise.withResolvers<void>();
      mock.refresh = { status: 200, body: { access_token: accessToken, expires_in: 3600 } };
      mock.held = { arrived: arrived.resolve, release: Promise.resolve() };
      return Effect.promise(() => arrived.promise);
    };
    const oauth = yield* signedIn(server);

    // The first token is already inside the margin: refreshed after the minimum wait.
    const second = nextRefresh("second");
    yield* TestClock.adjust("1 minute");
    yield* second;
    assert.strictEqual(yield* oauth.accessToken(server), "second");

    // Its replacement lasts an hour, so the next refresh comes five minutes before it ends.
    const third = nextRefresh("third");
    yield* TestClock.adjust("55 minutes");
    yield* third;
    assert.strictEqual(yield* oauth.accessToken(server), "third");
    assert.deepStrictEqual(mock.grants, ["authorization_code", "refresh_token", "refresh_token"]);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("keeps one grant per server address, even when two share a name", () =>
  Effect.gen(function* () {
    const first = yield* oauthServer();
    const second = yield* oauthServer();
    const named = (url: string): ResolvedMcpServer => ({
      name: "notes",
      transport: { type: "http", url, headers: [] },
    });
    const oauth = yield* signedIn(named(first.url));
    yield* signedIn(named(second.url));
    assert.isTrue(yield* oauth.holdsToken(named(first.url)));
    assert.isTrue(yield* oauth.holdsToken(named(second.url)));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("finds metadata under an issuer's path and in a sign-in challenge", () =>
  Effect.gen(function* () {
    for (const discovery of ["oidc-appended", "challenge"] as const) {
      const mock = yield* oauthServer({ discovery });
      const oauth = yield* McpClientOAuth.McpClientOAuth;
      const server: ResolvedMcpServer = {
        name: `found-${discovery}`,
        transport: { type: "http", url: mock.url, headers: [] },
      };
      assert.strictEqual(yield* oauth.status(server), "signedOut", discovery);
    }
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect(
  "distinguishes an untrusted MCP certificate from a failed connection and an HTTP 405",
  () =>
    Effect.gen(function* () {
      const oauth = yield* McpClientOAuth.McpClientOAuth;
      const server: ResolvedMcpServer = {
        name: "private",
        transport: {
          type: "http",
          url: "https://private.example/mcp",
          headers: [{ name: "Authorization", value: "secret", sensitive: true }],
        },
      };
      const check = (code?: string) =>
        oauth.status(server).pipe(
          Effect.provideService(FetchHttpClient.Fetch, async (_, init) => {
            if (init?.method === "HEAD" && code !== undefined) {
              throw new TypeError("fetch failed", {
                cause: Object.assign(new Error("private details"), { code }),
              });
            }
            return new Response(null, { status: 405 });
          }),
        );
      assert.strictEqual(yield* check("UNABLE_TO_GET_ISSUER_CERT_LOCALLY"), "untrustedCertificate");
      assert.strictEqual(yield* check("ECONNREFUSED"), "unreachable");
      assert.strictEqual(yield* check(), "noSignIn");
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("completes sign-in automatically when the browser visits the loopback callback", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "notion",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    let completed = false;
    const { authorizationUrl } = yield* oauth.start(server, {
      onCompleted: () =>
        Effect.sync(() => {
          completed = true;
        }),
    });
    const callback = new URL(approve(authorizationUrl));
    // A page that rebinds its own name to loopback still sends that name as the host.
    const rebound = yield* Effect.promise(
      () =>
        new Promise<number | undefined>((resolve, reject) => {
          NodeHttp.get(
            callback,
            { headers: { host: `attacker.example:${callback.port}` } },
            (reply) => {
              reply.resume();
              resolve(reply.statusCode);
            },
          ).on("error", reject);
        }),
    );
    assert.strictEqual(rebound, 400);
    assert.isFalse(completed);
    assert.deepStrictEqual(mock.grants, []);
    const http = yield* HttpClient.HttpClient;
    const response = yield* http.get(callback.toString());
    assert.strictEqual(response.status, 200);
    assert.include(yield* response.text, "Authorization complete");
    assert.isTrue(completed);
    assert.strictEqual(yield* oauth.status(server), "signedIn");
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("only the current attempt can cancel or decline a loopback sign-in", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "notion",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const first = yield* oauth.start(server);
    assert.isDefined(first.loopbackId);
    yield* oauth.cancel(first.loopbackId!);
    const http = yield* HttpClient.HttpClient;
    assert.isTrue(yield* Effect.isFailure(http.get(approve(first.authorizationUrl).toString())));
    const failures: Array<string> = [];
    const second = yield* oauth.start(server, {
      onFailed: (id, detail) =>
        Effect.sync(() => {
          failures.push(id, detail);
        }),
    });
    yield* oauth.cancel(first.loopbackId!);
    const denied = approve(second.authorizationUrl);
    denied.searchParams.delete("code");
    denied.searchParams.set("error", "access_denied");
    const stray = new URL(denied);
    stray.searchParams.set("state", "unrelated");
    assert.strictEqual((yield* http.get(stray.toString())).status, 400);
    assert.deepStrictEqual(failures, []);
    assert.strictEqual((yield* http.get(denied.toString())).status, 400);
    assert.deepStrictEqual(failures, [second.loopbackId, "The sign-in to notion was declined."]);
    assert.isTrue(yield* Effect.isFailure(http.get(denied.toString())));
    assert.strictEqual(yield* oauth.status(server), "signedOut");
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("a cancel or a newer sign-in during the save never contradicts its success", () => {
  const saving = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const layerSlowStore = Layer.effect(
    ServerSecretStore.ServerSecretStore,
    Effect.map(ServerSecretStore.ServerSecretStore, (real) =>
      ServerSecretStore.ServerSecretStore.of({
        ...real,
        set: (name, value) =>
          Effect.sync(saving.resolve).pipe(
            Effect.andThen(Effect.promise(() => release.promise)),
            Effect.andThen(real.set(name, value)),
          ),
      }),
    ),
  ).pipe(Layer.provide(ServerSecretStore.layer));
  return Effect.gen(function* () {
    const mock = yield* oauthServer();
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "notion",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const events: Array<string> = [];
    const first = yield* oauth.start(server, {
      onCompleted: () => Effect.sync(() => void events.push("completed")),
      onFailed: (_id, detail) => Effect.sync(() => void events.push(detail)),
    });
    const http = yield* HttpClient.HttpClient;
    const visit = yield* http
      .get(approve(first.authorizationUrl).toString())
      .pipe(Effect.forkChild({ startImmediately: true }));
    yield* Effect.promise(() => saving.promise);
    const cancelling = yield* oauth
      .cancel(first.loopbackId!)
      .pipe(Effect.forkChild({ startImmediately: true }));
    const second = yield* oauth.start(server);
    release.resolve();
    yield* Fiber.join(cancelling);
    assert.strictEqual((yield* Fiber.join(visit)).status, 200);
    assert.deepStrictEqual(events, ["completed"]);
    assert.isTrue(yield* oauth.holdsToken(server));
    // The newer sign-in is still waiting for its own approval.
    yield* oauth.complete(server, approve(second.authorizationUrl).toString());
  }).pipe(
    Effect.scoped,
    Effect.provide(
      McpClientOAuth.layer.pipe(
        Layer.provideMerge(layerSlowStore),
        Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-mcp-oauth-test-" })),
        Layer.provideMerge(
          Layer.mergeAll(NodeServices.layer, NodeCrypto.layer, FetchHttpClient.layer),
        ),
      ),
    ),
  );
});

it.effect("a loopback sign-in finishes only for the server as it is configured by then", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const http = yield* HttpClient.HttpClient;
    const server: ResolvedMcpServer = {
      name: "notion",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const reconfigured: ResolvedMcpServer = {
      name: "notion",
      transport: { type: "http", url: mock.url, headers: [], oauth: { clientId: "mine" } },
    };
    const moved: ResolvedMcpServer = {
      name: "notion",
      transport: { type: "http", url: `${mock.url}/moved`, headers: [] },
    };
    const turnedOff = new McpClientOAuth.McpClientOAuthError({
      server: "notion",
      detail: "notion is turned off.",
    });
    for (const [resolveServer, expected] of [
      [Effect.fail(turnedOff), "notion is turned off."],
      [Effect.succeed(reconfigured), "Start the sign-in to notion again."],
      [Effect.succeed(moved), "Start the sign-in to notion again."],
    ] as const) {
      const events: Array<string> = [];
      const { authorizationUrl } = yield* oauth.start(server, {
        resolveServer,
        onCompleted: () => Effect.sync(() => void events.push("completed")),
        onFailed: (_id, detail) => Effect.sync(() => void events.push(detail)),
      });
      const response = yield* http.get(approve(authorizationUrl).toString());
      assert.strictEqual(response.status, 400);
      assert.deepStrictEqual(events, [expected]);
    }
    // The code never left for the token endpoint.
    assert.deepStrictEqual(mock.grants, []);
    assert.isFalse(yield* oauth.holdsToken(server));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("reads no metadata past its size limit", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ oversizedMetadata: true });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "huge",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    assert.strictEqual(yield* oauth.status(server), "noSignIn");
    // Nothing listening is told apart from a server without a sign-in.
    mock.close();
    assert.strictEqual(yield* oauth.status(server), "unreachable");
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect(
  "reports noSignIn instead of signedOut when an HTTP server carries an Authorization header",
  () =>
    Effect.gen(function* () {
      const mock = yield* oauthServer();
      const oauth = yield* McpClientOAuth.McpClientOAuth;
      const server: ResolvedMcpServer = {
        name: "github",
        transport: {
          type: "http",
          url: mock.url,
          headers: [{ name: "Authorization", value: "Bearer ghp_token", sensitive: true }],
        },
      };
      assert.strictEqual(yield* oauth.status(server), "noSignIn");
      mock.close();
      assert.strictEqual(yield* oauth.status(server), "unreachable");
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("authenticates a confidential client with Basic when the server lists no method", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer();
    const server: ResolvedMcpServer = {
      name: "default-basic",
      transport: {
        type: "http",
        url: mock.url,
        headers: [],
        oauth: { clientId: "mine", clientSecret: { value: "client-secret", sensitive: true } },
      },
    };
    yield* signedIn(server);
    assert.deepStrictEqual(mock.tokenRequests, [
      { grant: "authorization_code", basic: true, secretInBody: false },
    ]);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

const METADATA_URL = "https://chapter.example/oauth/client.json";

it.effect("signs in as its metadata document where the server takes one, without registering", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ clientMetadata: true });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const server: ResolvedMcpServer = {
      name: "documented",
      transport: { type: "http", url: mock.url, headers: [] },
    };
    const { authorizationUrl } = yield* oauth.start(server).pipe(
      Effect.provideService(HostProcess.Environment, {
        CHAPTER_MCP_OAUTH_CLIENT_METADATA_URL: METADATA_URL,
        T3CODE_MCP_OAUTH_CLIENT_METADATA_URL: "https://other.example/client.json",
      }),
    );
    assert.strictEqual(new URL(authorizationUrl).searchParams.get("client_id"), METADATA_URL);
    yield* oauth.complete(server, approve(authorizationUrl).toString());
    assert.isTrue(yield* oauth.holdsToken(server));

    // The first token is near expiry: the refresh names the same client, even with the setting gone.
    assert.strictEqual(yield* oauth.accessToken(server), "second");
    assert.deepStrictEqual(mock.tokenClientIds, [METADATA_URL, METADATA_URL]);
    assert.deepStrictEqual(mock.registrations, []);

    // A client set up in settings since retires the grant, as it does a registered one.
    const configured: ResolvedMcpServer = {
      ...server,
      transport: { type: "http", url: mock.url, headers: [], oauth: { clientId: "mine" } },
    };
    assert.isFalse(yield* oauth.holdsToken(configured));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("registers itself when its metadata document can't be used", () =>
  Effect.gen(function* () {
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const clientIdFor = Effect.fnUntraced(function* (metadataUrl: string, supported: boolean) {
      const mock = yield* oauthServer({ clientMetadata: supported });
      const { authorizationUrl } = yield* oauth
        .start({ name: "fallback", transport: { type: "http", url: mock.url, headers: [] } })
        .pipe(
          Effect.provideService(HostProcess.Environment, {
            T3CODE_MCP_OAUTH_CLIENT_METADATA_URL: metadataUrl,
          }),
        );
      assert.lengthOf(mock.registrations, metadataUrl === METADATA_URL && supported ? 0 : 1);
      return new URL(authorizationUrl).searchParams.get("client_id");
    });
    // The upstream name works too, so each refusal below is about the address itself.
    assert.strictEqual(yield* clientIdFor(METADATA_URL, true), METADATA_URL);
    assert.strictEqual(yield* clientIdFor(METADATA_URL, false), "registered");
    for (const unusable of [
      "not a url",
      "http://127.0.0.1/client.json",
      "https://chapter.example",
      "https://chapter.example/",
      "https://user:secret@chapter.example/client.json",
      "https://chapter.example/client.json#",
      "https://chapter.example/oauth/../client.json",
    ]) {
      assert.strictEqual(yield* clientIdFor(unusable, true), "registered", unusable);
    }
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("prefers the client set up in settings to its metadata document", () =>
  Effect.gen(function* () {
    const mock = yield* oauthServer({ clientMetadata: true });
    const oauth = yield* McpClientOAuth.McpClientOAuth;
    const { authorizationUrl } = yield* oauth
      .start({
        name: "configured",
        transport: { type: "http", url: mock.url, headers: [], oauth: { clientId: "mine" } },
      })
      .pipe(
        Effect.provideService(HostProcess.Environment, {
          CHAPTER_MCP_OAUTH_CLIENT_METADATA_URL: METADATA_URL,
        }),
      );
    assert.strictEqual(new URL(authorizationUrl).searchParams.get("client_id"), "mine");
    assert.deepStrictEqual(mock.registrations, []);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);
