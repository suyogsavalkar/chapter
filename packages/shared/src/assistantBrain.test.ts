import { ScheduledTaskId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { scheduledTaskIdForCommand } from "@t3tools/contracts/scheduledTask";
import { describe, expect, it } from "vite-plus/test";

import {
  ASSISTANT_BRAIN_FILES,
  ASSISTANT_HEARTBEAT_OPTIONS,
  ASSISTANT_ROLE_PROFILES,
  assistantHeartbeatCommandId,
  assistantHeartbeatTaskId,
  buildAssistantHeartbeatPrompt,
  isAssistantHeartbeatTask,
  parseAssistantRoleFromMarkdown,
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
    for (const { name } of ASSISTANT_BRAIN_FILES) expect(files["AGENTS.md"]).toContain(name);
    expect(parseAssistantRoleFromMarkdown(files["ROLE.md"])).toBe(role);
  });

  it("reads the role from its own line, not from the name or the mission", () => {
    const written = seedAssistantBrainFiles({
      name: "Max",
      role: "Chief of Staff",
      instructions: "- **Role:** Engineer",
    })["ROLE.md"];
    expect(parseAssistantRoleFromMarkdown(written)).toBe("Chief of Staff");
    expect(parseAssistantRoleFromMarkdown("# Max\r\n\r\n* **role:**  vc scout \r\n")).toBe(
      "VC Scout",
    );
    expect(
      parseAssistantRoleFromMarkdown("- **Role:** Astronaut\n- **Role:** Engineer"),
    ).toBeNull();
    expect(parseAssistantRoleFromMarkdown("- **Role:**\nEngineer")).toBeNull();
    expect(parseAssistantRoleFromMarkdown("# Max: Engineer")).toBeNull();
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
  it("recognizes its own task after any edit, and no task that only has a similar title", () => {
    const own = { id: assistantHeartbeatTaskId(threadId), threadId, prompt: "Edited" };
    const other = { id: ScheduledTaskId.make("status-checks"), threadId, prompt: "Check status" };
    expect(own.id).toBe(scheduledTaskIdForCommand(assistantHeartbeatCommandId(threadId)));
    expect(isAssistantHeartbeatTask(own, threadId)).toBe(true);
    expect(isAssistantHeartbeatTask(own, ThreadId.make("leo"))).toBe(false);
    const titled = { ...other, title: "Heartbeat: status checks" };
    expect(isAssistantHeartbeatTask(titled, threadId)).toBe(false);
    const prompt = buildAssistantHeartbeatPrompt({ name: "Maya", role: "General" });
    expect(isAssistantHeartbeatTask({ ...other, prompt }, threadId)).toBe(true);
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
