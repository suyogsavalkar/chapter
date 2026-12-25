import { assistantCoverPaint } from "@t3tools/client-runtime/assistant-cover";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import { useState, useSyncExternalStore } from "react";

import {
  assistantCoverArtKey,
  readAssistantCoverArt,
  subscribeAssistantCoverArt,
} from "../../lib/assistantCoverArt";
import { cn } from "../../lib/utils";

/**
 * An assistant's cover, square and `size` CSS pixels wide. Pass `resolveAssistantCover(thread)` and
 * the thread's title. It is decorative beside the assistant's name; give it an `alt` anywhere else.
 */
export function AssistantCoverAvatar(props: {
  readonly cover: AssistantCover;
  readonly name: string;
  readonly size: number;
  readonly alt?: string;
  readonly className?: string;
}) {
  const key = assistantCoverArtKey({
    cover: props.cover,
    name: props.name,
    size: props.size,
    pixelRatio: window.devicePixelRatio,
  });
  const url = useSyncExternalStore(
    (listener) => subscribeAssistantCoverArt(key, listener),
    () => readAssistantCoverArt(key),
  );
  // The last image stays up while a changed cover is drawn, so the editor's preview never blinks.
  const [lastUrl, setLastUrl] = useState(url);
  if (url !== null && url !== lastUrl) setLastUrl(url);
  const src = url ?? lastUrl;
  return (
    <span
      className={cn(
        "inline-block shrink-0 overflow-hidden forced-color-adjust-none",
        props.className,
      )}
      style={{
        width: props.size,
        height: props.size,
        borderRadius: props.size * 0.14,
        backgroundColor: assistantCoverPaint(props.cover.background).fill,
      }}
    >
      {src === null ? null : (
        <img src={src} alt={props.alt ?? ""} draggable={false} className="block size-full" />
      )}
    </span>
  );
}
