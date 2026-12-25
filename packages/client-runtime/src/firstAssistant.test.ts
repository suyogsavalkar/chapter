import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerConfig, ServerProvider } from "@t3tools/contracts/server";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import * as Cause from "effect/Cause";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { describe, expect, it, vi } from "vite-plus/test";

import { createFirstAssistant, type FirstAssistantPlatform } from "./firstAssistant.ts";
import { firstAssistantOffer } from "./firstRunSteps.ts";

const provider = (id: string, overrides: Partial<ServerProvider> = {}): ServerProvider => ({
  instanceId: ProviderInstanceId.make(id),
  driver: ProviderDriverKind.make(id),
  enabled: true,
  installed: true,
  version: "1.0.0",
  status: "ready",
  auth: { status: "authenticated" },
  checkedAt: "2026-08-23T00:00:00.000Z",
  models: [{ slug: `${id}-model`, name: id, isCustom: false, capabilities: null }],
  slashCommands: [],
  skills: [],
  ...overrides,
});

const config = (overrides: Partial<ServerConfig>) =>
  ({
    environment: { capabilities: { assistantWorkspaces: true } },
    providers: [provider("codex")],
    settings: DEFAULT_SERVER_SETTINGS,
    ...overrides,
  }) as ServerConfig;

const input = {
  environmentId: EnvironmentId.make("computer"),
  threadId: ThreadId.make("first-assistant"),
  name: " Maya ",
};
const created = {
  kind: "created",
  threadRef: { environmentId: input.environmentId, threadId: input.threadId },
};

function platform(overrides: Partial<FirstAssistantPlatform> = {}): FirstAssistantPlatform {
  return {
    creationSource: "web",
    now: () => 0,
    threadExists: () => false,
    isConnected: () => true,
    canOperate: () => true,
    readConfig: () => config({}),
    submit: vi.fn<FirstAssistantPlatform["submit"]>(async () => AsyncResult.success(undefined)),
    errorText: (error) => (error instanceof Error ? error.message : null),
    ...overrides,
  };
}

describe("createFirstAssistant", () => {
  it("opens the assistant an earlier attempt made instead of sending it again", async () => {
    const existing = platform({ threadExists: () => true });
    expect(await createFirstAssistant(input, existing)).toEqual(created);
    expect(existing.submit).not.toHaveBeenCalled();
  });

  it("counts a failed reply as created only once the thread is listed", async () => {
    const lost = async () => AsyncResult.failure(Cause.fail(new Error("Connection closed")));
    let listed = false;
    expect(
      await createFirstAssistant(
        input,
        platform({
          threadExists: () => listed,
          submit: () => {
            listed = true;
            return lost();
          },
        }),
      ),
    ).toEqual(created);
    expect(await createFirstAssistant(input, platform({ submit: lost }))).toEqual({
      kind: "failed",
      reason: "failed",
      detail: "Connection closed",
    });
  });

  it("runs only on a ready, allowed provider, whatever the saved default says", async () => {
    const claude = provider("claudeAgent");
    const codex = provider("codex");
    const signedOut = provider("codex", { auth: { status: "unauthenticated" } });
    const saved = (id: string) => ({
      ...DEFAULT_SERVER_SETTINGS,
      defaultModelSelection: { instanceId: ProviderInstanceId.make(id), model: "saved-model" },
    });
    const chosen = async (overrides: Partial<ServerConfig>) => {
      let selection: unknown;
      const result = await createFirstAssistant(
        input,
        platform({
          readConfig: () => config(overrides),
          submit: async (request) => {
            selection = request.input.modelSelection;
            return AsyncResult.success(undefined);
          },
        }),
      );
      return result.kind === "failed" ? result.reason : selection;
    };
    expect(await chosen({ providers: [claude, codex], settings: saved("codex") })).toEqual({
      instanceId: "codex",
      model: "saved-model",
    });
    expect(await chosen({ providers: [signedOut, claude], settings: saved("codex") })).toEqual({
      instanceId: "claudeAgent",
      model: "claudeAgent-model",
    });
    const managedPolicy = {
      limits: { providers: { allowedDrivers: [ProviderDriverKind.make("codex")] } },
    } as unknown as NonNullable<ServerConfig["managedPolicy"]>;
    expect(
      await chosen({ providers: [claude, codex], settings: saved("claudeAgent"), managedPolicy }),
    ).toEqual({ instanceId: "codex", model: "codex-model" });
    expect(await chosen({ providers: [signedOut] })).toBe("noSubscription");
  });
});

describe("firstAssistantOffer", () => {
  const connected = {
    workspace: {
      isLoadingConnections: false,
      hasReadyEnvironment: true,
      hasSyncingConnectedEnvironment: false,
    },
    allListed: true,
    threadCount: 0,
    projectCount: 1,
  };

  it.each([
    ["offers next to the server's own project", {}, "offer"],
    ["waits for a computer that has not listed its threads", { allListed: false }, "wait"],
    ["drops for a second project", { projectCount: 2, allListed: false }, "drop"],
    ["drops for any thread", { threadCount: 1, allListed: false }, "drop"],
  ] as const)("%s", (_name, facts, expected) => {
    expect(firstAssistantOffer({ ...connected, ...facts })).toBe(expected);
  });
});
