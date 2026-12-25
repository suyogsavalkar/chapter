import { graphemeCutIndex } from "@t3tools/shared/String";

// With a title menu UIKit moves the whole trailing group into More before it
// truncates either label. It sizes each label by its first line, but exposes
// the remaining text to accessibility too.
function menuLine(text: string, width: number, fontSize: number) {
  let remaining = width / fontSize;
  const characters: string[] = [];
  let cut = 0;
  for (const character of text) {
    characters.push(character);
    remaining -= /[il .·-]/u.test(character) ? 0.32 : /[a-z0-9]/u.test(character) ? 0.6 : 1;
    if (remaining >= 1) cut = characters.length;
    if (remaining < 0) {
      const end = graphemeCutIndex(characters, cut);
      const prefix = characters.slice(0, end).join("").trimEnd();
      return `${prefix}…\n${text.slice(prefix.length)}`;
    }
  }
  return text;
}

const MENU_CHEVRON_WIDTH = 26;

function menuTitleWidth(paneWidth: number, buttonCount: number) {
  // Bar margins, back button, gaps and the shared glass button group.
  return Math.max(64, paneWidth - 32 - 44 - 24 - 56 * buttonCount);
}

/** The width a custom title view may take before UIKit moves the trailing group into More. */
export function iosThreadMenuTitleViewWidth(paneWidth: number, buttonCount: number) {
  return menuTitleWidth(paneWidth, buttonCount) - MENU_CHEVRON_WIDTH;
}

export function iosThreadMenuTitle(
  title: string,
  subtitle: string,
  paneWidth: number,
  buttonCount: number,
) {
  const width = menuTitleWidth(paneWidth, buttonCount);
  return {
    title: menuLine(title, width - MENU_CHEVRON_WIDTH, 18),
    subtitle: menuLine(subtitle, width, 12),
  };
}
