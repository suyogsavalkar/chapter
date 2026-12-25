import { describe, expect, it } from "vite-plus/test";

import { isCodingToolsPath, parseActiveThreadPath } from "./hardwareKeyboardCommands";

describe("parseActiveThreadPath", () => {
  it.each(["", "?inspector=files", "#latest", "/files?path=notes.md"])(
    "reads the thread from a path ending in %j",
    (suffix) => {
      expect(parseActiveThreadPath(`/threads/env-1/thread%201${suffix}`)).toEqual({
        environmentId: "env-1",
        threadId: "thread 1",
      });
    },
  );
});

describe("isCodingToolsPath", () => {
  it.each([
    "/terminal?terminalId=term-1",
    "/devices",
    "/review?inspector=files",
    "/review-comment",
    "/git",
    "/git/commit",
    "/git-confirm#top",
    "/pull-requests",
  ])("leaves %s when coding tools are hidden", (suffix) => {
    expect(isCodingToolsPath(`/threads/env-1/thread-1${suffix}`)).toBe(true);
  });

  it.each(["", "?inspector=review", "/browser", "/files/git/terminal"])(
    "stays on the thread at %j",
    (suffix) => {
      expect(isCodingToolsPath(`/threads/env-1/thread-1${suffix}`)).toBe(false);
    },
  );
});
