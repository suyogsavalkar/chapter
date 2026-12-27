import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  ASSISTANT_HEARTBEAT_OPTIONS,
  ASSISTANT_ROLE_PROFILES,
  assistantHeartbeatTitle,
  buildAssistantHeartbeatPrompt,
  isAssistantHeartbeatTask,
  parseHeartbeatPreset,
  seedAssistantBrainFiles,
} from "./assistantBrain.ts";
import { ASSISTANT_COVER_ROLES } from "./assistantCover.ts";

const threadId = ThreadId.make("maya");

describe("assistant brain files", () => {
  it.each(ASSISTANT_COVER_ROLES)("gives a %s its own permissions and places to look", (role) => {
    const files = seedAssistantBrainFiles({ name: "Maya", role, today: "2026-12-26" });
    const { whereItLives, defaultAllowed, defaultAskFirst } = ASSISTANT_ROLE_PROFILES[role];
    const [mission, allowed, askFirst] = files["ROLE.md"].split(
      /### (?:Allowed on my own|Ask first)/,
    );
    for (const place of whereItLives) expect(mission).toContain(place);
    for (const action of defaultAllowed) expect(allowed).toContain(action);
    for (const action of defaultAskFirst) expect(askFirst).toContain(action);
    expect(files["ROLE.md"].includes("t3_thread_send")).toBe(role === "Chief of Staff");
    expect(files["TASTE.md"]).toContain("[2026-12-26] [Active]");
    expect(files["JOURNAL.md"]).toContain("## 2026-12-26: Hired");
    for (const name of ["ROLE.md", "TASTE.md", "PLAYBOOK.md", "JOURNAL.md"])
      expect(files["AGENTS.md"]).toContain(name);
  });

  it("writes the user's goal into the role file, and asks for one when it is blank", () => {
    const roleFile = (instructions?: string) =>
      seedAssistantBrainFiles({ name: "Maya", role: "Social", instructions })["ROLE.md"];
    expect(roleFile(" Reach shop owners.\n\nOne video a day. ")).toContain(
      "\n\nReach shop owners.\n\nOne video a day.\n\n## Where I live",
    );
    expect(roleFile("  ")).toBe(roleFile());
    expect(roleFile()).toContain("The user has not set a specific goal yet.");
  });
});

describe("assistant heartbeat", () => {
  it("recognizes its own task after a rename, and no other thread's", () => {
    const task = {
      threadId,
      title: assistantHeartbeatTitle("Maya"),
      prompt: buildAssistantHeartbeatPrompt({ name: "Maya", role: "General" }),
    };
    expect(isAssistantHeartbeatTask(task, threadId)).toBe(true);
    expect(isAssistantHeartbeatTask({ ...task, title: "Morning work" }, threadId)).toBe(true);
    expect(isAssistantHeartbeatTask({ ...task, prompt: "Edited" }, threadId)).toBe(true);
    expect(isAssistantHeartbeatTask(task, ThreadId.make("leo"))).toBe(false);
    expect(
      isAssistantHeartbeatTask({ threadId, title: "Weekly report", prompt: "Write it" }, threadId),
    ).toBe(false);
  });

  it("reads back every preset, and says when the schedule is the user's own", () => {
    for (const { preset, schedule } of ASSISTANT_HEARTBEAT_OPTIONS) {
      if (schedule !== null) expect(parseHeartbeatPreset({ enabled: true, schedule })).toBe(preset);
    }
    expect(parseHeartbeatPreset(null)).toBe("off");
    expect(
      parseHeartbeatPreset({ enabled: false, schedule: { type: "interval", everyMs: 1_800_000 } }),
    ).toBe("off");
    expect(
      parseHeartbeatPreset({ enabled: true, schedule: { type: "interval", everyMs: 60_000 } }),
    ).toBeNull();
    expect(
      parseHeartbeatPreset({
        enabled: true,
        schedule: { type: "fixed_time", timeOfDay: "09:00", weekdays: [1] },
      }),
    ).toBeNull();
  });
});
