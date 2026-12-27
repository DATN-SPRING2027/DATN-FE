import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import MeetingReactions, { MeetingReactionOverlay } from "./MeetingReactions";

function setup(disabled = false, onReact = vi.fn().mockResolvedValue(true)) {
  return {
    onReact,
    ...render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingReactions disabled={disabled} onReact={onReact} />
        <button>Outside</button>
      </NextIntlClientProvider>,
    ),
  };
}

describe("meeting reaction picker with real library images", () => {
  it("renders six actual library images, supports arrow keys, and restores focus after sending", async () => {
    const { onReact } = setup();
    const trigger = screen.getByRole("button", { name: "Send a reaction" });
    expect(trigger.querySelector("img")?.getAttribute("src")).toMatch(
      /emoji-datasource-google.*1f60a\.png/,
    );
    fireEvent.click(trigger);
    const popup = screen.getByRole("dialog", { name: "Send a reaction" });
    const choices = within(popup).getAllByRole("button");
    expect(choices).toHaveLength(6);
    await waitFor(() => {
      for (const choice of choices) {
        const image = choice.querySelector("img");
        expect(image).not.toBeNull();
        expect(image?.getAttribute("src")).toMatch(
          /emoji-datasource-google.*\.png/,
        );
        expect(choice.querySelector("svg")).toBeNull();
      }
    });
    expect(choices[0]).toHaveFocus();
    fireEvent.keyDown(choices[0], { key: "ArrowDown" });
    expect(choices[3]).toHaveFocus();
    fireEvent.keyDown(choices[3], { key: "End" });
    expect(choices[5]).toHaveFocus();
    await act(async () => fireEvent.click(choices[5]));
    expect(onReact).toHaveBeenCalledWith("party");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("dismisses with Escape, an outside click, and keyboard focus leaving", () => {
    setup();
    const trigger = screen.getByRole("button", { name: "Send a reaction" });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(trigger);
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("prevents disconnected sends and reports a rejected send", async () => {
    const { unmount } = setup(true);
    expect(
      screen.getByRole("button", { name: "Send a reaction" }),
    ).toBeDisabled();
    unmount();
    setup(false, vi.fn().mockResolvedValue(false));
    fireEvent.click(screen.getByRole("button", { name: "Send a reaction" }));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Applause" })),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Wait a moment");
  });

  it("shows an ephemeral library emoji beside the sender's actual name", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingReactionOverlay
          reactions={[
            {
              id: "one",
              reaction: "laugh",
              senderIdentity: "member",
              senderName: "Member name",
              receivedAt: Date.now(),
            },
          ]}
        />
      </NextIntlClientProvider>,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Member name");
    expect(status).toHaveTextContent("Laugh");
    await waitFor(() => {
      expect(status.querySelector("img")?.getAttribute("src")).toMatch(
        /emoji-datasource-google.*1f602\.png/,
      );
    });
  });
});
