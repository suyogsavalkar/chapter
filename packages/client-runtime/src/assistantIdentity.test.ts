import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { expect, it } from "vite-plus/test";

import { assistantHeaderSubtitle, assistantModelLabel } from "./assistantIdentity.ts";

it("names the provider account and the model an assistant answers with", () => {
  const provider = {
    instanceId: ProviderInstanceId.make("codex"),
    driver: ProviderDriverKind.make("codex"),
    displayName: "Work account",
    models: [
      { slug: "gpt-6", name: "GPT-6", aliases: ["latest"], isCustom: false, capabilities: null },
    ],
  };
  expect(assistantModelLabel(provider, "gpt-6")).toBe("Work account · GPT-6");
  expect(assistantModelLabel(provider, "latest")).toBe("Work account · GPT-6");
  expect(assistantModelLabel(undefined, "gpt-5-codex")).toBe("GPT-5-Codex");
});

it("replaces the breadcrumb with the model but never a connection status", () => {
  const subtitle = (text: string) =>
    assistantHeaderSubtitle({
      subtitle: text,
      roleLabel: "Assistant",
      modelLabel: "Codex · GPT-6",
    });
  expect(subtitle("Assistant · bookkeeping · Studio Mac")).toBe("Codex · GPT-6");
  expect(subtitle("Assistant")).toBe("Codex · GPT-6");
  expect(subtitle("Reconnecting…")).toBe("Reconnecting…");
});
