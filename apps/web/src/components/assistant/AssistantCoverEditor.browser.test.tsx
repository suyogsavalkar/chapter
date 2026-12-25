import {
  assistantCoverPaint,
  suggestAssistantCover,
} from "@t3tools/client-runtime/assistant-cover";
import type { AssistantCover } from "@t3tools/contracts/assistantCover";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { AssistantCoverEditor } from "./AssistantCoverEditor";

async function pixelAt(image: HTMLImageElement, x: number, y: number) {
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 100;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, 100, 100);
  return Array.from(context.getImageData(x, y, 1, 1).data.subarray(0, 3));
}

const near = (pixel: ReadonlyArray<number>, hex: string) =>
  [1, 3, 5].every(
    (start, channel) =>
      Math.abs(pixel[channel]! - Number.parseInt(hex.slice(start, start + 2), 16)) < 24,
  );

describe("AssistantCoverEditor", () => {
  it("draws each change and saves the draft", async () => {
    const onSave = vi.fn<(cover: AssistantCover) => void>();
    const cover = suggestAssistantCover("Daily Brief");
    await using screen = await render(
      <AssistantCoverEditor name="Daily Brief" cover={cover} onCancel={() => {}} onSave={onSave} />,
      // The editor links nowhere.
      { router: false },
    );
    const preview = screen.getByRole("img", { name: "Cover preview" });

    await userEvent.click(screen.getByRole("button", { name: "Professional" }));
    await userEvent.click(screen.getByRole("button", { name: "Copper" }));
    await userEvent.click(screen.getByRole("button", { name: "Headphones" }));
    await userEvent.click(screen.getByRole("button", { name: "Pine" }));
    await userEvent.fill(screen.getByRole("textbox", { name: "Cover title" }), " Brief ");

    // The corner shows the background; the top of the beanie shows its tint.
    await vi.waitFor(async () => {
      const image = preview.element() as HTMLImageElement;
      expect(near(await pixelAt(image, 1, 98), assistantCoverPaint("umber").fill)).toBe(true);
      const [red, green] = await pixelAt(image, 50, 38);
      expect(green!).toBeGreaterThan(red!);
    });

    await userEvent.click(screen.getByRole("button", { name: "Save cover" }));
    expect(onSave).toHaveBeenLastCalledWith({
      gear: "studio",
      hat: true,
      tone: "#4b8d77",
      background: "umber",
      style: cover.style,
      title: "Brief",
    });

    await userEvent.click(screen.getByRole("button", { name: "General default" }));
    await userEvent.click(screen.getByRole("button", { name: "Save cover" }));
    expect(onSave).toHaveBeenLastCalledWith(cover);
  });
});
