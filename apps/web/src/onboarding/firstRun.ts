import { ensureClientSettingsHydrated, persistClientSettingsUpdate } from "../hooks/useSettings";
import { ensureLocalApi } from "../localApi";

export async function completeOnboarding(): Promise<void> {
  await ensureClientSettingsHydrated();
  const onboardingCompletedAt = new Date().toISOString();
  await persistClientSettingsUpdate((current) => ({ ...current, onboardingCompletedAt }));
}

/** Reads what is saved, since desktop windows do not hear about each other's settings. */
export async function isOnboardingComplete(): Promise<boolean> {
  const saved = await ensureLocalApi().persistence.getClientSettings();
  return saved != null && saved.onboardingCompletedAt !== null;
}
