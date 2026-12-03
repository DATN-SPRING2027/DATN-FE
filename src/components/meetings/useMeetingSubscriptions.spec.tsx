import { act, renderHook } from "@testing-library/react";
import { RoomEvent, Track, type Room } from "livekit-client";
import { describe, expect, it, vi } from "vitest";
import useMeetingSubscriptions from "./useMeetingSubscriptions";

function publication(source: Track.Source, desired = false) {
  const item = {
    source,
    kind:
      source === Track.Source.Microphone ||
      source === Track.Source.ScreenShareAudio
        ? Track.Kind.Audio
        : Track.Kind.Video,
    isDesired: desired,
    setSubscribed: vi.fn((value: boolean) => {
      item.isDesired = value;
    }),
  };
  return item;
}

function participant(identity: string) {
  const camera = publication(Track.Source.Camera);
  const microphone = publication(Track.Source.Microphone);
  const screen = publication(Track.Source.ScreenShare);
  const screenAudio = publication(Track.Source.ScreenShareAudio);
  return {
    identity,
    camera,
    microphone,
    screen,
    screenAudio,
    trackPublications: new Map([
      ["camera", camera],
      ["microphone", microphone],
      ["screen", screen],
      ["screenAudio", screenAudio],
    ]),
  };
}

function fixture() {
  type Listener = (...args: unknown[]) => void;
  const listeners = new Map<RoomEvent, Set<Listener>>();
  const first = participant("first");
  const second = participant("second");
  const room = {
    remoteParticipants: new Map([
      [first.identity, first],
      [second.identity, second],
    ]),
    on: vi.fn((event: RoomEvent, listener: Listener) => {
      const group = listeners.get(event) ?? new Set<Listener>();
      group.add(listener);
      listeners.set(event, group);
      return room;
    }),
    off: vi.fn((event: RoomEvent, listener: Listener) => {
      listeners.get(event)?.delete(listener);
      return room;
    }),
  };
  const emit = (event: RoomEvent, ...args: unknown[]) =>
    act(() => listeners.get(event)?.forEach((listener) => listener(...args)));
  return { room, first, second, listeners, emit };
}

