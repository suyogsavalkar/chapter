import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { suggestAssistantCover } from "@t3tools/shared/assistantCover";
import { describe, expect, it } from "vite-plus/test";

import {
  newAssistantCoverInput,
  newAssistantLook,
  newAssistantProviders,
  resolveNewAssistantModel,
} from "./newAssistantForm.ts";

const codex = ProviderInstanceId.make("codex");
const claude = ProviderInstanceId.make("claudeAgent");
const providers = newAssistantProviders([
  { instanceId: codex, label: "Codex", models: [{ slug: "gpt", name: "GPT" }] },
  {
    instanceId: claude,
    label: "Claude",
    models: [
      { slug: "retired", name: "Retired", isUnavailable: true, isDefault: true },
      { slug: "haiku", name: "Haiku" },
      { slug: "opus", name: "Opus", isDefault: true },
    ],
  },
]);
const defaultSelection = {
  instanceId: codex,
  model: "gpt",
  options: [{ id: "reasoningEffort", value: "high" }],
};
const selectionFor = (provider: ProviderInstanceId | null, model: string | null) =>
  resolveNewAssistantModel({ form: { provider, model }, providers, defaultSelection }).selection;

describe("new assistant form", () => {
  it("keeps the whole default until another provider or a model is picked", () => {
    expect(selectionFor(null, null)).toBe(defaultSelection);
    expect(selectionFor(codex, null)).toBe(defaultSelection);
    expect(selectionFor(claude, null)).toEqual({ instanceId: claude, model: "opus" });
    expect(selectionFor(claude, "haiku")).toEqual({ instanceId: claude, model: "haiku" });
  });

  it("returns to the default when the picked provider goes away", () => {
    expect(selectionFor(ProviderInstanceId.make("gone"), "gpt")).toBe(defaultSelection);
  });

  it("matches the look to the name until one is picked", () => {
    expect(newAssistantLook({ name: "Fund Analyst", look: null })).toBe("Analyst");
    expect(newAssistantLook({ name: "Fund Analyst", look: "Social" })).toBe("Social");
  });

  it("sends the shown cover only to a server that stores covers", () => {
    const form = { name: "Maya", look: "Editor" } as const;
    expect(newAssistantCoverInput(form, { assistantCovers: true })).toEqual({
      assistantCover: suggestAssistantCover("Editor"),
    });
    expect(newAssistantCoverInput(form, {})).toEqual({});
  });
});
