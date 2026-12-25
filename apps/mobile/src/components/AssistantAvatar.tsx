import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ReactNode } from "react";
import { View } from "react-native";

import { cn } from "../lib/cn";
import { SkipMark } from "./SkipMark";
import { SymbolView } from "./ui/AppSymbol";

export type AssistantAvatarProps =
  | {
      /** Whose cover to draw. */
      readonly threadRef: ScopedThreadRef;
      /** `row` is a list row's 40pt tile, `panel` the details screen's 120pt one. */
      readonly size: "row" | "panel";
      readonly children?: undefined;
    }
  | {
      readonly threadRef?: undefined;
      readonly size?: undefined;
      readonly children?: ReactNode;
    };

/** An assistant's picture. The name always stands beside it, so it is decorative. */
export function AssistantAvatar(props: AssistantAvatarProps) {
  if (props.size !== undefined) {
    return (
      <View
        nativeID={`assistant-avatar-${props.size}-${props.threadRef.threadId}`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={cn(
          "shrink-0 items-center justify-center overflow-hidden border-continuous bg-subtle-strong",
          props.size === "row" ? "size-10 rounded-xl" : "size-30 rounded-2xl",
        )}
      >
        <SymbolView
          name="briefcase"
          size={props.size === "row" ? 18 : 44}
          tintColorClassName="accent-icon"
          type="monochrome"
        />
      </View>
    );
  }
  return (
    <View
      accessible={false}
      className="size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-subtle"
    >
      {props.children ?? <SkipMark size={16} colorClassName="accent-icon-muted" />}
    </View>
  );
}
