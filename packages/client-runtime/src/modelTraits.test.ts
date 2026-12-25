import type { ProviderOptionDescriptor } from "@t3tools/contracts/model";
import { describe, expect, it } from "vite-plus/test";

import {
  buildTraitsTriggerDisplay,
  getDescriptorStringValue,
  isCodingModelOption,
  isEffortControl,
  withoutCodingModelOptions,
} from "./modelTraits.ts";

it("hides only speed and size with the coding tools, never effort or an approval option", () => {
  const select = (id: string, role?: "reasoning" | "mode"): ProviderOptionDescriptor => ({
    id,
    label: id,
    type: "select",
    options: [],
    ...(role ? { role } : {}),
  });
  const toggle = (id: string): ProviderOptionDescriptor => ({ id, label: id, type: "boolean" });

  for (const hidden of [
    select("contextWindow"),
    select("serviceTier"),
    select("speed"),
    toggle("fastMode"),
    toggle("ultracode"),
  ]) {
    expect(isCodingModelOption(hidden), hidden.id).toBe(true);
  }
  for (const effort of [
    select("thought_level", "reasoning"),
    select("effort"),
    toggle("thinking"),
  ]) {
    expect(isCodingModelOption(effort), effort.id).toBe(false);
    expect(isEffortControl(effort), effort.id).toBe(true);
  }
  // An agent may reuse a reasoning id for its mode, and may add options Chapter does not know.
  for (const kept of [select("mode", "mode"), select("variant", "mode"), toggle("auto_approve")]) {
    expect(isCodingModelOption(kept), kept.id).toBe(false);
    expect(isEffortControl(kept), kept.id).toBe(false);
  }
});

it("drops Ultracode from an older catalog's effort levels, and nothing else", () => {
  const level = (id: string) => ({ id, label: id });
  const effort: ProviderOptionDescriptor = {
    id: "effort",
    label: "Effort",
    type: "select",
    options: ["low", "medium", "high", "ultracode"].map(level),
    currentValue: "ultracode",
  };
  const mode: ProviderOptionDescriptor = { ...effort, id: "variant", role: "mode" };
  const fast: ProviderOptionDescriptor = { id: "fastMode", label: "Fast", type: "boolean" };

  const everyday = withoutCodingModelOptions([effort, fast, mode]);
  expect(everyday).toEqual([{ ...effort, options: ["low", "medium", "high"].map(level) }, mode]);
  // A chat already on Ultracode shows no level rather than a wrong one.
  expect(
    buildTraitsTriggerDisplay({
      descriptors: everyday.filter(isEffortControl),
      primarySelectDescriptorId: "effort",
      ultrathinkPromptControlled: false,
    }).label,
  ).toBe("");
});

describe("buildTraitsTriggerDisplay", () => {
  it.each([
    { currentValue: undefined, defaultValue: undefined, value: null, label: "Thinking" },
    { currentValue: undefined, defaultValue: "high", value: "high", label: "High" },
    { currentValue: "low", defaultValue: undefined, value: "low", label: "Low" },
    { currentValue: "max", defaultValue: "high", value: "max", label: "Max" },
    { id: "effort", currentValue: undefined, defaultValue: undefined, value: null, label: "" },
  ])("labels Pi thinking without inventing a selection: $label ($value)", (input) => {
    const descriptor: Extract<ProviderOptionDescriptor, { type: "select" }> = {
      id: input.id ?? "thinking",
      label: "Thinking",
      type: "select",
      options: ["low", "high", "max"].map((id) => ({
        id,
        label: id[0]!.toUpperCase() + id.slice(1),
        ...(id === input.defaultValue ? { isDefault: true } : {}),
      })),
      ...(input.currentValue ? { currentValue: input.currentValue } : {}),
    };

    expect(
      buildTraitsTriggerDisplay({
        descriptors: [descriptor],
        primarySelectDescriptorId: descriptor.id,
        ultrathinkPromptControlled: false,
      }).label,
    ).toBe(input.label);
    expect(getDescriptorStringValue(descriptor)).toBe(input.value);
  });

  it("keeps the Fast indicator when a custom preset's tier labels are translated", () => {
    const display = buildTraitsTriggerDisplay({
      descriptors: [
        {
          id: "serviceTier",
          label: "Velocidad",
          type: "select",
          options: [
            { id: "default", label: "Estándar", isDefault: true },
            { id: "fast", label: "Rápido" },
          ],
          currentValue: "fast",
        },
      ],
      primarySelectDescriptorId: null,
      ultrathinkPromptControlled: false,
    });

    expect(display).toMatchObject({ label: "Rápido", speedIcon: "fast" });
  });
});
