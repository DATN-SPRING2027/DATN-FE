import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import MeetingGrid, { useMeetingGrid } from "./MeetingGrid";
import MeetingVideoTile from "./MeetingVideoTile";
import { Track, type Participant } from "livekit-client";

let resize: ResizeObserverCallback;
const disconnect = vi.fn();

function Harness({
  count = 51,
  focused = false,
  presentation = false,
  onMembersVisibilityChange,
  realTiles = false,
}: {
  count?: number;
  focused?: boolean;
  presentation?: boolean;
  onMembersVisibilityChange?: (visible: boolean) => void;
  realTiles?: boolean;
}) {
  const model = useMeetingGrid(count, focused, presentation);
  const identities = Array.from(
    { length: count },
    (_, index) => `person-${index}`,
  );
  const participant = (identity: string) =>
    ({
      identity,
      name: identity === "presenter" ? "Presenter" : identity,
      attributes: {},
      getTrackPublication: () => undefined,
    }) as unknown as Participant;
  return (
    <MeetingGrid
      model={model}
      identities={identities.slice(model.start, model.end)}
      renderTile={(identity) =>
        realTiles ? (
          <MeetingVideoTile fill compact participant={participant(identity)} />
        ) : (
          <span>{identity}</span>
        )
      }
      focus={
        focused ? (
          realTiles ? (
            <MeetingVideoTile
              fill
              participant={participant("presenter")}
              source={Track.Source.ScreenShare}
            />
          ) : (
            <article>Shared screen</article>
          )
        ) : undefined
      }
      presentation={presentation}
      onMembersVisibilityChange={onMembersVisibilityChange}
    />
  );
}

function setup(
  count = 51,
  focused = false,
  presentation = false,
  onMembersVisibilityChange?: (visible: boolean) => void,
  realTiles = false,
) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Harness
        count={count}
        focused={focused}
        presentation={presentation}
        onMembersVisibilityChange={onMembersVisibilityChange}
        realTiles={realTiles}
      />
    </NextIntlClientProvider>,
  );
}

