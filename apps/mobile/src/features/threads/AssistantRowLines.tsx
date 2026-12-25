import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ReactNode } from "react";
import { View } from "react-native";

import { AssistantAvatar } from "../../components/AssistantAvatar";

/** An assistant's card: its picture, its name, and one line for what it is doing or last said. */
export function AssistantRowLines(props: {
  readonly threadRef: ScopedThreadRef;
  readonly title: ReactNode;
  /** Icons and the time, at the end of the name's line. */
  readonly topTrailing: ReactNode;
  readonly summary: ReactNode;
  readonly summaryTrailing: ReactNode;
  readonly unread: boolean;
  readonly belowTitle: ReactNode;
  readonly metrics: { readonly titleLineHeight: number; readonly metadataLineHeight: number };
}) {
  const { metrics } = props;
  return (
    <View className="flex-row items-center gap-3">
      <AssistantAvatar threadRef={props.threadRef} size="row" />
      <View className="min-w-0 flex-1">
        <View
          className="flex-row items-center gap-2"
          style={{ minHeight: metrics.titleLineHeight }}
        >
          <View className="min-w-12 flex-1">{props.title}</View>
          <View className="shrink-0 flex-row items-center gap-1.5">{props.topTrailing}</View>
        </View>
        {props.belowTitle ? <View className="mt-1">{props.belowTitle}</View> : null}
        <View
          className="mt-0.5 flex-row items-center gap-2"
          style={{ minHeight: metrics.metadataLineHeight }}
        >
          <View className="min-w-0 flex-1 flex-row items-center">{props.summary}</View>
          {props.summaryTrailing}
          {props.unread ? <View className="size-2 shrink-0 rounded-full bg-primary" /> : null}
        </View>
      </View>
    </View>
  );
}
