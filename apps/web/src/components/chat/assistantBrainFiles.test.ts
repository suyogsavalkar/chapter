import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Cause from "effect/Cause";
import { expect, it } from "vite-plus/test";

import { createMissingAssistantBrainFiles } from "./assistantBrainFiles";

it("creates only the files that are missing", async () => {
  const folder = new Map([
    ["CLAUDE.md", "my own instructions"],
    ["TASTE.md", ""],
  ]);
  const input = {
    name: "Inbox Chief of Staff",
    read: async (file: string) => AsyncResult.success({ exists: folder.has(file) }),
    write: async (file: string, contents: string) => {
      folder.set(file, contents);
      return AsyncResult.success(undefined);
    },
  };
  expect(await createMissingAssistantBrainFiles(input)).toBeNull();
  expect(folder.get("CLAUDE.md")).toBe("my own instructions");
  expect(folder.get("TASTE.md")).toBe("");
  expect([...folder.keys()].toSorted()).toEqual([
    "AGENTS.md",
    "CLAUDE.md",
    "JOURNAL.md",
    "PLAYBOOK.md",
    "ROLE.md",
    "TASTE.md",
  ]);
});

it("does not write a file it could not read", async () => {
  const written: string[] = [];
  const failure = await createMissingAssistantBrainFiles({
    name: "Scout",
    read: async (file) =>
      file === "TASTE.md"
        ? AsyncResult.failure(Cause.fail(new Error("offline")))
        : AsyncResult.success({ exists: false }),
    write: async (file) => {
      written.push(file);
      return AsyncResult.success(undefined);
    },
  });
  expect(failure?._tag).toBe("Failure");
  expect(written).toEqual(["ROLE.md"]);
});
