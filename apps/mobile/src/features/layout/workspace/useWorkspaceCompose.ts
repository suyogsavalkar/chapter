import { useGT } from "gt-react-native";

import { useAdaptiveWorkspaceLayout } from "../adaptive-workspace-context";
import { useWorkspaceTabControls } from "./WorkspaceTabsContext";

/** The workspace's + button. Threads start from the thread list's options. */
export function useWorkspaceCompose() {
  const gt = useGT();
  const workspace = useWorkspaceTabControls();
  const { startNewAssistant } = useAdaptiveWorkspaceLayout();
  if (!workspace) return null;
  return { label: gt`New assistant`, onPress: startNewAssistant } as const;
}
