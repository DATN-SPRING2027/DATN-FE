"use client";

import { useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  RoomEvent,
  type Room,
  type RemoteParticipant,
} from "livekit-client";
import {
  decodeMeetingReaction,
  isMeetingReactionId,
  MEETING_REACTION_TOPIC,
  REACTION_DURATION_MS,
  REACTION_INTERVAL_MS,
  type MeetingReactionId,
  type ReceivedMeetingReaction,
} from "./meeting-reactions";

export default function useMeetingReactions(room: Room | null) {
  const [reactions, setReactions] = useState<ReceivedMeetingReaction[]>([]);
  const transport = useRef<{
    room: Room;
    send: (reaction: MeetingReactionId) => Promise<boolean>;
  } | null>(null);

  useEffect(() => {
    if (!room) return;
    let disposed = false;
    const seen = new Map<string, number>();
    const lastBySender = new Map<string, number>();
    const accept = (id: string, identity: string) => {
      const now = Date.now();
      const key = `${identity}:${id}`;
      if (
        seen.has(key) ||
        now - (lastBySender.get(identity) ?? -Infinity) < REACTION_INTERVAL_MS
      )
        return false;
      seen.set(key, now);
      lastBySender.delete(identity);
      lastBySender.set(identity, now);
      if (seen.size > 200) seen.delete(seen.keys().next().value!);
      if (lastBySender.size > 200)
        lastBySender.delete(lastBySender.keys().next().value!);
      return true;
    };
    const show = (item: ReceivedMeetingReaction) => {
      if (!disposed)
        setReactions((current) =>
          [
            ...current.filter(
              (entry) => Date.now() - entry.receivedAt < REACTION_DURATION_MS,
            ),
            item,
          ].slice(-8),
        );
    };
    const receive = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
      if (
        disposed ||
        topic !== MEETING_REACTION_TOPIC ||
        !participant?.identity ||
        room.remoteParticipants.get(participant.identity) !== participant
      )
        return;
      const item = decodeMeetingReaction(payload);
      if (!item || !accept(item.id, participant.identity)) return;
      show({
        ...item,
        senderIdentity: participant.identity,
        senderName: participant.name || participant.identity,
        receivedAt: Date.now(),
      });
    };
    room.on(RoomEvent.DataReceived, receive);
    transport.current = {
      room,
      send: async (reaction) => {
        if (
          disposed ||
          room.state !== ConnectionState.Connected ||
          !isMeetingReactionId(reaction)
        )
          return false;
        const item = { id: crypto.randomUUID(), reaction };
        const local = room.localParticipant;
        if (!accept(item.id, local.identity)) return false;
        try {
          await room.localParticipant.publishData(
            new TextEncoder().encode(JSON.stringify(item)),
            { reliable: false, topic: MEETING_REACTION_TOPIC },
          );
          if (disposed) return false;
          show({
            ...item,
            senderIdentity: local.identity,
            senderName: local.name || local.identity,
            receivedAt: Date.now(),
          });
          return true;
        } catch {
          return false;
        }
      },
    };
    return () => {
      disposed = true;
      room.off(RoomEvent.DataReceived, receive);
    };
  }, [room]);

  useEffect(() => {
    if (!reactions.length) return;
    const timer = window.setTimeout(
      () => {
        setReactions((current) =>
          current.filter(
            (item) => Date.now() - item.receivedAt < REACTION_DURATION_MS,
          ),
        );
      },
      Math.max(0, reactions[0].receivedAt + REACTION_DURATION_MS - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [reactions]);

  return {
    reactions,
    sendReaction: (reaction: MeetingReactionId) =>
      transport.current?.room === room
        ? transport.current.send(reaction)
        : Promise.resolve(false),
  };
}
