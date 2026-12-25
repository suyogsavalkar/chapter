import type { ProviderOptionSelection } from "@t3tools/contracts/model";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import { createModelCapabilities } from "@t3tools/shared/model";
import { useState } from "react";
import { createPortal } from "react-dom";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { act, render } from "../../../test/render";
import { OwnerWindowContext } from "../../lib/ownerWindow";
import { PortalContainerContext } from "../ui/portal-container";
import { ComposerEffortColumn, describeComposerEffort } from "./ComposerModelEffort";
import type { TraitsSelectionInput } from "./TraitsPicker";

// Shaped like Devin over ACP: its session mode comes first, and its reasoning id is its own.
const models: ReadonlyArray<ServerProviderModel> = [
  {
    slug: "fusion",
    name: "Fusion (Claude Opus 5.5 Medium + SWE-2 High)",
    isCustom: false,
    capabilities: createModelCapabilities({
      optionDescriptors: [
        {
          id: "mode",
          label: "Session Mode",
          type: "select",
          currentValue: "bypass",
          options: [
            { id: "code", label: "Code" },
            { id: "plan", label: "Plan" },
            { id: "bypass", label: "Bypass Permissions" },
          ],
        },
        {
          id: "thought_level",
          label: "Thinking",
          type: "select",
          role: "reasoning",
          currentValue: "medium",
          options: [
            { id: "low", label: "Low" },
            { id: "medium", label: "Medium" },
            { id: "high", label: "High" },
          ],
        },
        {
          id: "speed",
          label: "Speed",
          type: "select",
          currentValue: "standard",
          options: [
            { id: "standard", label: "Standard" },
            { id: "fast", label: "Fast" },
          ],
        },
        { id: "auto_approve", label: "Auto-approve tools", type: "boolean", currentValue: false },
      ],
    }),
  },
];

function traitsInput(
  modelOptions: ReadonlyArray<ProviderOptionSelection>,
  onModelOptionsChange: (next: ReadonlyArray<ProviderOptionSelection> | undefined) => void,
  offeredModels: ReadonlyArray<ServerProviderModel>,
): TraitsSelectionInput {
  return {
    provider: ProviderDriverKind.make("acpRegistry"),
    instanceId: ProviderInstanceId.make("devin"),
    models: offeredModels,
    model: "fusion",
    modelOptions,
    onModelOptionsChange,
  };
}

function Column({
  offeredModels = models,
  ...props
}: {
  showCodingOptions?: boolean;
  offeredModels?: ReadonlyArray<ServerProviderModel>;
}) {
  const [options, setOptions] = useState<ReadonlyArray<ProviderOptionSelection>>([]);
  const traits = traitsInput(options, (next) => setOptions(next ?? []), offeredModels);
  return (
    <>
      <div data-model-picker-effort>
        <ComposerEffortColumn traits={traits} {...props} />
      </div>
      <p role="status">
        {describeComposerEffort(traits, "bars", "sm", undefined, props.showCodingOptions).suffix}
      </p>
      <section aria-label="Saved options">{JSON.stringify(options)}</section>
    </>
  );
}

it("draws an agent's reasoning as bars and keeps its mode out of the levels", async () => {
  await using screen = await render(<Column />, { router: false }); // no routes involved
  const status = screen.getByRole("status");
  expect(status.element().querySelector("[data-composer-effort-glyph]")).not.toBeNull();
  await expect.element(status).toHaveTextContent("");

  const levels = screen.getByRole("radiogroup", { name: "Thinking" });
  await expect.element(levels.getByRole("radio")).toHaveLength(3);
  await expect.element(screen.getByRole("radio", { name: "Plan" })).not.toBeInTheDocument();

  // Up and Down walk from the levels through the option rows without opening their menus.
  await userEvent.tab();
  await expect.element(screen.getByRole("radio", { name: "Medium" })).toHaveFocus();
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
  const speed = screen.getByRole("button", { name: "Speed: Standard" });
  await expect.element(speed).toHaveFocus();
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(page.getByRole("menuitemradio", { name: "Standard" })).toHaveFocus();
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
  await expect.element(speed).toHaveFocus();

  await userEvent.click(screen.getByText("Auto-approve tools"));
  await expect
    .element(screen.getByRole("switch", { name: "Auto-approve tools" }))
    .toHaveAttribute("aria-checked", "true");

  await userEvent.click(screen.getByRole("button", { name: "Session Mode: Bypass Permissions" }));
  await userEvent.click(page.getByRole("menuitemradio", { name: "Plan" }));
  await expect
    .element(screen.getByRole("button", { name: "Session Mode: Plan" }))
    .toBeInTheDocument();
  await expect.element(page.getByRole("menuitemradio")).not.toBeInTheDocument();
});

