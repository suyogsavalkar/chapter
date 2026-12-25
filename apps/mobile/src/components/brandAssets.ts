import Constants from "expo-constants";

export const SKIP_LOGO_SOURCE = require("../../../../assets/skip/skip-logo.png");

const appVariant = Constants.expoConfig?.extra?.appVariant;

export const CHAPTER_BRAND_MARK_SOURCE =
  appVariant === "development"
    ? require("../../../../assets/dev/blueprint-web-apple-touch-180.png")
    : appVariant === "preview"
      ? require("../../../../assets/nightly/nightly-web-apple-touch-180.png")
      : require("../../../../assets/prod/chapter-web-apple-touch-180.png");
