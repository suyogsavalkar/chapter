import { SKIP_MARK_PATH, SKIP_MARK_VIEW_BOX } from "@t3tools/client-runtime/skip-mark";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function SkipMark(props: {
  readonly size: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  return (
    <Svg accessible={false} height={props.size} width={props.size} viewBox={SKIP_MARK_VIEW_BOX}>
      <ThemedPath
        d={SKIP_MARK_PATH}
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
