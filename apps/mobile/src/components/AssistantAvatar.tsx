import type { ReactNode } from "react";
import { View } from "react-native";

import { SkipMark } from "./SkipMark";

/** The 24pt square that stands for an assistant beside its name. A cover replaces Skip's mark. */
export function AssistantAvatar(props: { readonly children?: ReactNode }) {
  return (
    <View
      accessible={false}
      className="size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-subtle"
    >
      {props.children ?? <SkipMark size={16} colorClassName="accent-icon-muted" />}
    </View>
  );
}
