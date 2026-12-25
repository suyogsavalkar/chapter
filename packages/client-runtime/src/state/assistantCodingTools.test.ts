import { describe, expect, it } from "vite-plus/test";

import {
  NO_ASSISTANT_CODING_TOOLS,
  readAssistantCodingTools,
  showsCodingTools,
  withAssistantCodingTools,
} from "./assistantCodingTools.ts";

const assistant = { threadRole: "assistant" as const };

describe("assistant coding tools", () => {
  it("hides coding tools on an assistant until they are turned on for that assistant", () => {
    expect(showsCodingTools(assistant, "env:a", NO_ASSISTANT_CODING_TOOLS)).toBe(false);

    const shown = withAssistantCodingTools(NO_ASSISTANT_CODING_TOOLS, "env:a", true);
    expect(showsCodingTools(assistant, "env:a", shown)).toBe(true);
    expect(showsCodingTools(assistant, "env:b", shown)).toBe(false);

    const hidden = withAssistantCodingTools(shown, "env:a", false);
    expect(showsCodingTools(assistant, "env:a", hidden)).toBe(false);
    expect(hidden).toEqual({});
  });

  it("always shows coding tools on standard threads and drafts", () => {
    expect(showsCodingTools({ threadRole: "standard" }, "env:a", {})).toBe(true);
    expect(showsCodingTools({}, "env:a", {})).toBe(true);
    expect(showsCodingTools(null, null, {})).toBe(true);
  });

  it("keeps only enabled threads from a stored value", () => {
    expect(readAssistantCodingTools({ "env:a": true, "env:b": false, "env:c": "yes" })).toEqual({
      "env:a": true,
    });
    expect(readAssistantCodingTools(["env:a"])).toEqual({});
    expect(readAssistantCodingTools(null)).toEqual({});
  });
});
