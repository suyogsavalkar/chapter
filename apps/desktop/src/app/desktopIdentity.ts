import { APP_DEV_SCHEME, APP_ID, APP_SCHEME } from "@t3tools/shared/appIdentity";

/**
 * Names the operating system keys on. The app, the dev launcher and the installer build all read
 * them here: an installer that disagrees with the running app splits its taskbar icon, links and
 * portal permissions.
 */
export const DESKTOP_APP_NAME = "Chapter";

export const DESKTOP_APP_ID = APP_ID;
export const DESKTOP_DEV_APP_ID = `${APP_ID}.dev`;

export const DESKTOP_SCHEME = APP_SCHEME;
export const DESKTOP_DEV_SCHEME = APP_DEV_SCHEME;

/** Also the prefix of the D-Bus names the Linux capture integrations accept. */
export const LINUX_APP_ID = "com.suyogsavalkar.Chapter";
export const LINUX_DEV_APP_ID = `${LINUX_APP_ID}.Development`;

/**
 * Directory name in the OS's per-app locations (Electron profile, data, records). It is the app ID
 * because plain "chapter" can already belong to an unrelated earlier app's profile.
 */
export const DESKTOP_DATA_DIRNAME = DESKTOP_APP_ID;
export const DESKTOP_DEV_DATA_DIRNAME = DESKTOP_DEV_APP_ID;

/** Installed executable, Linux package and .desktop entry. */
export const DESKTOP_EXECUTABLE_NAME = "chapter";

/** The shell command that runs the app's bundled CLI. T3 Code's command is `t3`. */
export const DESKTOP_CLI_COMMAND = "chapter";

/** Where Chapter's desktop releases are published. */
export const RELEASE_REPOSITORY = { owner: "suyogsavalkar", repo: "chapter" } as const;
export const RELEASES_URL = `https://github.com/${RELEASE_REPOSITORY.owner}/${RELEASE_REPOSITORY.repo}/releases`;

/**
 * T3 Code's own releases would pass every other update check: Chapter keeps its version numbers,
 * and installing one replaces Chapter with T3 Code. Neither the build nor the updater accepts it.
 */
export const isUpstreamReleaseRepository = (feed: {
  readonly owner?: string | undefined;
  readonly repo?: string | undefined;
}): boolean =>
  feed.owner?.trim().toLowerCase() === "pingdotgg" && feed.repo?.trim().toLowerCase() === "t3code";
