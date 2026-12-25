"use strict";

// Precede expo-widgets so its reverse-ordered mods create and wipe the target before assets are added.

const path = require("path");
const fs = require("fs");
const { withDangerousMod, withXcodeProject } = require("expo/config-plugins");
const { addWidgetAssetCatalog } = require("./lib/addWidgetAssetCatalog.cjs");

const TARGET_NAME = "ExpoWidgetsTarget";
const CATALOG_NAME = "Assets.xcassets";
const CATALOG_CONTENTS = JSON.stringify({ info: { author: "expo", version: 1 } }, null, 2) + "\n";
// Skip keeps its colors; SkipMark is the single-color version the widgets tint.
const IMAGE_SETS = [
  {
    name: "Skip",
    images: [
      { idiom: "universal", filename: "skip.png", scale: "1x" },
      { idiom: "universal", filename: "skip@2x.png", scale: "2x" },
      { idiom: "universal", filename: "skip@3x.png", scale: "3x" },
    ],
    properties: { "template-rendering-intent": "original" },
  },
  {
    name: "SkipMark",
    images: [{ idiom: "universal", filename: "skip-mark.svg" }],
    properties: {
      "preserves-vector-representation": true,
      "template-rendering-intent": "template",
    },
  },
];

function withAssetFiles(config) {
  return withDangerousMod(config, [
    "ios",
    (cfg) => {
      const sourceDir = path.join(cfg.modRequest.projectRoot, "assets", "widget");
      const catalogDir = path.join(cfg.modRequest.platformProjectRoot, TARGET_NAME, CATALOG_NAME);
      fs.mkdirSync(catalogDir, { recursive: true });
      fs.writeFileSync(path.join(catalogDir, "Contents.json"), CATALOG_CONTENTS);
      for (const { name, images, properties } of IMAGE_SETS) {
        const imageSetDir = path.join(catalogDir, `${name}.imageset`);
        fs.mkdirSync(imageSetDir, { recursive: true });
        fs.writeFileSync(
          path.join(imageSetDir, "Contents.json"),
          JSON.stringify({ images, info: { author: "expo", version: 1 }, properties }, null, 2) +
            "\n",
        );
        for (const { filename } of images) {
          fs.copyFileSync(path.join(sourceDir, filename), path.join(imageSetDir, filename));
        }
      }
      return cfg;
    },
  ]);
}

function withAssetWiring(config) {
  return withXcodeProject(config, (cfg) => {
    addWidgetAssetCatalog(cfg.modResults, { targetName: TARGET_NAME });
    return cfg;
  });
}

module.exports = function withWidgetLogoAsset(config) {
  return withAssetWiring(withAssetFiles(config));
};
