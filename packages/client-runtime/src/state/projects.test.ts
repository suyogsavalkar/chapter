import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { resolveNewAssistantTarget } from "./newAssistantTarget.ts";
import { inferProjectTitleFromPath, resolveProjectPathForDispatch } from "./projects.ts";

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
    input: Partial<Parameters<typeof resolveNewAssistantTarget<typeof laptop>>[0]>,
  ) =>
    resolveNewAssistantTarget({
      projects: [laptop, server],
      inFilter: null,
      preferred: [{ environmentId: laptop.environmentId, projectId: laptop.id }],
      canCreate: () => true,
      ...input,
    });
  const onServer = ({ environmentId }: typeof laptop) => environmentId === server.environmentId;

  it("stays inside the list's filter, or says what the filter is missing", () => {
    expect(resolve({})).toEqual({ kind: "project", project: laptop });
    // The open thread's project is preferred, but the filter hides it.
    expect(resolve({ inFilter: onServer })).toEqual({ kind: "project", project: server });
    expect(resolve({ inFilter: onServer, canCreate: (p) => !onServer(p) })).toEqual({
      kind: "filter-unavailable",
    });
    expect(resolve({ inFilter: () => false })).toEqual({ kind: "no-match" });
    expect(resolve({ inFilter: () => false, projects: [] })).toEqual({ kind: "needs-project" });
  });

  it("follows a redirect to another checkout only where it could have picked that one", () => {
    const redirect = () => server;
    expect(resolve({ redirect })).toEqual({ kind: "project", project: server });
    expect(resolve({ redirect, inFilter: (p) => !onServer(p) })).toEqual({
      kind: "project",
      project: laptop,
    });
    expect(resolve({ redirect, canCreate: (p) => !onServer(p) })).toEqual({
      kind: "project",
      project: laptop,
    });
  });
});