it("keeps effort levels and the agent's permission options without coding tools", async () => {
  await using screen = await render(<Column showCodingOptions={false} />, { router: false }); // no routes involved
  const trigger = screen.getByRole("status").element();
  expect(trigger.querySelector("[data-composer-effort-glyph]")).not.toBeNull();
  const levels = screen.getByRole("radiogroup", { name: "Thinking" });
  await expect.element(levels.getByRole("radio")).toHaveLength(3);
  await expect
    .element(screen.getByRole("button", { name: "Speed: Standard" }))
    .not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("switch", { name: "Auto-approve tools" }))
    .toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Session Mode: Bypass Permissions" }));
  await userEvent.click(page.getByRole("menuitemradio", { name: "Plan" }));
  await expect
    .element(screen.getByRole("button", { name: "Session Mode: Plan" }))
    .toBeInTheDocument();
  await userEvent.click(levels.getByRole("radio", { name: "High" }));
  // The hidden speed is still saved with the pick, not dropped.
  await expect
    .element(screen.getByRole("region", { name: "Saved options" }))
    .toHaveTextContent(
      '[{"id":"mode","value":"plan"},{"id":"thought_level","value":"high"},{"id":"speed","value":"standard"},{"id":"auto_approve","value":false}]',
    );
});

it("hides an older catalog's Ultracode level without coding tools, even when it is on", async () => {
  const legacy: ReadonlyArray<ServerProviderModel> = [
    {
      ...models[0]!,
      capabilities: createModelCapabilities({
        optionDescriptors: [
          {
            id: "effort",
            label: "Effort",
            type: "select",
            currentValue: "ultracode",
            options: [
              { id: "low", label: "Low" },
              { id: "medium", label: "Medium" },
              { id: "high", label: "High" },
              { id: "ultracode", label: "Ultracode" },
            ],
          },
        ],
      }),
    },
  ];
  await using screen = await render(<Column showCodingOptions={false} offeredModels={legacy} />, {
    router: false, // no routes involved
  });
  await expect.element(screen.getByRole("radio")).toHaveLength(3);
  await expect.element(screen.getByText("Ultracode")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("radio", { name: "High" }));
  await expect.element(screen.getByRole("radio", { name: "High" })).toBeChecked();
  expect(
    screen.getByRole("status").element().querySelector("[data-composer-effort-glyph]"),
  ).not.toBeNull();
});

it("does not list a session mode an agent names variant as effort levels", async () => {
  const variantMode: ReadonlyArray<ServerProviderModel> = [
    {
      ...models[0]!,
      capabilities: createModelCapabilities({
        optionDescriptors: [
          {
            id: "variant",
            label: "Session Mode",
            type: "select",
            role: "mode",
            currentValue: "ask",
            options: [
              { id: "ask", label: "Ask" },
              { id: "bypass", label: "Bypass Permissions" },
            ],
          },
        ],
      }),
    },
  ];
  await using screen = await render(
    <Column showCodingOptions={false} offeredModels={variantMode} />,
    {
      router: false, // no routes involved
    },
  );
  await userEvent.click(screen.getByRole("button", { name: /^Session Mode/ }));
  await userEvent.click(page.getByRole("menuitemradio", { name: "Bypass Permissions" }));
  await expect
    .element(screen.getByRole("button", { name: "Session Mode: Bypass Permissions" }))
    .toBeInTheDocument();
});

it("moves between effort and option rows with arrow keys in a thread pop-out", async () => {
  const popoutWindow = window.open("about:blank", "", "popup,width=480,height=320");
  if (popoutWindow === null) throw new Error("expected pop-out window to open");
  using _popout = { [Symbol.dispose]: () => popoutWindow.close() };
  await using _screen = await render(
    createPortal(
      <OwnerWindowContext value={popoutWindow}>
        <PortalContainerContext value={popoutWindow.document.body}>
          <Column />
        </PortalContainerContext>
      </OwnerWindowContext>,
      popoutWindow.document.body,
    ),
    { router: false },
  );

  const medium = popoutWindow.document.querySelector<HTMLButtonElement>(
    '[role="radio"][aria-checked="true"]',
  );
  if (medium === null) throw new Error("expected checked Medium radio");
  medium.focus();
  expect(popoutWindow.document.activeElement).toBe(medium);

  const press = (key: string) =>
    act(async () => {
      const PopoutKeyboardEvent = (popoutWindow as typeof window).KeyboardEvent;
      popoutWindow.document.activeElement?.dispatchEvent(
        new PopoutKeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    });

  await press("ArrowDown");
  expect(popoutWindow.document.activeElement?.textContent).toContain("High");

  await press("ArrowDown");
  expect(popoutWindow.document.activeElement?.textContent).toContain("Session Mode");

  await press("ArrowUp");
  expect(popoutWindow.document.activeElement?.textContent).toContain("High");
});