describe("meeting selective subscriptions", () => {
  it("subscribes only visible cameras and the focused share while keeping all remote audio", () => {
    const { room, first, second } = fixture();
    // A track can already be subscribed when changing a live room's layout.
    second.camera.isDesired = true;
    const { unmount } = renderHook(() =>
      useMeetingSubscriptions(room as unknown as Room, ["first"], "second"),
    );
    expect(first.camera.isDesired).toBe(true);
    expect(second.camera.isDesired).toBe(false);
    expect(first.screen.isDesired).toBe(false);
    expect(second.screen.isDesired).toBe(true);
    for (const person of [first, second]) {
      expect(person.microphone.isDesired).toBe(true);
      expect(person.screenAudio.isDesired).toBe(true);
    }
    unmount();
    expect(first.camera.isDesired).toBe(false);
    expect(second.screen.isDesired).toBe(false);
    expect(first.microphone.isDesired).toBe(true);
    expect(second.microphone.isDesired).toBe(true);
    expect(first.screenAudio.isDesired).toBe(true);
  });

  it("switches pages without toggling overlapping cameras or touching audio", () => {
    const { room, first, second } = fixture();
    const { rerender } = renderHook(
      ({ cameras }) =>
        useMeetingSubscriptions(room as unknown as Room, cameras),
      { initialProps: { cameras: ["first", "second"] } },
    );
    rerender({ cameras: ["second"] });
    expect(first.camera.isDesired).toBe(false);
    expect(second.camera.isDesired).toBe(true);
    expect(second.camera.setSubscribed).toHaveBeenCalledTimes(1);
    expect(first.microphone.setSubscribed).toHaveBeenCalledTimes(1);
    expect(second.microphone.setSubscribed).toHaveBeenCalledTimes(1);
    rerender({ cameras: ["second", "second"] });
    expect(second.camera.setSubscribed).toHaveBeenCalledTimes(1);
  });

  it("handles tracks published after mount directly before they enter the participant map", () => {
    const { room, first, second, emit } = fixture();
    const { rerender } = renderHook(
      ({ cameras }) =>
        useMeetingSubscriptions(room as unknown as Room, cameras),
      { initialProps: { cameras: ["first"] } },
    );
    const lateVisible = publication(Track.Source.Camera);
    const lateHidden = publication(Track.Source.Camera);
    const lateAudio = publication(Track.Source.Microphone);
    emit(RoomEvent.TrackPublished, lateVisible, first);
    emit(RoomEvent.TrackPublished, lateHidden, second);
    emit(RoomEvent.TrackPublished, lateAudio, second);
    expect(lateVisible.isDesired).toBe(true);
    expect(lateHidden.isDesired).toBe(false);
    expect(lateAudio.isDesired).toBe(true);
    first.trackPublications.set("late-camera", lateVisible);
    second.trackPublications.set("late-camera", lateHidden);
    rerender({ cameras: ["second"] });
    expect(lateVisible.isDesired).toBe(false);
    expect(lateHidden.isDesired).toBe(true);
    // Delayed delivery from the previous page must not resubscribe that video.
    emit(RoomEvent.TrackSubscribed, {}, lateVisible, first);
    emit(RoomEvent.TrackUnsubscribed, {}, lateVisible, first);
    expect(lateVisible.isDesired).toBe(false);
  });

  it("updates the focused screen independently from camera paging and discovers new participants", () => {
    const { room, first, second, emit } = fixture();
    const { rerender } = renderHook(
      ({ screen }) =>
        useMeetingSubscriptions(room as unknown as Room, ["first"], screen),
      { initialProps: { screen: "first" as string | undefined } },
    );
    expect(first.screen.isDesired).toBe(true);
    rerender({ screen: "second" });
    expect(first.screen.isDesired).toBe(false);
    expect(second.screen.isDesired).toBe(true);
    expect(first.camera.isDesired).toBe(true);
    expect(second.camera.isDesired).toBe(false);
    const joined = participant("third");
    room.remoteParticipants.set(joined.identity, joined);
    emit(RoomEvent.ParticipantConnected, joined);
    expect(joined.microphone.isDesired).toBe(true);
    expect(joined.camera.isDesired).toBe(false);
    rerender({ screen: undefined });
    expect(second.screen.isDesired).toBe(false);
  });

  it("forgets unpublished tracks and disconnected participants, and removes all listeners on leave", () => {
    const { room, first, second, listeners, emit } = fixture();
    const { unmount } = renderHook(() =>
      useMeetingSubscriptions(room as unknown as Room, ["first", "second"]),
    );
    emit(RoomEvent.TrackUnpublished, first.camera, first);
    first.trackPublications.delete("camera");
    room.remoteParticipants.delete(second.identity);
    emit(RoomEvent.ParticipantDisconnected, second);
    first.camera.setSubscribed.mockClear();
    second.camera.setSubscribed.mockClear();
    unmount();
    expect(first.camera.setSubscribed).not.toHaveBeenCalled();
    expect(second.camera.setSubscribed).not.toHaveBeenCalled();
    expect([...listeners.values()].every((group) => group.size === 0)).toBe(
      true,
    );
  });

  it("reconciles current publications after reconnect and isolates a replacement room", () => {
    const original = fixture();
    const replacement = fixture();
    const { rerender } = renderHook(
      ({ room }) => useMeetingSubscriptions(room as unknown as Room, ["first"]),
      { initialProps: { room: original.room } },
    );
    original.first.camera.isDesired = false;
    original.first.microphone.isDesired = false;
    original.emit(RoomEvent.Reconnected);
    expect(original.first.camera.isDesired).toBe(true);
    expect(original.first.microphone.isDesired).toBe(true);
    rerender({ room: replacement.room });
    expect(original.first.camera.isDesired).toBe(false);
    expect(replacement.first.camera.isDesired).toBe(true);
    expect(original.first.microphone.isDesired).toBe(true);
    expect(
      [...original.listeners.values()].every((group) => group.size === 0),
    ).toBe(true);
  });
});
