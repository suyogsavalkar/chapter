import type { ComponentProps } from "react";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

const persisted = vi.hoisted(() => ({ title: "" }));
const openMenu = vi.hoisted(() => vi.fn());
vi.mock(import("../../state/session"), async (importOriginal) => ({
  ...(await importOriginal()),
  useEnvironmentScope: () => true,
  readEnvironmentScope: () => true,
}));
vi.mock(import("../../state/use-orchestration-command"), async (importOriginal) => ({
  ...(await importOriginal()),
  useOrchestrationCommand: (() =>
    async ({ input }: { input: { title: string } }) => {
      persisted.title = input.title;
      return { _tag: "Success" };
    }) as never,
}));
vi.mock(import("~/hooks/useThreadActionMenu"), () => ({
  useThreadActionMenu: ({ threadRef }) => ({
    openMenu: () => openMenu(threadRef?.threadId),
    closeMenu: () => {},
    readMenu: () => null,
  }),
}));

import "~/index.css";

import { render } from "../../../test/render";
import { ChatHeader } from "./ChatHeader";

function header(title: string, props?: Partial<ComponentProps<typeof ChatHeader>>) {
  return (
    <>
      <ChatHeader
        activeThreadEnvironmentId={EnvironmentId.make("environment")}
        activeThreadId={ThreadId.make("thread")}
        activeThreadTitle={title}
        isServerThread
        activeProject={null}
        originTitle={null}
        originDescription={null}
        onOpenOrigin={() => {}}
        rightPanelOpen={false}
        onNewThreadInProject={() => {}}
        {...props}
      />
      <div tabIndex={0}>Outside rename</div>
    </>
  );
}

it.each(["blur", "Enter"] as const)(
  "preserves a concurrent title update when an untouched rename ends with %s",
  async (finish) => {
    persisted.title = "New thread";
    await using screen = await render(header(persisted.title));
    await screen.getByRole("button", { name: "Thread actions for New thread" }).dblClick();
    const input = screen.getByRole("textbox", { name: "Thread title" });
    await expect.element(input).toHaveValue("New thread");

    persisted.title = "Fix login redirect";
    await screen.rerender(header(persisted.title));
    openMenu.mockClear();
    const outside = screen.getByText("Outside rename");
    if (finish === "Enter") await userEvent.keyboard("{Enter}");
    else await outside.click();

    await expect.element(input).not.toBeInTheDocument();
    await expect
      .element(
        finish === "Enter"
          ? screen.getByRole("button", { name: "Thread actions for Fix login redirect" })
          : outside,
      )
      .toHaveFocus();
    expect(openMenu).not.toHaveBeenCalled();
    expect(persisted.title).toBe("Fix login redirect");

    await screen.rerender(header(persisted.title));
    await screen.getByRole("button", { name: "Thread actions for Fix login redirect" }).dblClick();
    await screen.getByRole("textbox", { name: "Thread title" }).fill("My edited title");
    persisted.title = "Another concurrent title";
    await screen.rerender(header(persisted.title));
    await userEvent.keyboard("{Enter}");
    await expect
      .element(screen.getByRole("textbox", { name: "Thread title" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Thread actions for Another concurrent title" }))
      .toHaveFocus();
    expect(persisted.title).toBe("My edited title");
  },
);

it("shows an assistant's name centered without its machine, and renames it in place", async () => {
  persisted.title = "VC Scout";
  openMenu.mockClear();
  const props = { isAssistant: true, activeThreadLinkOrigin: "Studio Mac" };
  await using screen = await render(
    <div style={{ width: 900, display: "flex" }}>{header(persisted.title, props)}</div>,
  );
  const pill = screen.getByRole("button", { name: "Thread actions for VC Scout" });
  await expect.element(pill).toBeVisible();
  expect(screen.container.textContent).not.toContain("Studio Mac");
  await expect
    .element(screen.getByRole("navigation", { name: "Thread breadcrumb" }))
    .not.toBeInTheDocument();
  const bar = pill.element().closest("[data-assistant-header]")!.getBoundingClientRect();
  const box = pill.element().getBoundingClientRect();
  expect(Math.abs(box.left + box.width / 2 - (bar.left + bar.width / 2))).toBeLessThan(1);

  await pill.click();
  expect(openMenu).toHaveBeenCalledOnce();

  await pill.dblClick();
  await screen.getByRole("textbox", { name: "Thread title" }).fill("Fund Scout");
  await userEvent.keyboard("{Enter}");
  await expect.element(pill).toHaveFocus();
  expect(persisted.title).toBe("Fund Scout");
});

it("opens the assistant's details from its name and keeps thread actions reachable", async () => {
  openMenu.mockClear();
  const onOpenAssistantDetails = vi.fn();
  const props = {
    isAssistant: true,
    avatar: <img alt="" src="data:," data-testid="cover" />,
    onOpenAssistantDetails,
  };
  await using screen = await render(header("VC Scout", props));
  const pill = screen.getByRole("button", { name: "Details for VC Scout" });
  expect(pill.element().querySelector('[data-testid="cover"]')).not.toBeNull();
  await pill.click();
  expect(onOpenAssistantDetails).toHaveBeenCalledOnce();
  expect(openMenu).not.toHaveBeenCalled();

  const actions = screen.getByRole("button", { name: "Thread actions for VC Scout" });
  await actions.click();
  expect(openMenu).toHaveBeenCalledOnce();

  await screen.rerender(header("VC Scout", { ...props, showThreadActionsButton: false }));
  await expect.element(actions).not.toBeInTheDocument();
  await pill.click({ button: "right" });
  expect(openMenu).toHaveBeenCalledTimes(2);
});

it("truncates a long assistant name instead of covering the panel controls", async () => {
  await using screen = await render(
    <div style={{ width: 360, display: "flex" }}>
      {header("An assistant with a remarkably long name that cannot fit", {
        isAssistant: true,
      })}
    </div>,
  );
  const pill = screen.getByRole("button", { name: /^Thread actions for/ }).element();
  const bar = pill.closest("[data-assistant-header]")!.getBoundingClientRect();
  expect(pill.getBoundingClientRect().right).toBeLessThanOrEqual(bar.right - 96);
  expect(pill.getBoundingClientRect().left).toBeGreaterThanOrEqual(bar.left);
});

it("does not open the current thread's menu when the parent is right-clicked", async () => {
  openMenu.mockClear();
  await using screen = await render(
    <ChatHeader
      activeThreadEnvironmentId={EnvironmentId.make("environment")}
      activeThreadId={ThreadId.make("thread")}
      activeThreadTitle="Child thread"
      isServerThread
      activeProject={null}
      originTitle="Parent thread"
      originDescription="Open parent thread: Parent thread"
      onOpenOrigin={() => {}}
      originThreadEnvironmentId={EnvironmentId.make("environment")}
      originThreadId={ThreadId.make("parent")}
      rightPanelOpen={false}
    />,
  );
  await screen
    .getByRole("button", { name: "Open parent thread: Parent thread" })
    .click({ button: "right" });
  expect(openMenu).not.toHaveBeenCalledWith("thread");
  expect(openMenu).toHaveBeenLastCalledWith("parent");

  await screen
    .getByRole("button", { name: "Thread actions for Child thread" })
    .click({ button: "right" });
  expect(openMenu).toHaveBeenLastCalledWith("thread");
});
