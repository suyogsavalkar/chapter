import {
  assistantCoverLettering,
  assistantCoverPaint,
  COVER_ARTBOARD_SIZE,
  layoutCoverTitle,
  placeCoverSkip,
  UNTINTED_BEANIE_TONE,
} from "@t3tools/client-runtime/assistant-cover";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import { useFonts } from "expo-font";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import Svg, { Text as SvgText } from "react-native-svg";

import { COVER_FONTS, SPRITES } from "./coverAssets";
import { COVER_LETTERING_FONT_SIZE, measureCoverLettering } from "./coverLettering";

function CoverTitle(props: {
  readonly style: AssistantCover["style"];
  readonly text: string;
  readonly ink: string;
}) {
  const { family, width, height, descent } = measureCoverLettering(props.style, props.text);
  const { centers, scaleX, scaleY } = layoutCoverTitle(props.style, { width, height });
  return centers.map((center) => (
    <SvgText
      key={center}
      fill={props.ink}
      fontFamily={family}
      fontSize={COVER_LETTERING_FONT_SIZE}
      textAnchor="middle"
      transform={[scaleX, 0, 0, scaleY, COVER_ARTBOARD_SIZE / 2, center]}
      x={0}
      y={height / 2 - descent}
    >
      {props.text}
    </SvgText>
  ));
}

/**
 * An assistant's cover, square and `size` points wide. Pass `resolveAssistantCover(thread)` and the
 * thread's title. It is decorative beside the assistant's name; give it an `accessibilityLabel`
 * anywhere else.
 */
export function AssistantCoverAvatar(props: {
  readonly cover: AssistantCover;
  readonly name: string;
  readonly size: number;
  readonly accessibilityLabel?: string;
}) {
  const { cover, size } = props;
  // A title still shows in the system font when these cannot load.
  const [fontsLoaded, fontError] = useFonts(COVER_FONTS);
  const text = assistantCoverLettering(cover, props.name);
  const { fill, ink } = assistantCoverPaint(cover.background);
  const sprite = SPRITES[cover.gear];
  const { centerX, centerY, width, angle } = placeCoverSkip(cover);
  const scale = size / COVER_ARTBOARD_SIZE;
  const labelled = props.accessibilityLabel !== undefined;
  return (
    <View
      accessible={labelled}
      accessibilityRole={labelled ? "image" : undefined}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityElementsHidden={!labelled}
      importantForAccessibility={labelled ? "yes" : "no-hide-descendants"}
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.14,
        overflow: "hidden",
        backgroundColor: fill,
      }}
    >
      {text !== "" && (fontsLoaded || fontError !== null) ? (
        <Svg
          width={size}
          height={size}
          viewBox={`0 0 ${COVER_ARTBOARD_SIZE} ${COVER_ARTBOARD_SIZE}`}
          style={StyleSheet.absoluteFill}
        >
          <CoverTitle style={cover.style} text={text} ink={ink} />
        </Svg>
      ) : null}
      <View
        style={{
          position: "absolute",
          left: (centerX - width / 2) * scale,
          top: (centerY - width / 2) * scale,
          width: width * scale,
          height: width * scale,
          transform: [{ rotate: `${angle}rad` }],
        }}
      >
        <Image source={cover.hat ? sprite.hat : sprite.bare} style={StyleSheet.absoluteFill} />
        {cover.hat && cover.tone !== UNTINTED_BEANIE_TONE ? (
          <>
            <Image source={sprite.knit} tintColor={cover.tone} style={StyleSheet.absoluteFill} />
            <Image source={sprite.shade} style={StyleSheet.absoluteFill} />
          </>
        ) : null}
      </View>
    </View>
  );
}
