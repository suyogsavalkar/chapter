import { SKIP_MARK_PATH, SKIP_MARK_VIEW_BOX } from "@t3tools/client-runtime/skip-mark";
import type { SVGProps } from "react";

export function SkipMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox={SKIP_MARK_VIEW_BOX} xmlns="http://www.w3.org/2000/svg">
      <path d={SKIP_MARK_PATH} fill="currentColor" />
    </svg>
  );
}
