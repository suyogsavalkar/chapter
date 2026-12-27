import { ANTIGRAVITY_DEFAULT_MODEL } from "@t3tools/contracts/model";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { suggestAssistantCover } from "@t3tools/shared/assistantCover";
import { describe, expect, it } from "vite-plus/test";

import {
  EMPTY_NEW_ASSISTANT_FORM,
  NEW_ASSISTANT_HEARTBEAT_OPTIONS,
  type NewAssistantModel,
  newAssistantBrainInput,
  newAssistantCoverInput,
  newAssistantLook,
  newAssistantProviders,
  resolveNewAssistantModel,
} from "./newAssistantForm.ts";

const codex = ProviderInstanceId.make("codex");
const claude = ProviderInstanceId.make("claudeAgent");
const provider = (instanceId: ProviderInstanceId, models: ReadonlyArray<NewAssistantModel>) => ({
  instanceId,
  label: instanceId,
  models,
  snapshot: {
    instanceId,
    driver: ProviderDriverKind.make(instanceId),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-12-25T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
  } satisfies ServerProvider,
});
const providers = newAssistantProviders([
  provider(codex, [
    { slug: "gpt-mini", name: "GPT Mini", isDefault: true },
    { slug: "gpt", name: "GPT", aliases: ["gpt-latest"] },
  ]),
  provider(claude, [
    { slug: "retired", name: "Retired", isUnavailable: true, isDefault: true },
    { slug: "haiku", name: "Haiku" },
    { slug: "opus", name: "Opus", isDefault: true },
  ]),
]);
const defaultSelection: ModelSelection = {
  instanceId: codex,
  model: "gpt",
  options: [{ id: "reasoningEffort", value: "high" }],
};
const selectionFor = (instanceId: ProviderInstanceId | null, model: string | null) =>
  resolveNewAssistantModel({ form: { provider: instanceId, model }, providers, defaultSelection })
    .selection;
const untouched = (offered: typeof providers, selection: ModelSelection) =>
  resolveNewAssistantModel({
    form: { provider: null, model: null },
    providers: offered,
    defaultSelection: selection,
  }).selection;

describe("new assistant form", () => {
  it("keeps the whole default until another provider or a model is picked", () => {
    expect(selectionFor(null, null)).toBe(defaultSelection);
    expect(selectionFor(codex, null)).toBe(defaultSelection);
    expect(selectionFor(claude, null)).toEqual({ instanceId: claude, model: "opus" });
    expect(selectionFor(claude, "haiku")).toEqual({ instanceId: claude, model: "haiku" });
  });

  it("moves a default whose provider lists no models to one that is offered", () => {
    const offered = newAssistantProviders([
      provider(codex, []),
      provider(claude, [{ slug: "haiku", name: "Haiku" }]),
    ]);
    expect(untouched(offered, defaultSelection)).toEqual({ instanceId: claude, model: "haiku" });
    expect(untouched(newAssistantProviders([provider(codex, [])]), defaultSelection)).toBeNull();
  });

  it("replaces a retired default model and drops its options", () => {
    expect(
      untouched(providers, { ...defaultSelection, instanceId: claude, model: "retired" }),
    ).toEqual({ instanceId: claude, model: "opus" });
  });

  it("keeps a default saved under an alias", () => {
    expect(untouched(providers, { ...defaultSelection, model: "gpt-latest" })).toEqual(
      defaultSelection,
    );
    const antigravity = ProviderInstanceId.make("antigravity");
    const followsSession = { instanceId: antigravity, model: ANTIGRAVITY_DEFAULT_MODEL };
    const offered = newAssistantProviders([
      provider(antigravity, [{ slug: "gemini", name: "Gemini" }]),
    ]);
    expect(untouched(offered, followsSession)).toBe(followsSession);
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

  it("sends the role, goal and heartbeat only to a server that uses them", () => {
    const form = {
      ...EMPTY_NEW_ASSISTANT_FORM,
      name: "Product Manager",
      instructions: " Grow trials ",
    };
    expect(newAssistantBrainInput(form, { assistantBrain: true })).toEqual({
      role: "Product",
      instructions: "Grow trials",
      heartbeatEveryMs: 2_700_000,
    });
    expect(
      newAssistantBrainInput({ ...form, heartbeatEveryMs: null }, { assistantBrain: true }),
    ).toMatchObject({ heartbeatEveryMs: null });
    expect(newAssistantBrainInput(form, {})).toEqual({});
  });

  it("offers one way to turn a new assistant's heartbeat off", () => {
    // A daily heartbeat has no interval to send, so listing it here would create none.
    expect(
      NEW_ASSISTANT_HEARTBEAT_OPTIONS.filter(({ heartbeatEveryMs }) => heartbeatEveryMs === null),
    ).toEqual([{ preset: "off", heartbeatEveryMs: null }]);
  });
});
