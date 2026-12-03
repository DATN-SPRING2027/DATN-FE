import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MeetingControl from "./MeetingControl";

describe("meeting control semantics", () => {
  it("exposes a one-shot action as a plain button", () => {
    const onClick = vi.fn();
    render(
      <MeetingControl label="Leave" onClick={onClick}>
        Leave
      </MeetingControl>,
    );
    const button = screen.getByRole("button", { name: "Leave" });
    expect(button).not.toHaveAttribute("aria-pressed");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("announces an explicitly inactive toggle as not pressed", () => {
    render(
      <MeetingControl label="People" active={false} onClick={() => {}}>
        People
      </MeetingControl>,
    );
    expect(
      screen.getByRole("button", { name: "People", pressed: false }),
    ).toBeVisible();
  });

  it("keeps the media state distinct from its warning highlight", () => {
    render(
      <MeetingControl
        label="Turn on microphone"
        active
        pressed={false}
        onClick={() => {}}
      >
        Microphone
      </MeetingControl>,
    );
    expect(
      screen.getByRole("button", {
        name: "Turn on microphone",
        pressed: false,
      }),
    ).toBeVisible();
  });
});
