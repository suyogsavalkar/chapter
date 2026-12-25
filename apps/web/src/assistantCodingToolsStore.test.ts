import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { setShowCodingTools, useAssistantCodingToolsStore } from "./assistantCodingToolsStore";
import { useComposerDraftStore } from "./composerDraftStore";
import {
  isCodingSurface,
  selectActiveRightPanel,
  selectThreadRightPanelState,
  useRightPanelStore,
  withoutCodingSurfaces,
} from "./rightPanelStore";
import { selectThreadTerminalUiState, useTerminalUiStateStore } from "./terminalUiStateStore";

const ref = scopeThreadRef(EnvironmentId.make("env-1"), ThreadId.make("assistant"));

const panel = () => selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, ref);
const terminalOpen = () =>
  selectThreadTerminalUiState(useTerminalUiStateStore.getState().terminalUiStateByThreadKey, ref)
    .terminalOpen;

beforeEach(() => {
  useAssistantCodingToolsStore.setState({ enabled: {} });
  useRightPanelStore.setState({ byThreadKey: {} });
  useTerminalUiStateStore.setState({ terminalUiStateByThreadKey: {} });
});

describe("setShowCodingTools", () => {
  it("closes the terminal drawer and a panel left with only coding tabs, and keeps the tabs", () => {
    setShowCodingTools(ref, true);
    useTerminalUiStateStore.getState().setTerminalOpen(ref, true);
    useRightPanelStore.getState().open(ref, "diff");
    useRightPanelStore.getState().setMaximized(ref, true);

    setShowCodingTools(ref, false);
    expect(terminalOpen()).toBe(false);
    expect(panel()).toMatchObject({ isOpen: false, surfaces: [{ kind: "diff" }] });
    expect(panel().maximized).toBeUndefined();
  });

  it("moves an open coding tab to the files next to it", () => {
    setShowCodingTools(ref, true);
    useRightPanelStore.getState().open(ref, "files");
    useRightPanelStore.getState().open(ref, "device");

    setShowCodingTools(ref, false);
    expect(selectActiveRightPanel(useRightPanelStore.getState().byThreadKey, ref)).toBe("files");
  });
});

it("leaves the permission mode picked for an assistant alone", () => {
  useComposerDraftStore.getState().setRuntimeMode(ref, "approval-required");
  const drafts = useComposerDraftStore.getState();

  for (const show of [true, false]) {
    setShowCodingTools(ref, show);
    expect(useComposerDraftStore.getState()).toBe(drafts);
  }
  expect(drafts.getComposerDraft(ref)?.runtimeMode).toBe("approval-required");
});

describe("a panel with its coding tabs hidden", () => {
  it("keeps the assistant's details in front, and one toggle closes and reopens them", () => {
    setShowCodingTools(ref, true);
    const { open, setMaximized, toggleAssistantDetailsSurface } = useRightPanelStore.getState();
    open(ref, "diff");
    toggleAssistantDetailsSurface(ref);
    setMaximized(ref, true);

    setShowCodingTools(ref, false);
    expect(withoutCodingSurfaces(panel())).toMatchObject({
      isOpen: true,
      activeSurfaceId: "assistant-details",
      surfaces: [{ kind: "assistant-details" }],
    });

    toggleAssistantDetailsSurface(ref);
    expect(panel().isOpen).toBe(false);
    expect(panel().maximized).toBeUndefined();
    toggleAssistantDetailsSurface(ref);
    expect(selectActiveRightPanel(useRightPanelStore.getState().byThreadKey, ref)).toBe(
      "assistant-details",
    );
  });

  it("draws nothing for a stored diff, and opens on the launcher when asked", () => {
    useRightPanelStore.getState().open(ref, "diff");
    expect(withoutCodingSurfaces(panel())).toMatchObject({ isOpen: false, surfaces: [] });

    useRightPanelStore.getState().toggleVisibility(ref, isCodingSurface);
    expect(withoutCodingSurfaces(panel())).toMatchObject({
      isOpen: true,
      activeSurfaceId: null,
      surfaces: [],
    });
  });
});
