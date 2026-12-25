import type { ReactNode } from "react";

const focusOnMount = (heading: HTMLHeadingElement | null) => heading?.focus();

/** Takes focus when its step opens; the control that opened the step is gone by then. */
export function FirstRunHeading({ children }: { readonly children: ReactNode }) {
  return (
    <h1
      ref={focusOnMount}
      tabIndex={-1}
      className="text-2xl font-semibold tracking-tight text-foreground outline-none"
    >
      {children}
    </h1>
  );
}
