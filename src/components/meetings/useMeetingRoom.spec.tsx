import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Track, type RoomOptions } from "livekit-client";
import type { MeetingJoin } from "@/lib/queries/meetings/meeting-data";

const sdk = vi.hoisted(() => ({
  instances: [] as Array<{
    resolves: (() => void)[];
    disconnect: ReturnType<typeof vi.fn>;
    startAudio: ReturnType<typeof vi.fn>;
    options: RoomOptions;
    connect: ReturnType<typeof vi.fn>;
    listeners: Map<string, Set<(...args: unknown[]) => void>>;
    localParticipant: {
      createTracks: ReturnType<typeof vi.fn>;
      createScreenTracks: ReturnType<typeof vi.fn>;
      getTrackPublication: ReturnType<typeof vi.fn>;
      publishTrack: ReturnType<typeof vi.fn>;
      unpublishTrack: ReturnType<typeof vi.fn>;
    };
  }>,
}));
vi.mock("livekit-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("livekit-client")>()),
  ConnectionState: { Connecting: "connecting", Connected: "connected" },
  Track: {
    Source: {
      Microphone: "microphone",
      Camera: "camera",
      ScreenShare: "screen_share",
      ScreenShareAudio: "screen_share_audio",
    },
  },
  RoomEvent: {
    ConnectionStateChanged: "state",
    Disconnected: "disconnected",
    DataReceived: "data",
    MediaDevicesError: "device",
    Connected: "connected",
    TrackPublished: "trackPublished",
    TrackUnpublished: "trackUnpublished",
  },
  Room: class {
    resolves: (() => void)[] = [];
    listeners = new Map<string, Set<(...args: unknown[]) => void>>();
    localParticipant = {
      createTracks: vi.fn().mockResolvedValue([]),
      createScreenTracks: vi.fn().mockResolvedValue([]),
      getTrackPublication: vi.fn(),
      publishTrack: vi.fn().mockResolvedValue(undefined),
      unpublishTrack: vi.fn().mockResolvedValue(undefined),
    };
    startAudio = vi.fn().mockResolvedValue(undefined);
    switchActiveDevice = vi.fn().mockResolvedValue(true);
    disconnect = vi.fn().mockResolvedValue(undefined);
    constructor(public options: RoomOptions) {
      sdk.instances.push(this);
    }
    on(event: string, fn: (...args: unknown[]) => void) {
      const set = this.listeners.get(event) || new Set();
      set.add(fn);
      this.listeners.set(event, set);
      return this;
    }
    off(event: string, fn: (...args: unknown[]) => void) {
      this.listeners.get(event)?.delete(fn);
      return this;
    }
    connect = vi.fn(() => {
      return new Promise<void>((resolve) => {
        this.resolves.push(resolve);
      });
    });
  },
}));

import useMeetingRoom from "./useMeetingRoom";

const credentials = {
  serverUrl: "ws://localhost:7880",
  token: "test-token",
} as MeetingJoin;
const preferences = {
  microphone: true,
  camera: false,
  devices: { microphoneId: "", cameraId: "", speakerId: "" },
};
afterEach(() => {
  sdk.instances.length = 0;
  vi.useRealTimers();
});

describe("meeting connection lifecycle", () => {
  it("joins with selective subscriptions and a bounded VP8 camera publication", async () => {
    const { unmount } = await connectedRoom();
    const instance = sdk.instances.at(-1)!;
    expect(instance.connect).toHaveBeenCalledWith(
      credentials.serverUrl,
      credentials.token,
      { autoSubscribe: false },
    );
    expect(instance.options).toMatchObject({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: { width: 1280, height: 720 },
        frameRate: { ideal: 30, max: 30 },
      },
      publishDefaults: {
        videoCodec: "vp8",
        simulcast: true,
        videoEncoding: { maxBitrate: 1_500_000, maxFramerate: 30 },
        videoSimulcastLayers: [
          {
            width: 320,
            height: 180,
            encoding: { maxBitrate: 160_000, maxFramerate: 20 },
          },
          {
            width: 640,
            height: 360,
            encoding: { maxBitrate: 450_000, maxFramerate: 20 },
          },
        ],
      },
    });
    unmount();
  });

  it("refreshes participants when remote publications change before subscription", async () => {
    let renders = 0;
    const onDisconnect = vi.fn();
    const rendered = renderHook(() => {
      renders += 1;
      return useMeetingRoom(credentials, preferences, onDisconnect);
    });
    const instance = sdk.instances.at(-1)!;
    const beforePublished = renders;
    act(() =>
      instance.listeners
        .get("trackPublished")!
        .forEach((listener) => listener()),
    );
    expect(renders).toBeGreaterThan(beforePublished);
    const beforeUnpublished = renders;
    act(() =>
      instance.listeners
        .get("trackUnpublished")!
        .forEach((listener) => listener()),
    );
    expect(renders).toBeGreaterThan(beforeUnpublished);
    rendered.unmount();
  });

  it("keeps the active StrictMode session separate from the disposed connection", async () => {
    const onDisconnect = vi.fn();
    const { result, unmount } = renderHook(
      () => useMeetingRoom(credentials, preferences, onDisconnect),
      { reactStrictMode: true },
    );
    const connecting = sdk.instances.filter(
      (instance) => instance.resolves.length,
    );
    expect(connecting).toHaveLength(2);
    expect(connecting[0]).not.toBe(connecting[1]);
    await act(async () => {
      connecting[0].resolves[0]();
    });
    expect(connecting[0].localParticipant.createTracks).not.toHaveBeenCalled();
    await act(async () => {
      connecting[1].resolves[0]();
    });
    await waitFor(() =>
      expect(connecting[1].localParticipant.createTracks).toHaveBeenCalledWith({
        audio: {
          deviceId: undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      }),
    );
    expect(result.current.room).toBe(connecting[1]);
    expect(onDisconnect).not.toHaveBeenCalled();
    unmount();
    expect(connecting[1].disconnect).toHaveBeenCalled();
  });

  it("does not publish microphone tracks if admission resolves after leaving", async () => {
    const onDisconnect = vi.fn();
    const { unmount } = renderHook(() =>
      useMeetingRoom(credentials, preferences, onDisconnect),
    );
    const connecting = sdk.instances.find(
      (instance) => instance.resolves.length,
    )!;
    unmount();
    await act(async () => {
      connecting.resolves[0]();
    });
    expect(connecting.localParticipant.createTracks).not.toHaveBeenCalled();
    expect(connecting.disconnect).toHaveBeenCalled();
  });

  it("does not delay media controls on browser audio startup", async () => {
    const onDisconnect = vi.fn();
    const { unmount } = renderHook(() =>
      useMeetingRoom(credentials, preferences, onDisconnect),
    );
    const connecting = sdk.instances.find(
      (instance) => instance.resolves.length,
    )!;
    let resumeAudio!: () => void;
    connecting.startAudio.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resumeAudio = resolve;
        }),
    );
    await act(async () => {
      connecting.resolves[0]();
    });
    unmount();
    await act(async () => {
      resumeAudio();
    });
    expect(connecting.localParticipant.createTracks).toHaveBeenCalledOnce();
  });
});

