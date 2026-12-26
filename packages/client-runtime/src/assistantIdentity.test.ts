import { expect, it } from "vite-plus/test";

import { assistantHeaderSubtitle } from "./assistantIdentity.ts";

it("drops the breadcrumb but never a connection status", () => {
  expect(assistantHeaderSubtitle("Assistant · bookkeeping · Studio Mac", "Assistant")).toBeNull();
  expect(assistantHeaderSubtitle("Assistant", "Assistant")).toBeNull();
  expect(assistantHeaderSubtitle("Reconnecting…", "Assistant")).toBe("Reconnecting…");
});
