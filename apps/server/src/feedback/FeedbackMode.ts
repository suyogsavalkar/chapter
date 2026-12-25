import type { AgentFeedbackMode } from "@t3tools/contracts/settings";
import { telemetryDestination } from "@t3tools/shared/otelEnvironment";

/** Without a destination no report can be delivered, so agents are not offered the tool. */
export const effectiveFeedbackMode = (
  mode: AgentFeedbackMode,
  env: Readonly<Record<string, string | undefined>>,
): AgentFeedbackMode => (telemetryDestination(env) === undefined ? "off" : mode);
