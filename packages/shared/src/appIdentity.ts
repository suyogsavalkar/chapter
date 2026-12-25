/** Names that keep Chapter's data, services and links apart from the upstream application install on the same machine. */

export const APP_HOME_DIRNAME = ".chapter";
export const T3_CODE_HOME_DIRNAME = ".t3";
/** Homes that hold a real install's data. Dev tools never write to them. */
export const LIVE_HOME_DIRNAMES = [APP_HOME_DIRNAME, T3_CODE_HOME_DIRNAME] as const;
/** T3CODE_HOME is deliberately not read: an inherited one names the upstream application's database. */
export const APP_HOME_ENV = "CHAPTER_HOME";

/** The command installs put on PATH. A release archive's own executable is still named `t3`. */
export const APP_CLI_COMMAND = "chapter";

export const APP_SCHEME = "chapter";
export const APP_DEV_SCHEME = "chapter-dev";
export const APP_SCHEMES = [APP_SCHEME, APP_DEV_SCHEME, "chapter-preview"] as const;
/** Matches a `URL.protocol` on any app channel, such as `chapter-preview:`. */
export const APP_LINK_PROTOCOL = /^chapter(?:-[a-z]+)?:$/;

export const APP_ID = "com.suyogsavalkar.chapter";
