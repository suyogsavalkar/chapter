import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { expect } from "e2e";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { SECOND_HOME, startSecondServer } from "./second-server.ts";
import { claude, saveSignedInClaude, waitForClaude } from "./signed-in-claude.ts";
import { rpcClient, runPromise, test, WEB } from "./t3.ts";

const codex = ProviderInstanceId.make("codex");

const setUpHost = (
  home: string,
  origin: string,
  { codexEnabled, reviewGuides }: { codexEnabled: boolean; reviewGuides: boolean },
) =>
  runPromise(
    Effect.gen(function* () {
      const client = yield* rpcClient(home, origin);
      yield* saveSignedInClaude(client, home);
      yield* client["server.updateSettings"]({
        patch: { reviewGuidesEnabled: reviewGuides },
        providerInstanceMutation: {
          operation: "upsert",
          instanceId: codex,
          instance: { driver: ProviderDriverKind.make("codex"), enabled: codexEnabled },
        },
      });
      yield* waitForClaude(client);
    }).pipe(Effect.scoped),
  );

/** Enabled providers that list models. */
const usableProviders = (home: string, origin: string) =>
  runPromise(
    Effect.gen(function* () {
      const client = yield* rpcClient(home, origin);
      const { providers } = yield* client["server.getConfig"]({});
      return providers
        .filter(({ instanceId }) => instanceId === claude || instanceId === codex)
        .filter((provider) => provider.enabled && provider.models.length > 0)
        .map((provider) => provider.instanceId)
        .toSorted();
    }).pipe(Effect.scoped),
  );

const reviewGuideSettings = (home: string, origin: string) =>
  runPromise(
    Effect.gen(function* () {
      const client = yield* rpcClient(home, origin);
      const settings = yield* client["server.getSettings"]({});
      return {
        enabled: settings.reviewGuidesEnabled,
        provider: settings.reviewGuideModelSelection?.instanceId ?? null,
      };
    }).pipe(Effect.scoped),
  );

// Needs the real `codex` CLI installed.
test(
  "The review guide model switch saves a model every selected environment has",
  WEB,
  async ({ t3, app, screen }) => {
    await t3.project("demo");
    const origin = app.baseUrl ?? "";
    const server = startSecondServer(origin);
    try {
      const { host, token } = await server.ready;
      await setUpHost(T3_HOME, origin, { codexEnabled: true, reviewGuides: true });
      await setUpHost(SECOND_HOME, host, { codexEnabled: false, reviewGuides: false });
      const savedOnBoth = () =>
        Promise.all([reviewGuideSettings(T3_HOME, origin), reviewGuideSettings(SECOND_HOME, host)]);
      await expect
        .poll(() => usableProviders(T3_HOME, origin), { timeout: 60_000 })
        .toEqual([claude, codex]);
      await expect
        .poll(() => usableProviders(SECOND_HOME, host), { timeout: 60_000 })
        .toEqual([claude]);

      await t3.open("/settings/connections");
      await screen.getByRole("button", "Add environment").tap();
      const dialog = screen.getByRole("dialog", "Add Environment", { exact: true });
      await dialog.getByPlaceholder("backend.example.com").fill(host);
      await dialog.getByPlaceholder("PAIRCODE").fill(token);
      await dialog.getByRole("button", "Add environment", { exact: true }).tap();
      await dialog.waitFor({ state: "hidden" });

      await t3.open("/settings/source-control");
      const guides = screen.getByRole("switch", "Review guides", { exact: true });
      // Mixed only while both hosts are connected, since each saved a different value.
      await expect(guides).toHaveAttribute("aria-checked", "mixed", { timeout: 60_000 });
      await guides.tap();
      await expect(guides).toBeChecked();
      await expect.poll(savedOnBoth, { timeout: 15_000 }).toEqual([
        { enabled: true, provider: null },
        { enabled: true, provider: null },
      ]);
      const modelSwitch = screen.getByRole("switch", "Use a separate review guide model");
      await expect(modelSwitch).toBeEnabled();
      await app.screenshot("before-switch");
      await modelSwitch.tap();
      await expect
        .poll(async () => (await reviewGuideSettings(T3_HOME, origin)).provider, {
          timeout: 15_000,
        })
        .not.toBe(null);
      await app.screenshot("after-switch");
      await expect.poll(savedOnBoth, { timeout: 15_000 }).toEqual([
        { enabled: true, provider: claude },
        { enabled: true, provider: claude },
      ]);
      await expect(modelSwitch).toBeChecked();
    } finally {
      await server.stop();
    }
  },
);
