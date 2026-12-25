import {
  createFileRoute,
  redirect,
  useCanGoBack,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as Schema from "effect/Schema";
import * as Option from "effect/Option";

import { NoProjectsHero } from "../components/NoProjectsHero";
import { DesktopSignInStep } from "../components/onboarding/DesktopSignInStep";
import { FirstRunSetup } from "../components/onboarding/FirstRunSetup";
import { WelcomePage } from "../components/onboarding/WelcomePage";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useScratchProject } from "../hooks/useScratchProject";
import { useClientSettings, useClientSettingsHydrationStatus } from "../hooks/useSettings";
import { isUsedWorkspace } from "../onboarding/firstRun.logic";
import { readProjects, readThreadShells } from "../state/entities";
import {
  useEnvironmentCatalogReady,
  useEnvironmentIdentities,
  usePrimaryEnvironmentId,
} from "../state/environments";
import { buildThreadRouteParams } from "../threadRoutes";

const decodeEnvironmentId = Schema.decodeOption(EnvironmentId);
const decodeProviderInstanceId = Schema.decodeUnknownOption(ProviderInstanceId);

export const Route = createFileRoute("/welcome")({
  beforeLoad: ({ context }) => {
    const { authGateState } = context;
    if (authGateState.status !== "authenticated" && authGateState.status !== "hosted-static") {
      throw redirect({ to: "/pair", replace: true });
    }
  },
  // `setup` names an agent to start setting up, as a chat banner's Set up button asks.
  validateSearch: (raw: Record<string, unknown>): { setup?: ProviderInstanceId | undefined } => ({
    setup: Option.getOrUndefined(decodeProviderInstanceId(raw.setup)),
  }),
  component: WelcomeRouteView,
});

function WelcomeRouteView() {
  const navigate = useNavigate();
  const router = useRouter();
  // False after a browser sign-in returns here: the entry before it is the sign-in site.
  const canGoBack = useCanGoBack();
  const hash = useLocation({ select: (location) => location.hash });
  const { setup: setupInstanceId } = Route.useSearch();
  const reviewProjects = hash.startsWith("projects:");
  const resumeAgents = hash.startsWith("agents:");
  // Sign-in and project import shortcuts carry the computer they were opened for.
  const resumeEnvironmentId =
    resumeAgents || reviewProjects
      ? Option.getOrUndefined(decodeEnvironmentId(hash.slice(hash.indexOf(":") + 1)))
      : undefined;
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const environments = useEnvironmentIdentities();
  const isReady = useEnvironmentCatalogReady();
  // Trust the id only once the catalog has it.
  const waitingForCatalog =
    !isReady && (resumeEnvironmentId !== undefined || primaryEnvironmentId === null);
  const resumeKnown =
    resumeEnvironmentId !== undefined &&
    environments.some((environment) => environment.environmentId === resumeEnvironmentId);
  // An import shortcut must never silently switch to a different computer.
  const environmentId =
    (resumeKnown ? resumeEnvironmentId : undefined) ??
    (reviewProjects ? null : primaryEnvironmentId);
  // A Set up asked for one computer never starts on another.
  const setupForEnvironment = resumeAgents && !resumeKnown ? undefined : setupInstanceId;
  // The root can remount this pending outlet after navigation; do not reopen setup.
  const isWelcomeRoute = useLocation({ select: ({ pathname }) => /^\/welcome\/?$/.test(pathname) });
  const [dismissed, setDismissed] = useState(false);
  const openNewThread = useNewThreadHandler();
  const { scratchEnvironmentId, openScratchProject } = useScratchProject();
  const settingsStatus = useClientSettingsHydrationStatus();
  const onboardingDone = useClientSettings((settings) => settings.onboardingCompletedAt) !== null;
  // Decided once: finishing the steps marks setup done, and must not swap in the Welcome page.
  const [firstRun, setFirstRun] = useState<boolean | null>(null);
  if (firstRun === null && settingsStatus !== "pending") {
    // An existing user stays unmarked while one of their computers is offline.
    const isExistingUser = isUsedWorkspace({
      projectCount: readProjects().length,
      threadCount: readThreadShells().length,
    });
    setFirstRun(settingsStatus === "ready" && !onboardingDone && !isExistingUser);
  }
  if (waitingForCatalog || firstRun === null) return null;
  // Setup is over and the next page is on its way.
  if (!isWelcomeRoute || dismissed) return null;
  if (environmentId === null) return <NoProjectsHero />;
  // A sign-in returns here with `agents:`, so only the import and Set up shortcuts leave the steps.
  if (firstRun && !reviewProjects && setupInstanceId === undefined) {
    const isStillHere = () => /^\/welcome\/?$/.test(router.state.location.pathname);
    const goHome = () => navigate({ to: "/", replace: true });
    return (
      <DesktopSignInStep enabled={!resumeAgents}>
        <FirstRunSetup
          key={environmentId}
          environmentId={environmentId}
          onOpenAssistant={async (threadRef) => {
            if (!isStillHere()) return;
            setDismissed(true);
            await navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(threadRef),
              replace: true,
            });
          }}
          onSkip={async () => {
            if (!isStillHere()) return;
            setDismissed(true);
            const target = scratchEnvironmentId(environmentId);
            const project = target === null ? null : await openScratchProject(target);
            if (project === null) return goHome();
            await openNewThread(scopeProjectRef(project.environmentId, project.id), {
              replace: true,
            }).catch(goHome);
          }}
        />
      </DesktopSignInStep>
    );
  }
  return (
    // Plain first-run setup only: a shortcut into one part of setup goes straight there.
    <DesktopSignInStep enabled={!reviewProjects && !resumeAgents && setupInstanceId === undefined}>
      <WelcomePage
        key={environmentId}
        environmentId={environmentId}
        reviewProjects={reviewProjects}
        setupInstanceId={setupForEnvironment}
        onCancel={
          reviewProjects
            ? () => void navigate({ to: "/settings/projects", replace: true })
            : resumeAgents && canGoBack
              ? () => router.history.back()
              : undefined
        }
        onDone={async (projectRef) => {
          setDismissed(true);
          if (projectRef !== undefined) {
            await openNewThread(projectRef, { replace: true }).catch(() =>
              navigate({ to: "/", replace: true }),
            );
            return;
          }
          await navigate({ to: "/", replace: true });
        }}
      />
    </DesktopSignInStep>
  );
}
