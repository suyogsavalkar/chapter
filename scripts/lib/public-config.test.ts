// oxlint-disable effecttsgo/node-builtin-import -- Tests exercise root env file precedence directly.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { loadRepoEnv } from "./public-config.ts";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    NodeFS.rmSync(directory, { recursive: true, force: true });
  }
});

describe("loadRepoEnv", () => {
  it("applies process, root local, and root precedence in that order", () => {
    const repoRoot = makeTemporaryDirectory();
    NodeFS.writeFileSync(
      NodePath.join(repoRoot, ".env"),
      "T3CODE_CLERK_PUBLISHABLE_KEY=pk_root\nT3CODE_CLERK_JWT_TEMPLATE=template_root\nT3CODE_CLERK_CLI_OAUTH_CLIENT_ID=oauth_root\nT3CODE_RELAY_URL=https://root.example.test\n",
    );
    NodeFS.writeFileSync(
      NodePath.join(repoRoot, ".env.local"),
      "T3CODE_CLERK_PUBLISHABLE_KEY=pk_local\nT3CODE_CLERK_JWT_TEMPLATE=template_local\nT3CODE_CLERK_CLI_OAUTH_CLIENT_ID=oauth_local\nT3CODE_RELAY_URL=https://local.example.test\n",
    );

    expect(loadRepoEnv({ baseEnv: {}, repoRoot }).T3CODE_RELAY_URL).toBe(
      "https://local.example.test",
    );
    expect(
      loadRepoEnv({
        baseEnv: {
          T3CODE_CLERK_PUBLISHABLE_KEY: "pk_ci",
          T3CODE_CLERK_JWT_TEMPLATE: "template_ci",
          T3CODE_CLERK_CLI_OAUTH_CLIENT_ID: "oauth_ci",
          T3CODE_RELAY_URL: "https://ci.example.test",
        },
        repoRoot,
      }),
    ).toMatchObject({
      T3CODE_CLERK_PUBLISHABLE_KEY: "pk_ci",
      T3CODE_CLERK_CLI_OAUTH_CLIENT_ID: "oauth_ci",
      VITE_CLERK_PUBLISHABLE_KEY: "pk_ci",
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_ci",
      T3CODE_CLERK_JWT_TEMPLATE: "template_ci",
      VITE_CLERK_JWT_TEMPLATE: "template_ci",
      EXPO_PUBLIC_CLERK_JWT_TEMPLATE: "template_ci",
      T3CODE_RELAY_URL: "https://ci.example.test",
      VITE_T3CODE_RELAY_URL: "https://ci.example.test",
    });
  });

  it("drops trace settings copied from the upstream app and takes only Chapter's", () => {
    const repoRoot = makeTemporaryDirectory();
    const copied = Object.fromEntries(
      [
        "T3CODE_MOBILE_OTLP_TRACES",
        "EXPO_PUBLIC_OTLP_TRACES",
        "T3CODE_RELAY_CLIENT_OTLP_TRACES",
        "VITE_RELAY_OTLP_TRACES",
      ].flatMap((prefix) =>
        ["URL", "DATASET", "TOKEN"].map((field) => [`${prefix}_${field}`, "copied"]),
      ),
    );
    NodeFS.writeFileSync(
      NodePath.join(repoRoot, ".env"),
      Object.entries(copied)
        .map(([name, value]) => `${name}=${value}`)
        .join("\n"),
    );

    expect(loadRepoEnv({ baseEnv: copied, repoRoot })).toEqual(
      // Empty rather than absent, because callers assign the result to `process.env`.
      Object.fromEntries(Object.keys(copied).map((name) => [name, ""])),
    );
    expect(
      loadRepoEnv({
        baseEnv: {
          ...copied,
          CHAPTER_MOBILE_OTLP_TRACES_URL: "https://mobile.chapter.test",
          CHAPTER_RELAY_CLIENT_OTLP_TRACES_URL: "https://relay.chapter.test",
        },
        repoRoot,
      }),
    ).toMatchObject({
      EXPO_PUBLIC_OTLP_TRACES_URL: "https://mobile.chapter.test",
      T3CODE_RELAY_CLIENT_OTLP_TRACES_URL: "https://relay.chapter.test",
      VITE_RELAY_OTLP_TRACES_URL: "https://relay.chapter.test",
      VITE_RELAY_OTLP_TRACES_TOKEN: "",
    });
  });
});

function makeTemporaryDirectory() {
  const directory = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3code-public-config-"));
  temporaryDirectories.push(directory);
  return directory;
}
