import Constants from "expo-constants";
import { Observe } from "expo-observe";

// `index.ts` imports expo-observe, which installs its global JS error handler; reports leave only
// for this endpoint.
const crashReportsUrl: unknown = Constants.expoConfig?.extra?.observability?.crashReportsUrl;
const appVariant: unknown = Constants.expoConfig?.extra?.appVariant;

export const crashReportingAvailable =
  typeof crashReportsUrl === "string" && crashReportsUrl.trim() !== "";

interface PromiseRejectionTracker {
  readonly enablePromiseRejectionTracker?: (options: {
    readonly allRejections: boolean;
    readonly onUnhandled: (id: number, rejection: unknown) => void;
  }) => void;
}

// React Native tracks unhandled rejections only in development, for LogBox; Observe has no hook.
if (!__DEV__) {
  const hermes: PromiseRejectionTracker | undefined = Reflect.get(globalThis, "HermesInternal");
  hermes?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id, rejection) => Observe.reportError(rejection),
  });
}

let latestConfiguration = 0;

// While sending is off, a dispatch pass drops what it finds, so one runs before turning it back on.
// Best effort: Observe skips the pass while it is backing off from a failed send.
export async function setCrashReportsEnabled(enabled: boolean) {
  const configuration = ++latestConfiguration;
  const dispatchingEnabled = crashReportingAvailable && enabled;
  if (dispatchingEnabled) {
    configureDispatch(false);
    await Observe.dispatchEvents();
    if (configuration !== latestConfiguration) return;
  }
  configureDispatch(dispatchingEnabled);
}

function configureDispatch(dispatchingEnabled: boolean) {
  Observe.configure({
    dispatchingEnabled,
    ...(typeof appVariant === "string" ? { environment: appVariant } : {}),
  });
}

// Until preferences resolve, native dispatch leaves queued reports untouched. An explicit
// opt-out discards them, so don't configure it while restoring a previous opt-in.
if (!crashReportingAvailable) {
  configureDispatch(false);
} else {
  void import("../../persistence/imperative")
    .then(({ loadPreferences }) => loadPreferences())
    .then((preferences) => {
      if (latestConfiguration === 0) configureDispatch(preferences.crashReportsEnabled === true);
    })
    .catch((error: unknown) => {
      console.warn("[observe] could not restore the crash report setting", error);
    });
}
