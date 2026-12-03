import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import type { Meeting } from "@/lib/queries/meetings/meeting-data";
import MeetingPrejoin from "./MeetingPrejoin";

const meeting: Meeting = {
  id: "meeting",
  organizationId: "org",
  projectId: "project",
  title: "Design review",
  createdBy: "user",
  createdByName: "Member",
  createdAt: "2026-11-30T12:00:00Z",
  endedAt: null,
  status: "OPEN",
  maxParticipants: 6,
  canManage: true,
  javis: { name: "Javis", state: "ABSENT", brainConnected: false },
};

class TestMediaStream {
  constructor(private readonly tracks: MediaStreamTrack[] = []) {}
  getTracks() {
    return this.tracks;
  }
}

const capture = vi.fn();
beforeEach(() => {
  capture.mockReset();
  vi.stubGlobal("MediaStream", TestMediaStream);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: capture,
      enumerateDevices: vi.fn().mockResolvedValue([]),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(onJoin = vi.fn()) {
  const result = render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MeetingPrejoin
        meeting={meeting}
        userName="Test Member"
        busy={false}
        error={null}
        onJoin={onJoin}
      />
    </NextIntlClientProvider>,
  );
  return { ...result, onJoin };
}

describe("meeting device admission", () => {
  it("times out a stalled permission request and permits muted admission", async () => {
    vi.useFakeTimers();
    capture.mockImplementation(() => new Promise(() => {}));
    const { onJoin } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn on microphone" }));
    expect(screen.getByRole("button", { name: "Join meeting" })).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByRole("button", { name: "Join meeting" })).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent("taking too long");
    fireEvent.click(screen.getByRole("button", { name: "Join meeting" }));
    expect(onJoin).toHaveBeenCalledWith(
      expect.objectContaining({ microphone: false, camera: false }),
    );
  });

  it("cancels device checking immediately and stops a late permission grant", async () => {
    const stop = vi.fn();
    let resolveCapture!: (stream: TestMediaStream) => void;
    capture.mockImplementation(
      () =>
        new Promise<TestMediaStream>((resolve) => {
          resolveCapture = resolve;
        }),
    );
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn on microphone" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel device check" }),
    );
    expect(screen.getByRole("button", { name: "Join meeting" })).toBeEnabled();
    await act(async () => {
      resolveCapture(
        new TestMediaStream([
          { kind: "audio", stop } as unknown as MediaStreamTrack,
        ]),
      );
    });
    expect(stop).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: "Turn on microphone" }),
    ).toHaveAttribute("aria-pressed", "false");
  });
  it("does not capture before the user opts in and allows quiet admission", async () => {
    const { onJoin } = setup();
    await act(async () => {});
    expect(capture).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Join meeting" }));
    expect(onJoin).toHaveBeenCalledWith({
      microphone: false,
      camera: false,
      devices: { microphoneId: "", cameraId: "", speakerId: "" },
    });
  });

  it("releases preview tracks before handing enabled preferences to the room", async () => {
    const stop = vi.fn();
    capture.mockResolvedValue(
      new TestMediaStream([
        { kind: "audio", stop } as unknown as MediaStreamTrack,
      ]),
    );
    const { onJoin } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn on microphone" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Mute microphone" }),
      ).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Join meeting" }));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(onJoin).toHaveBeenCalledWith(
      expect.objectContaining({ microphone: true, camera: false }),
    );
  });

  it("shows a permission failure and still permits joining without the device", async () => {
    capture.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    const { onJoin } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn on camera" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not access a device",
    );
    fireEvent.click(screen.getByRole("button", { name: "Join meeting" }));
    expect(onJoin).toHaveBeenCalledWith(
      expect.objectContaining({ camera: false }),
    );
  });

  it("stops a capture that resolves after navigating away", async () => {
    const stop = vi.fn();
    let resolveCapture!: (stream: TestMediaStream) => void;
    capture.mockImplementation(
      () =>
        new Promise<TestMediaStream>((resolve) => {
          resolveCapture = resolve;
        }),
    );
    const { unmount } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn on microphone" }));
    unmount();
    await act(async () => {
      resolveCapture(
        new TestMediaStream([
          { kind: "audio", stop } as unknown as MediaStreamTrack,
        ]),
      );
    });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("releases an acquired microphone immediately while a combined camera request is pending", async () => {
    const firstStop = vi.fn();
    const pendingStop = vi.fn();
    capture.mockResolvedValueOnce(
      new TestMediaStream([
        { kind: "audio", stop: firstStop } as unknown as MediaStreamTrack,
      ]),
    );
    const { unmount } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn on microphone" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Mute microphone" }),
      ).toBeEnabled(),
    );
    capture.mockResolvedValueOnce(
      new TestMediaStream([
        { kind: "audio", stop: pendingStop } as unknown as MediaStreamTrack,
      ]),
    );
    capture.mockImplementationOnce(() => new Promise(() => {}));
    fireEvent.click(screen.getByRole("button", { name: "Turn on camera" }));
    await waitFor(() => expect(capture).toHaveBeenCalledTimes(3));
    expect(pendingStop).not.toHaveBeenCalled();
    await act(async () => {
      unmount();
    });
    expect(pendingStop).toHaveBeenCalledOnce();
  });
});
