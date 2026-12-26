/**
 * The line under an assistant's name on mobile. Its route joins a breadcrumb that starts with the
 * role, or a connection status in its place; only the status is worth a line there.
 */
export function assistantHeaderSubtitle(subtitle: string, roleLabel: string): string | null {
  const isBreadcrumb = subtitle === roleLabel || subtitle.startsWith(`${roleLabel} · `);
  return isBreadcrumb ? null : subtitle;
}
