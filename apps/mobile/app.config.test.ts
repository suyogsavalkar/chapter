import type { ExpoConfig } from "expo/config";
import { afterEach, expect, it, vi } from "vite-plus/test";

let repoEnv: Record<string, string> = {};

// Keep config parsing independent of local env files and build credentials.
vi.mock("../../scripts/lib/public-config.ts", () => ({
  loadRepoEnv: () => ({ APP_VARIANT: process.env.APP_VARIANT, ...repoEnv }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  repoEnv = {};
});

async function loadConfig(
  variant: string | undefined,
  env: Record<string, string> = {},
): Promise<ExpoConfig> {
  vi.resetModules();
  vi.stubEnv("APP_VARIANT", variant);
  repoEnv = env;
  return (await import("./app.config.ts")).default;
}

function pluginOptions(config: ExpoConfig, name: string) {
  return config.plugins?.find((plugin) => Array.isArray(plugin) && plugin[0] === name)?.[1];
}

it.each(["prod"])("rejects APP_VARIANT=%j before selecting production IDs", async (value) => {
  await expect(loadConfig(value)).rejects.toThrow(
    "APP_VARIANT must be development, preview, or production.",
  );
});

it.each([
  [undefined, "Chapter", "chapter", "com.suyogsavalkar.chapter"],
  ["production", "Chapter", "chapter", "com.suyogsavalkar.chapter"],
  ["preview", "Chapter Preview", "chapter-preview", "com.suyogsavalkar.chapter.preview"],
  ["development", "Chapter Dev", "chapter-dev", "com.suyogsavalkar.chapter.dev"],
])("isolates APP_VARIANT=%j from Chapter", async (value, name, scheme, identifier) => {
  const config = await loadConfig(value);
  expect(config).toMatchObject({
    name,
    scheme,
    ios: {
      bundleIdentifier: identifier,
      entitlements: { "keychain-access-groups": [`$(AppIdentifierPrefix)${identifier}`] },
    },
    android: { package: identifier },
  });
  expect(pluginOptions(config, "expo-widgets")).toMatchObject({
    bundleIdentifier: `${identifier}.widgets`,
    groupIdentifier: `group.${identifier}`,
  });
  expect(pluginOptions(config, "expo-sharing")).toMatchObject({
    ios: {
      extensionBundleIdentifier: `${identifier}.sharing`,
      appGroupId: `group.${identifier}`,
    },
  });
  // No Chapter install ID, team, EAS project, scheme, domain or name may reach a build.
  expect(JSON.stringify(config)).not.toMatch(
    /t3tools|t3code|t3-code|t3 code|t3\.codes|pingdotgg|ARK85ZXQ4Z|d763fcb8/i,
  );
});

it("sends diagnostics only to endpoints named for Chapter", async () => {
  const copied = await loadConfig("production", { T3CODE_RELAY_URL: "https://relay.t3.codes" });
  expect(copied.extra).toMatchObject({
    observability: {
      crashReportsUrl: null,
      clientAnalytics: false,
      tracesUrl: null,
      tracesDataset: null,
      tracesToken: null,
    },
    eas: { observe: { endpointUrl: "https://observe.invalid" } },
  });

  const endpoint = "https://crash.chapter.test/v1/mobile/observe";
  const configured = await loadConfig("production", { CHAPTER_MOBILE_CRASH_REPORTS_URL: endpoint });
  expect(configured.extra).toMatchObject({
    observability: { crashReportsUrl: endpoint },
    eas: { observe: { endpointUrl: endpoint } },
  });
});

it("checks for updates only in its own EAS project", async () => {
  const unconfigured = await loadConfig("production");
  expect(unconfigured.updates?.enabled).toBe(false);
  expect(unconfigured.updates).not.toHaveProperty("url");
  expect(unconfigured.ios).not.toHaveProperty("appleTeamId");

  const configured = await loadConfig("production", {
    CHAPTER_APPLE_TEAM_ID: "TEAM000000",
    CHAPTER_EAS_OWNER: "chapter-owner",
    CHAPTER_EAS_PROJECT_ID: "chapter-project",
  });
  expect(configured).toMatchObject({
    owner: "chapter-owner",
    ios: { appleTeamId: "TEAM000000" },
    updates: { enabled: true, url: "https://u.expo.dev/chapter-project" },
    extra: { eas: { projectId: "chapter-project" } },
  });
});
