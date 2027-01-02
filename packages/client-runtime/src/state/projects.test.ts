import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  hasUnrepresentableProjectPathWhitespace,
  inferProjectTitleFromPath,
  resolveFolderPickerInitialPath,
  resolveProjectPathForDispatch,
} from "./projects.ts";
import { resolveNewAssistantTarget } from "./newAssistantTarget.ts";

describe("resolveProjectPathForDispatch", () => {
  it("collapses dot segments in a typed absolute path so the project is not named ..", () => {
    const path = resolveProjectPathForDispatch("/home/me/code/app/..", null, "Linux");
    expect(path).toBe("/home/me/code");
    expect(inferProjectTitleFromPath(path)).toBe("code");
    expect(resolveProjectPathForDispatch("/home/me/./code/../app/", "/workspace", "Linux")).toBe(
      "/home/me/app",
    );
    expect(resolveProjectPathForDispatch("C:\\Users\\me\\app\\..", null, "Win32")).toBe(
      "C:\\Users\\me",
    );
    expect(resolveProjectPathForDispatch("//server/share/app/..", null, "win32")).toBe(
      "//server/share",
    );
    expect(inferProjectTitleFromPath("//server/share")).toBe("share");
    expect(resolveProjectPathForDispatch("///home/me/../other", null, "Linux")).toBe("/home/other");
  });
});

describe("resolveNewAssistantTarget", () => {
  const project = (environment: string, id: string) => ({
    environmentId: EnvironmentId.make(environment),
    id: ProjectId.make(id),
    archivedAt: null,
  });
  const laptop = project("laptop", "app");
  const server = project("server", "app");
  const resolve = (
    input: Partial<
      Parameters<
        typeof resolveNewAssistantTarget<Pick<typeof laptop, "environmentId">, typeof laptop>
      >[0]
    >,
  ) =>
    resolveNewAssistantTarget({
      environments: [],
      projects: [laptop, server],
      filter: { environment: null, project: null },
      preferred: [{ environmentId: laptop.environmentId, projectId: laptop.id }],
      canCreate: () => true,
      ...input,
    });
  const toServer = (environmentId: EnvironmentId) => environmentId === server.environmentId;
  const onServer = ({ environmentId }: typeof laptop) => toServer(environmentId);
  const serverOnly = { environment: toServer, project: null };

  it("needs no project where a shown machine makes the folder, unless filtered to projects", () => {
    const environments = [
      { environmentId: laptop.environmentId },
      { environmentId: server.environmentId },
    ];
    expect(resolve({ environments, projects: [] })).toEqual({ kind: "environments", environments });
    expect(resolve({ environments, filter: serverOnly })).toEqual({
      kind: "environments",
      environments: [environments[1]],
    });
    expect(resolve({ environments, filter: { environment: null, project: onServer } })).toEqual({
      kind: "project",
      project: server,
    });
    // The shown machine is too old, so it still works in a project there.
    expect(resolve({ environments: environments.slice(0, 1), filter: serverOnly })).toEqual({
      kind: "project",
      project: server,
    });
  });

  it("starts from the No project folder only when the list is filtered to it", () => {
    const scratch = { ...project("laptop", "scratch"), isScratch: true };
    expect(resolve({ projects: [scratch] })).toEqual({ kind: "needs-project" });
    expect(
      resolve({
        projects: [scratch, laptop],
        filter: { environment: null, project: (p) => p.id === scratch.id },
      }),
    ).toEqual({ kind: "project", project: scratch });
  });

  it("stays inside the list's filter, or says what the filter is missing", () => {
    expect(resolve({})).toEqual({ kind: "project", project: laptop });
    // The open thread's project is preferred, but the filter hides it.
    expect(resolve({ filter: serverOnly })).toEqual({ kind: "project", project: server });
    expect(resolve({ filter: serverOnly, canCreate: (p) => !onServer(p) })).toEqual({
      kind: "filter-unavailable",
    });
    const filter = { environment: () => false, project: null };
    expect(resolve({ filter })).toEqual({ kind: "no-match" });
    expect(resolve({ filter, projects: [] })).toEqual({ kind: "needs-project" });
  });

  it("follows a redirect to another checkout only where it could have picked that one", () => {
    const redirect = () => server;
    expect(resolve({ redirect })).toEqual({ kind: "project", project: server });
    expect(
      resolve({ redirect, filter: { environment: (id) => !toServer(id), project: null } }),
    ).toEqual({ kind: "project", project: laptop });
    expect(resolve({ redirect, canCreate: (p) => !onServer(p) })).toEqual({
      kind: "project",
      project: laptop,
    });
  });
});

describe("hasUnrepresentableProjectPathWhitespace", () => {
  it("rejects paths that would lose whitespace from the final folder name", () => {
    for (const path of [
      "/workspace/demo ",
      "/workspace/demo /",
      "/workspace/demo /child/..",
      "demo /.",
    ]) {
      expect(hasUnrepresentableProjectPathWhitespace(path, "Linux"), path).toBe(true);
    }
    expect(hasUnrepresentableProjectPathWhitespace("./demo /.", "Linux", "/workspace")).toBe(true);
  });

  it("rejects Windows paths whose folder name ends in whitespace Windows keeps", () => {
    for (const path of [
      "C:\\Users\\me\\inbox\u3000",
      "C:\\Users\\me\\inbox\u3000\\",
      "C:\\Users\\me\\inbox\u3000\\child\\..",
      "inbox\u3000\\.",
      "C:\\Users\\me\\inbox \\",
    ]) {
      expect(hasUnrepresentableProjectPathWhitespace(path, "Win32"), path).toBe(true);
    }
  });

  it("allows a normal folder with a trailing slash and whitespace in a parent folder", () => {
    expect(hasUnrepresentableProjectPathWhitespace("/workspace/demo /child/", "Linux")).toBe(false);
    expect(hasUnrepresentableProjectPathWhitespace("C:\\demo\u3000\\child\\", "Win32")).toBe(false);
  });
});

describe("resolveFolderPickerInitialPath", () => {
  it.each([
    ["/workspace/demo /", "/workspace/demo "],
    ["./demo /", undefined],
  ])("keeps the space that ends the folder name in %j", (browseDirectoryPath, parentPath) => {
    expect(
      resolveFolderPickerInitialPath({
        browseDirectoryPath,
        browseParentPath: parentPath,
        currentProjectCwd: "/workspace",
        platform: "Linux",
      }),
    ).toBe("/workspace/demo ");
  });
});
