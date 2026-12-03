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
import MeetingSpeakerTest from "./MeetingSpeakerTest";

const resources = {
  close: vi.fn(),
  resume: vi.fn(),
  stopTrack: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  disconnect: vi.fn(),
  play: vi.fn(),
  pause: vi.fn(),
  sink: vi.fn(),
};
const oscillator = {
  frequency: { value: 0 },
  connect: vi.fn(),
  disconnect: resources.disconnect,
  start: resources.start,
  stop: resources.stop,
  onended: null as (() => void) | null,
};
beforeEach(() => {
  Object.values(resources).forEach((mock) => mock.mockReset());
  resources.resume.mockResolvedValue(undefined);
  resources.close.mockResolvedValue(undefined);
  resources.play.mockResolvedValue(undefined);
  resources.sink.mockResolvedValue(undefined);
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      currentTime = 0;
      close = resources.close;
      resume = resources.resume;
      createOscillator() {
        return oscillator;
      }
      createGain() {
        return {
          connect: vi.fn(),
          disconnect: vi.fn(),
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
        };
      }
      createMediaStreamDestination() {
        return {
          stream: { getTracks: () => [{ stop: resources.stopTrack }] },
          disconnect: vi.fn(),
        };
      }
    },
  );
  vi.stubGlobal(
    "Audio",
    class {
      srcObject: unknown;
      setSinkId = resources.sink;
      play = resources.play;
      pause = resources.pause;
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});
function setup() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MeetingSpeakerTest deviceId="speaker-2" />
    </NextIntlClientProvider>,
  );
}

describe("speaker output test", () => {
  it("routes the local tone to the chosen output and releases media on close", async () => {
    const { unmount } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Test speaker" }));
    await waitFor(() => expect(resources.start).toHaveBeenCalledOnce());
    expect(resources.sink).toHaveBeenCalledWith("speaker-2");
    expect(resources.stop).toHaveBeenCalledWith(0.7);
    unmount();
    expect(resources.stopTrack).toHaveBeenCalledOnce();
    expect(resources.close).toHaveBeenCalledOnce();
    expect(resources.pause).toHaveBeenCalledOnce();
  });

  it("cleans up and reports blocked playback", async () => {
    resources.play.mockRejectedValue(
      new DOMException("Blocked", "NotAllowedError"),
    );
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Test speaker" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not play the test sound",
    );
    expect(resources.start).not.toHaveBeenCalled();
    expect(resources.close).toHaveBeenCalledOnce();
    expect(resources.stopTrack).toHaveBeenCalledOnce();
  });

  it("never starts a tone when output selection resolves after leaving", async () => {
    let resolveSink!: () => void;
    resources.sink.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSink = resolve;
        }),
    );
    const { unmount } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Test speaker" }));
    unmount();
    await act(async () => {
      resolveSink();
    });
    expect(resources.start).not.toHaveBeenCalled();
    expect(resources.close).toHaveBeenCalledOnce();
  });

  it("does not play detached audio when audio startup resolves after leaving", async () => {
    let resume!: () => void;
    resources.resume.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resume = resolve;
        }),
    );
    const { unmount } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Test speaker" }));
    await waitFor(() => expect(resources.resume).toHaveBeenCalledOnce());
    unmount();
    await act(async () => {
      resume();
    });
    expect(resources.play).not.toHaveBeenCalled();
    expect(resources.start).not.toHaveBeenCalled();
  });
});