function measure(width: number, height: number) {
  act(() =>
    resize(
      [{ contentRect: { width, height } } as ResizeObserverEntry],
      {} as ResizeObserver,
    ),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("meeting stage pagination", () => {
  it("keeps a raised caption clear of the fullscreen control at the camera-strip height boundary", () => {
    const changed = vi.fn();
    setup(50, true, true, changed, true);
    measure(320, 200);
    fireEvent.click(
      screen.getByRole("button", { name: "Show participants (50)" }),
    );
    const presentation = document.querySelector(
      "[data-meeting-presentation]",
    ) as HTMLElement;
    expect(
      presentation.style.getPropertyValue("--meeting-presentation-caption-top"),
    ).toBe("0px");
    expect(
      screen.getByRole("button", { name: "View shared screen in fullscreen" }),
    ).toHaveClass("start-3", "bottom-3");
    expect(changed).toHaveBeenLastCalledWith(true);
  });
  it.each([140, 100])(
    "keeps the real sharer caption and member names usable in a 320×%i stage",
    (height) => {
      const changed = vi.fn();
      setup(50, true, true, changed, true);
      measure(320, height);
      fireEvent.click(
        screen.getByRole("button", { name: "Show participants (50)" }),
      );
      const presentation = document.querySelector(
        "[data-meeting-presentation]",
      ) as HTMLElement;
      const caption =
        screen.getByText("Presenter’s screen").parentElement!.parentElement!;
      expect(caption.style.bottom).toContain(
        "--meeting-presentation-caption-bottom",
      );
      expect(caption.style.top).toContain("--meeting-presentation-caption-top");
      expect(
        presentation.style.getPropertyValue(
          "--meeting-presentation-caption-padding-top",
        ),
      ).toBe("0px");
      expect(
        presentation.style.getPropertyValue(
          "--meeting-presentation-caption-padding-bottom",
        ),
      ).toBe("0px");
      const configuredTop = parseFloat(
        presentation.style.getPropertyValue(
          "--meeting-presentation-caption-top",
        ),
      );
      const captionTop = Number.isFinite(configuredTop)
        ? configuredTop
        : height -
          parseFloat(
            presentation.style.getPropertyValue(
              "--meeting-presentation-caption-bottom",
            ),
          ) -
          60;
      expect(captionTop).toBeGreaterThanOrEqual(0);
      expect(captionTop + 20).toBeLessThanOrEqual(height);
      // Caption occupies 20px; the member names and 44px controls must fit below it.
      const member = document.querySelector("[data-grid-tile]") as HTMLElement;
      expect(parseFloat(member.style.width)).toBeGreaterThanOrEqual(140);
      // Even with both status icons, spacing and padding, names retain useful width.
      expect(parseFloat(member.style.width) - 16 - 40 - 8).toBeGreaterThanOrEqual(100);
      expect(
        height - 12 - 44 - parseFloat(member.style.height),
      ).toBeGreaterThanOrEqual(captionTop + 20);
      expect(screen.getByText("person-0")).toBeVisible();
      expect(
        presentation.style.getPropertyValue(
          "--meeting-presentation-member-media-display",
        ),
      ).toBe("none");
      expect(changed).toHaveBeenLastCalledWith(false);
      expect(
        screen.getByRole("button", {
          name: "View shared screen in fullscreen",
        }),
      ).toHaveClass("start-3", "bottom-3");
      const dock = document.querySelector(
        "[data-presentation-members]",
      ) as HTMLElement;
      expect(320 - 12 - parseFloat(dock.style.width)).toBeGreaterThanOrEqual(
        12 + 44,
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Next participants" }),
      );
      expect(screen.getByText("person-1")).toBeVisible();
      fireEvent.click(
        screen.getByRole("button", { name: "Hide participants (50)" }),
      );
      expect(screen.queryByText("person-1")).not.toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", { name: "Show participants (50)" }),
      );
      measure(360, 600);
      expect(changed).toHaveBeenLastCalledWith(true);
      expect(
        presentation.style.getPropertyValue(
          "--meeting-presentation-member-media-display",
        ),
      ).toBe("");
      expect(
        screen.getByRole("button", {
          name: "View shared screen in fullscreen",
        }),
      ).toHaveClass("end-3", "top-3");
    },
  );
  it("moves the sharer caption above a strip that occupies a narrow stage", () => {
    setup(2, true, true);
    measure(360, 600);
    fireEvent.click(
      screen.getByRole("button", { name: "Show participants (2)" }),
    );
    const presentation = document.querySelector(
      "[data-meeting-presentation]",
    ) as HTMLElement;
    expect(
      parseFloat(
        presentation.style.getPropertyValue(
          "--meeting-presentation-caption-bottom",
        ),
      ),
    ).toBeGreaterThan(150);
    expect(
      parseFloat(
        presentation.style.getPropertyValue(
          "--meeting-presentation-caption-padding",
        ),
      ),
    ).toBeLessThan(100);
  });

  it("does not remove focused paging controls when scrolling upward outside the preview", () => {
    setup(50, true, true);
    measure(820, 600);
    fireEvent.wheel(screen.getByText("Shared screen"), { deltaY: 100 });
    const next = screen.getByRole("button", { name: "Next participants" });
    next.focus();
    fireEvent.wheel(screen.getByText("Shared screen"), { deltaY: -100 });
    expect(next).toBeInTheDocument();
    expect(next).toHaveFocus();
  });
  it("gives presentation the whole stage and reveals members only on request", () => {
    const changed = vi.fn();
    setup(50, true, true, changed);
    measure(820, 600);
    expect(screen.getByText("Shared screen")).toBeVisible();
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
    fireEvent.click(
      screen.getByRole("button", { name: "Show participants (50)" }),
    );
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(4);
    const panel = document.querySelector(
      "[data-presentation-members]",
    ) as HTMLElement;
    expect(parseFloat(panel.style.width)).toBeLessThan(820 - 24);
    expect(
      parseFloat(
        (
          document.querySelector("[data-meeting-presentation]") as HTMLElement
        ).style.getPropertyValue("--meeting-presentation-caption-padding"),
      ),
    ).toBeLessThanOrEqual(820 - 160);
    for (const tile of document.querySelectorAll<HTMLElement>(
      "[data-grid-tile]",
    )) {
      expect(parseFloat(tile.style.height)).toBeLessThanOrEqual(88);
      expect(parseFloat(tile.style.insetInlineStart)).toBeGreaterThanOrEqual(0);
      expect(
        parseFloat(tile.style.insetInlineStart) +
          parseFloat(tile.style.width) +
          16,
      ).toBeLessThanOrEqual(parseFloat(panel.style.width) + 0.01);
    }
    expect(changed).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Next participants" }));
    expect(screen.getByText("person-4")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Hide participants (50)" }),
    );
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
    expect(changed).toHaveBeenLastCalledWith(false);
  });

  it("keeps the floating strip and its paging controls within a narrow presentation", () => {
    setup(50, true, true);
    measure(320, 240);
    fireEvent.click(
      screen.getByRole("button", { name: "Show participants (50)" }),
    );
    const panel = document.querySelector(
      "[data-presentation-members]",
    ) as HTMLElement;
    expect(parseFloat(panel.style.width) + 24).toBeLessThanOrEqual(320);
    expect(
      screen.getByRole("button", { name: "Next participants" }),
    ).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Next participants" }));
    expect(screen.getByText("person-1")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("2–2 of 50");
  });

  it("reveals the filmstrip at the bottom or on a downward wheel and hides its preview", () => {
    vi.useFakeTimers();
    setup(2, true, true);
    measure(820, 600);
    const dock = screen.getByRole("group", {
      name: "Presentation participants",
    });
    fireEvent.pointerEnter(dock, { pointerType: "mouse" });
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(2);
    fireEvent.pointerLeave(dock, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(2500));
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
    fireEvent.wheel(screen.getByText("Shared screen"), { deltaY: 100 });
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(2);
    act(() => vi.advanceTimersByTime(3000));
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
    fireEvent.wheel(screen.getByText("Shared screen"), {
      deltaY: 100,
      ctrlKey: true,
    });
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
  });

  it("keeps an explicitly opened strip visible and lets Escape close it with focus restored", () => {
    vi.useFakeTimers();
    setup(2, true, true);
    measure(820, 600);
    const trigger = screen.getByRole("button", {
      name: "Show participants (2)",
    });
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
    fireEvent.click(trigger);
    act(() => vi.advanceTimersByTime(4000));
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(0);
    expect(trigger).toHaveFocus();
  });

  it("opens fullscreen on the presentation stage alone and exits when the share is removed", async () => {
    let fullscreenElement: Element | null = null;
    const enabledDescriptor = Object.getOwnPropertyDescriptor(
      document,
      "fullscreenEnabled",
    );
    const elementDescriptor = Object.getOwnPropertyDescriptor(
      document,
      "fullscreenElement",
    );
    Object.defineProperty(document, "fullscreenEnabled", {
      configurable: true,
      value: true,
    });
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fullscreenElement,
    });
    const exit = vi.fn(async () => {
      fullscreenElement = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    const originalRequest = HTMLElement.prototype.requestFullscreen;
    const originalExit = document.exitFullscreen;
    const enter = (element: Element) => {
      fullscreenElement = element;
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    const request = vi.fn(async function (this: HTMLElement) {
      enter(this);
    });
    HTMLElement.prototype.requestFullscreen = request;
    document.exitFullscreen = exit;
    try {
      const view = setup(2, true, true);
      measure(820, 600);
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", {
            name: "View shared screen in fullscreen",
          }),
        ),
      );
      expect(fullscreenElement).toBe(
        document.querySelector("[data-meeting-grid]"),
      );
      expect(
        screen.getByRole("button", { name: "Exit shared-screen fullscreen" }),
      ).toBeEnabled();
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", { name: "Exit shared-screen fullscreen" }),
        ),
      );
      expect(fullscreenElement).toBeNull();
      request.mockRejectedValueOnce(new Error("Denied"));
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", {
            name: "View shared screen in fullscreen",
          }),
        ),
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not open fullscreen",
      );
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", {
            name: "View shared screen in fullscreen",
          }),
        ),
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      view.rerender(
        <NextIntlClientProvider locale="en" messages={messages}>
          <Harness count={2} />
        </NextIntlClientProvider>,
      );
      expect(exit).toHaveBeenCalledTimes(2);
      expect(fullscreenElement).toBeNull();
      expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(2);
    } finally {
      HTMLElement.prototype.requestFullscreen = originalRequest;
      document.exitFullscreen = originalExit;
      if (enabledDescriptor)
        Object.defineProperty(document, "fullscreenEnabled", enabledDescriptor);
      else Reflect.deleteProperty(document, "fullscreenEnabled");
      if (elementDescriptor)
        Object.defineProperty(document, "fullscreenElement", elementDescriptor);
      else Reflect.deleteProperty(document, "fullscreenElement");
    }
  });
  it("responds to stage resizes, clamps departing pages, and disconnects its observer", () => {
    const view = setup();
    measure(1280, 698);
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(12);
    const fullPageWidth = (
      document.querySelector("[data-grid-tile]") as HTMLElement
    ).style.width;
    expect(screen.getByRole("status")).toHaveTextContent("1–12 of 51");
    const next = screen.getByRole("button", { name: "Next participants" });
    for (let index = 0; index < 4; index++) fireEvent.click(next);
    expect(screen.getByRole("status")).toHaveTextContent("49–51 of 51");
    expect(
      (document.querySelector("[data-grid-tile]") as HTMLElement).style.width,
    ).toBe(fullPageWidth);
    expect(next).toBeDisabled();
    view.rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <Harness count={13} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("13–13 of 13");
    measure(360, 508);
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent("5–8 of 13");
    expect(
      screen.getByRole("button", { name: "Previous participants" }),
    ).toHaveAttribute("type", "button");
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("bounds screen-share thumbnails without losing the large focus", () => {
    setup(50, true);
    measure(820, 600);
    expect(screen.getByText("Shared screen")).toBeVisible();
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent("1–4 of 50");
    fireEvent.click(screen.getByRole("button", { name: "Next participants" }));
    expect(screen.queryByText("person-0")).not.toBeInTheDocument();
    expect(screen.getByText("person-4")).toBeVisible();
    expect(screen.getByText("Shared screen")).toBeVisible();
    measure(360, 300);
    expect(document.querySelectorAll("[data-grid-tile]")).toHaveLength(2);
    expect(screen.getByText("Shared screen")).toBeVisible();
  });
});
