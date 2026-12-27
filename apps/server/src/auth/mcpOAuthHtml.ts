import { rawAsset } from "../rawAsset.ts";

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/gu,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!,
  );

const errorTemplate = rawAsset("auth/mcpOAuthError.raw.html");
const successTemplate = rawAsset("auth/mcpOAuthSuccess.raw.html");

export function renderErrorPage(description: string): string {
  return errorTemplate.replace("__description__", () => escapeHtml(description));
}

export function renderSuccessPage(server: string): string {
  return successTemplate.replace("__server__", () => escapeHtml(server));
}