async function connectedRoom() {
  const onDisconnect = vi.fn();
  const quiet = { ...preferences, microphone: false };
  const rendered = renderHook(() =>
    useMeetingRoom(credentials, quiet, onDisconnect),
  );
  const instance = sdk.instances.at(-1)!;
  await act(async () => {
    instance.resolves[0]();
  });
  return { ...rendered, local: instance.localParticipant };
}

describe("meeting capture controls", () => {
  it("allows time to choose a screen before publishing the selected track", async () => {
    const { result, local } = await connectedRoom();
    let grant!: (tracks: unknown[]) => void;
    local.createScreenTracks.mockImplementation(
      () =>
        new Promise((resolve) => {
          grant = resolve;
        }),
    );
    vi.useFakeTimers();
    await act(async () => {
      void result.current.setMediaEnabled(Track.Source.ScreenShare, true);
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(result.current.error).toBeNull();
    expect(result.current.busy).toBe(true);
    const track = { stop: vi.fn() };
    await act(async () => {
      grant([track]);
    });
    expect(local.publishTrack).toHaveBeenCalledWith(track);
    expect(track.stop).not.toHaveBeenCalled();
  });

  it("can stop a live microphone while a camera permission request is pending", async () => {
    const { result, local } = await connectedRoom();
    const microphone = { stop: vi.fn() };
    local.getTrackPublication.mockImplementation((source) =>
      source === "microphone" ? { track: microphone } : undefined,
    );
    local.createTracks.mockImplementation(() => new Promise(() => {}));
    let camera!: Promise<boolean> | undefined;
    await act(async () => {
      camera = result.current.setMediaEnabled(Track.Source.Camera, true);
    });
    expect(result.current.pendingActions.has("camera")).toBe(true);
    await act(async () => {
      await result.current.setMediaEnabled(Track.Source.Microphone, false);
    });
    expect(microphone.stop).toHaveBeenCalledOnce();
    expect(local.unpublishTrack).toHaveBeenCalledWith(microphone);
    await act(async () => {
      result.current.cancelOperations();
      await camera;
    });
    expect(result.current.busy).toBe(false);
  });

  it.each(["cancel", "timeout", "leave"])(
    "disposes a late screen grant after %s without publishing",
    async (action) => {
      const { result, local, unmount } = await connectedRoom();
      let grant!: (tracks: unknown[]) => void;
      local.createScreenTracks.mockImplementation(
        () =>
          new Promise((resolve) => {
            grant = resolve;
          }),
      );
      if (action === "timeout") vi.useFakeTimers();
      await act(async () => {
        void result.current.setMediaEnabled(Track.Source.ScreenShare, true);
      });
      if (action === "leave") unmount();
      else
        await act(async () => {
          if (action === "timeout") await vi.advanceTimersByTimeAsync(120_000);
          else result.current.cancelOperations();
        });
      const track = { stop: vi.fn() };
      await act(async () => {
        grant([track]);
      });
      expect(track.stop).toHaveBeenCalledOnce();
      expect(local.publishTrack).not.toHaveBeenCalled();
      if (action === "timeout") expect(result.current.error).toBe("timeout");
    },
  );

  it("stops acquired tracks immediately if publication is cancelled", async () => {
    const { result, local } = await connectedRoom();
    const track = { stop: vi.fn() };
    local.createTracks.mockResolvedValue([track]);
    let publish!: () => void;
    local.publishTrack.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          publish = resolve;
        }),
    );
    await act(async () => {
      void result.current.setMediaEnabled(Track.Source.Camera, true);
    });
    await act(async () => {
      result.current.cancelOperations();
    });
    expect(track.stop).toHaveBeenCalledOnce();
    await act(async () => {
      publish();
    });
    expect(local.unpublishTrack).toHaveBeenCalledWith(track);
  });
});
