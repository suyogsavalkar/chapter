// Claude for scenarios that need it ready: a fake CLI, so no run depends on the host's sign-in.
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { writeFakeCli } from "@t3tools/provider-testing/fakeCli";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Schedule from "effect/Schedule";

import { ScenarioError } from "./shell.ts";
import type { rpcClient } from "./t3.ts";

type Client = Effect.Success<ReturnType<typeof rpcClient>>;

export const claude = ProviderInstanceId.make("claudeAgent");

/** Answers Claude's status check as a signed-in CLI, so no run needs an account. It runs no model. */
const signedInClaude = `
import { createInterface } from "node:readline";

if (process.argv.includes("--version")) {
  console.log("2.1.358 (Claude Code)");
  process.exit(0);
}
for await (const line of createInterface({ input: process.stdin })) {
  const { type, request_id, request } = JSON.parse(line);
  if (type !== "control_request") continue;
  const response = request.subtype === "initialize" ? {
    commands: [], agents: [], models: [], output_style: "default",
    available_output_styles: ["default"], account: { tokenSource: "scenario" },
  } : request.subtype === "get_settings" ? { effective: {}, sources: [] } : undefined;
  console.log(JSON.stringify({ type: "control_response", response: response === undefined
    ? { subtype: "error", request_id, error: "Not supported by this scenario" }
    : { subtype: "success", request_id, response } }));
}
`;

export const saveSignedInClaude = Effect.fn("scenario.saveSignedInClaude")(function* (
  client: Client,
  home: string,
) {
  const path = yield* Path.Path;
  const binaryPath = writeFakeCli({
    directory: path.join(home, "bin"),
    name: "claude-signed-in",
    source: signedInClaude,
  });
  yield* client["server.updateSettings"]({
    patch: {},
    providerInstanceMutation: {
      operation: "upsert",
      instanceId: claude,
      instance: {
        driver: ProviderDriverKind.make("claudeAgent"),
        enabled: true,
        config: { binaryPath, homePath: path.join(home, "claude-config") },
      },
    },
  });
});

/** The saved instance starts and checks its CLI in the background. */
export const waitForClaude = (client: Client) =>
  client["server.refreshProviders"]({ instanceId: claude }).pipe(
    Effect.filterOrFail(
      ({ providers }) =>
        providers.some(({ instanceId, status }) => instanceId === claude && status === "ready"),
      () => new ScenarioError({ message: "Claude is not ready yet." }),
    ),
    Effect.retry({
      schedule: Schedule.spaced("250 millis"),
      times: 40,
      while: (error) => error._tag === "ScenarioError",
    }),
  );
