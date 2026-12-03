import { act, renderHook } from "@testing-library/react";
import {
  ConnectionState,
  RoomEvent,
  type Room,
  type RemoteParticipant,
} from "livekit-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import useMeetingReactions from "./useMeetingReactions";
import {
  MEETING_REACTION_TOPIC,
  REACTION_DURATION_MS,
  REACTION_INTERVAL_MS,
} from "./meeting-reactions";

function fixture() {
  type Receive = (
    data: Uint8Array,
    participant?: RemoteParticipant,
    kind?: unknown,
    topic?: string,
  ) => void;
  const listeners = new Set<Receive>();
  const remote = {
    identity: "member",
    name: "Actual member",
  } as RemoteParticipant;
  const local = {
    identity: "leader",
    name: "Actual leader",
    publishData: vi.fn().mockResolvedValue(undefined),
  };
  const room = {
    state: ConnectionState.Connected,
    localParticipant: local,
    remoteParticipants: new Map([[remote.identity, remote]]),
    on: vi.fn((event: RoomEvent, fn: Receive) => {
      if (event === RoomEvent.DataReceived) listeners.add(fn);
    }),
    off: vi.fn((event: RoomEvent, fn: Receive) => {
      if (event === RoomEvent.DataReceived) listeners.delete(fn);
    }),
  };
  const rendered = renderHook(() =>
    useMeetingReactions(room as unknown as Room),
  );
  const receive = (
    value: unknown,
    participant: RemoteParticipant | undefined = remote,
    topic = MEETING_REACTION_TOPIC,
  ) => {
    act(() =>
      listeners.forEach((fn) =>
        fn(
          new TextEncoder().encode(JSON.stringify(value)),
          participant,
          undefined,
          topic,
        ),
      ),
    );
  };
  return { ...rendered, room, remote, local, listeners, receive };
}

afterEach(() => vi.useRealTimers());

describe("realtime meeting reactions", () => {
  it("binds the displayed sender to the room participant and ignores other topics and forged participants", () => {
    const { receive, result, remote } = fixture();
    receive({ id: "chat-1", reaction: "like" }, remote, "meeting.chat.v1");
    receive({ id: "forged", reaction: "like" }, {
      ...remote,
      name: "Imposter",
    } as RemoteParticipant);
    receive({ id: "bad", reaction: "invalid" });
    expect(result.current.reactions).toEqual([]);
    receive({
      id: "valid",
      reaction: "clap",
      senderName: "Forged",
      senderIdentity: "someone-else",
    });
    expect(result.current.reactions).toEqual([
      expect.objectContaining({
        id: "valid",
        reaction: "clap",
        senderIdentity: "member",
        senderName: "Actual member",
      }),
    ]);
  });

  it("deduplicates, throttles each sender, bounds the stage queue, and expires all reactions", () => {
    vi.useFakeTimers();
    const { receive, result, remote, room } = fixture();
    receive({ id: "same", reaction: "like" });
    receive({ id: "too-fast", reaction: "laugh" });
    expect(result.current.reactions).toHaveLength(1);
    act(() => vi.advanceTimersByTime(REACTION_INTERVAL_MS));
    receive({ id: "same", reaction: "like" });
    expect(result.current.reactions).toHaveLength(1);
    receive({ id: "next", reaction: "laugh" });
    expect(result.current.reactions).toHaveLength(2);
    for (let i = 0; i < 12; i++) {
      const participant = {
        ...remote,
        identity: `member-${i}`,
      } as RemoteParticipant;
      room.remoteParticipants.set(participant.identity, participant);
      receive({ id: `event-${i}`, reaction: "party" }, participant);
    }
    expect(result.current.reactions).toHaveLength(8);
    act(() => vi.advanceTimersByTime(REACTION_DURATION_MS));
    expect(result.current.reactions).toEqual([]);
  });

  it("publishes a transient reaction on its own topic and echoes the actual local sender once", async () => {
    const { result, local, room } = fixture();
    await act(async () => {
      expect(await result.current.sendReaction("party")).toBe(true);
    });
    const [data, options] = local.publishData.mock.calls[0];
    expect(JSON.parse(new TextDecoder().decode(data))).toEqual({
      id: expect.any(String),
      reaction: "party",
    });
    expect(options).toEqual({ reliable: false, topic: MEETING_REACTION_TOPIC });
    expect(result.current.reactions[0]).toMatchObject({
      senderIdentity: "leader",
      senderName: "Actual leader",
    });
    await act(async () => {
      expect(await result.current.sendReaction("like")).toBe(false);
    });
    expect(local.publishData).toHaveBeenCalledOnce();
    room.state = ConnectionState.Reconnecting;
    await act(async () => {
      expect(await result.current.sendReaction("love")).toBe(false);
    });
    expect(local.publishData).toHaveBeenCalledOnce();
  });

  it("does not display failed or late sends and removes the receive listener on leave", async () => {
    const { result, local, listeners, unmount } = fixture();
    local.publishData.mockRejectedValue(new Error("Offline"));
    await act(async () => {
      expect(await result.current.sendReaction("wow")).toBe(false);
    });
    expect(result.current.reactions).toEqual([]);
    unmount();
    expect(listeners.size).toBe(0);
    expect(await result.current.sendReaction("like")).toBe(false);
  });

  it("discards a publish completion after leaving", async () => {
    const { result, local, unmount } = fixture();
    let complete!: () => void;
    local.publishData.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          complete = resolve;
        }),
    );
    const pending = result.current.sendReaction("love");
    unmount();
    complete();
    expect(await pending).toBe(false);
  });
});
