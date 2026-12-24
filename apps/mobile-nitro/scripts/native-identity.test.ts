// oxlint-disable effecttsgo/node-builtin-import -- reads the native projects from disk.
/// <reference types="node" />

import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import { expect, it } from "vite-plus/test";

// The native projects repeat these values in formats that cannot share a constant, and an upstream
// merge can bring T3 Code's back without a build error.

const root = NodePath.resolve(import.meta.dirname, "..");
const read = (file: string) => NodeFS.readFileSync(NodePath.join(root, file), "utf8");
const ID = "com.suyogsavalkar.chapter.nitro";

function buildConfigurations() {
  const project = read("ios/ReactNitro.xcodeproj/project.pbxproj");
  return [...project.matchAll(/buildSettings = \{([\s\S]*?)\n\t\t\t\};\n\t\t\tname = (\w+);/g)]
    .map(([, settings = "", name]) => {
      const setting = (key: string) => settings.match(new RegExp(`\\t${key} = "?([^";]*)"?;`))?.[1];
      return {
        name,
        id: setting("PRODUCT_BUNDLE_IDENTIFIER"),
        group: setting("APP_GROUP_ID"),
        scheme: setting("APP_URL_SCHEME"),
        displayName: setting("APP_DISPLAY_NAME"),
        team: setting("DEVELOPMENT_TEAM"),
      };
    })
    .filter((configuration) => configuration.id !== undefined);
}

it("gives each iOS configuration its own Chapter identity", () => {
  const target = (name: string, id: string, suffix: string, displayName: string) => ({
    name,
    id: `${id}${suffix}`,
    group: `group.${id}`,
    scheme: name === "Debug" ? "chapter-nitro-dev" : "chapter-nitro",
    displayName,
    team: "",
  });
  expect(buildConfigurations()).toEqual([
    target("Debug", `${ID}.dev`, "", "Chapter Nitro Dev"),
    target("Release", ID, "", "Chapter Nitro"),
    target("Debug", `${ID}.dev`, ".widget", "Chapter Nitro Dev Widgets"),
    target("Release", ID, ".widget", "Chapter Nitro Widgets"),
    target("Debug", `${ID}.dev`, ".share", "Chapter Nitro Dev"),
    target("Release", ID, ".share", "Chapter Nitro"),
  ]);
  for (const name of ["ReactNitro", "ReactNitroShare", "ReactNitroWidgets"]) {
    const entitlements = read(`ios/${name}/${name}.entitlements`);
    expect(entitlements).toContain("<string>$(APP_GROUP_ID)</string>");
    expect(entitlements).not.toMatch(/t3tools|t3\.codes/);
    expect(read(`ios/${name}/Info.plist`)).toContain("<string>$(APP_GROUP_ID)</string>");
  }
});

it("gives each Android build type its own Chapter identity", () => {
  const gradle = read("android/app/build.gradle.kts");
  expect(gradle).toContain(`applicationId = "${ID}"`);
  expect(gradle).toContain('applicationIdSuffix = ".dev"');
  expect(gradle.match(/manifestPlaceholders\["appUrlScheme"\] = "[^"]*"/g)).toEqual([
    'manifestPlaceholders["appUrlScheme"] = "chapter-nitro"',
    'manifestPlaceholders["appUrlScheme"] = "chapter-nitro-dev"',
  ]);
  // The app's classes live in the namespace, so a class name built on the installed ID finds nothing.
  const namespace = gradle.match(/namespace = "([^"]+)"/)?.[1];
  const integrations = read(
    "Modules/T3Platform/android/src/main/java/com/margelo/nitro/app/t3platform/T3AndroidOSIntegrations.kt",
  );
  expect(integrations).toContain(`APP_CLASS_PACKAGE = "${namespace}"`);
  expect(integrations).not.toMatch(/packageName\}\.[A-Z]/);
  // A hosted-app or T3 Code scheme here would make the two apps compete for the same links.
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  expect(manifest.match(/android:scheme="[^"]*"/g)).toEqual(['android:scheme="${appUrlScheme}"']);
});

it("reads the connection catalog where JavaScript stores it", () => {
  // Startup prefetch reads the saved connections natively, before JavaScript runs.
  const platform = "Modules/T3Platform";
  const kotlin = `${platform}/android/src/main/java/com/margelo/nitro/app/t3platform/HybridT3Platform.kt`;
  for (const file of [
    "src/connection/storage.ts",
    `${platform}/ios/T3StartupPrefetch.swift`,
    kotlin,
  ]) {
    expect(read(file)).toContain('"chapter.connection-catalog.v1"');
  }
  for (const file of ["HybridT3Platform.swift", "T3StartupPrefetch.swift"]) {
    expect(read(`${platform}/ios/${file}`)).toContain(`keychainService = "${ID}.secure-store"`);
  }
  expect(read(kotlin)).toContain(`KEY_ALIAS = "${ID}.secure-store.v1"`);
});
