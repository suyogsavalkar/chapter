import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { View } from "react-native";

import { cn } from "../lib/cn";
import { SymbolView } from "./ui/AppSymbol";

export interface AssistantAvatarProps {
  /** Whose cover to draw. */
  readonly threadRef: ScopedThreadRef;
  /** `row` is a list row's 40pt tile, `panel` the details screen's 120pt one. */
  readonly size: "row" | "panel";
}

/** An assistant's picture. The name always stands beside it, so it is decorative. */
export function AssistantAvatar({ threadRef, size }: AssistantAvatarProps) {
  return (
    <View
      nativeID={`assistant-avatar-${size}-${threadRef.threadId}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn(
        "shrink-0 items-center justify-center overflow-hidden border-continuous bg-subtle-strong",
        size === "row" ? "size-10 rounded-xl" : "size-30 rounded-2xl",
      )}
    >
      <SymbolView
        name="briefcase"
        size={size === "row" ? 18 : 44}
        tintColorClassName="accent-icon"
        type="monochrome"
      />
    </View>
  );
}
