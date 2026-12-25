import { APP_SCHEME, APP_SCHEMES } from "@t3tools/shared/appIdentity";
import Constants from "expo-constants";

export function appScheme() {
  const scheme = Constants.expoConfig?.scheme;
  const schemes = Array.isArray(scheme) ? scheme : [scheme];
  return APP_SCHEMES.find((candidate) => schemes.includes(candidate)) ?? APP_SCHEME;
}
