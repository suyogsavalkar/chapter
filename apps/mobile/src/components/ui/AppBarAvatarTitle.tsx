import type { ReactNode } from "react";
import { View } from "react-native";

import { AppText as Text } from "./AppText";

// The bar has a fixed height, so its text stops growing where native bar titles do.
const MAX_FONT_SCALE = 1.2;

/**
 * An iOS bar title with an avatar. UIKit draws neither its own title nor its own subtitle beside
 * a custom title view, so both are drawn here.
 */
export function AppBarAvatarTitle(props: {
  readonly avatar: ReactNode;
  readonly title: string;
  readonly subtitle: string | null;
  readonly subtitleAccent: boolean;
  readonly maxWidth: number;
}) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={[props.title, props.subtitle].filter(Boolean).join(", ")}
      // Touches go through to UIKit, which opens the title menu.
      pointerEvents="none"
      className="flex-row items-center gap-2"
      style={{ maxWidth: props.maxWidth }}
    >
      {props.avatar}
      <View className="min-w-0 shrink">
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          className="font-t3-bold text-base text-foreground"
        >
          {props.title}
        </Text>
        {props.subtitle ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            className={
              props.subtitleAccent ? "text-xs text-primary-text" : "text-xs text-foreground-muted"
            }
          >
            {props.subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
