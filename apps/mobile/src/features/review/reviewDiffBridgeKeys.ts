import type { HighlightScheme } from "../../lib/highlights";

/**
 * A pull request's diff grows by a page at a time, so each hash carries on from the last one.
 * The hasher keeps that whole diff, so each mounted review owns its own.
 */
export function createReviewDiffHasher() {
  let last = { diff: "", hash: 5381 };
  return (diff: string | null | undefined): string => {
    if (!diff) {
      return "empty";
    }

    const grown = diff.startsWith(last.diff);
    let hash = grown ? last.hash : 5381;
    for (let index = grown ? last.diff.length : 0; index < diff.length; index += 1) {
      hash = (hash * 33) ^ diff.charCodeAt(index);
    }
    last = { diff, hash };

    return `${diff.length}:${(hash >>> 0).toString(36)}`;
  };
}

export function buildNativeReviewTokensResetKey(input: {
  readonly threadKey: string | null;
  readonly sectionId: string | null;
  readonly scheme: HighlightScheme;
  readonly diffHash: string;
  readonly fileCount: number;
  readonly rowCount: number;
}): string {
  return [
    input.threadKey ?? "none",
    input.sectionId ?? "none",
    input.scheme,
    input.diffHash,
    input.fileCount,
    input.rowCount,
  ].join(":");
}
