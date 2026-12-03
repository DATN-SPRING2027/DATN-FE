"use client";

import { useEffect, useRef } from "react";
import {
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type Room,
} from "livekit-client";

export default function useMeetingSubscriptions(
  room: Room,
  cameraIdentities: string[],
  screenIdentity?: string,
) {
  const cameraKey = JSON.stringify([...new Set(cameraIdentities)].sort());
  const selection = useRef<{
    cameras: Set<string>;
    screen?: string;
  }>({ cameras: new Set() });
  const reconcile = useRef<(() => void) | null>(null);

  useEffect(() => {
    selection.current = {
      cameras: new Set(JSON.parse(cameraKey) as string[]),
      screen: screenIdentity,
    };
    reconcile.current?.();
  }, [cameraKey, screenIdentity]);

  useEffect(() => {
    const videos = new Map<RemoteTrackPublication, string>();
    const update = (
      publication: RemoteTrackPublication,
      participant: RemoteParticipant,
    ) => {
      const audio = publication.kind === Track.Kind.Audio;
      if (!audio) videos.set(publication, participant.identity);
      const desired =
        audio ||
        (publication.source === Track.Source.Camera &&
          selection.current.cameras.has(participant.identity)) ||
        (publication.source === Track.Source.ScreenShare &&
          selection.current.screen === participant.identity);
      // isDesired includes pending subscriptions, avoiding repeat signaling while a track loads.
      if (publication.isDesired !== desired) publication.setSubscribed(desired);
    };
    const updateParticipant = (participant: RemoteParticipant) => {
      participant.trackPublications.forEach((publication) =>
        update(publication, participant),
      );
    };
    const updateAll = () => room.remoteParticipants.forEach(updateParticipant);
    const removed = (publication: RemoteTrackPublication) => {
      videos.delete(publication);
    };
    const participantLeft = (participant: RemoteParticipant) => {
      videos.forEach((identity, publication) => {
        if (identity === participant.identity) videos.delete(publication);
      });
    };
    const trackChanged = (
      _track: RemoteTrack,
      publication: RemoteTrackPublication,
      participant: RemoteParticipant,
    ) => update(publication, participant);

    room
      .on(RoomEvent.TrackPublished, update)
      .on(RoomEvent.TrackUnpublished, removed)
      .on(RoomEvent.ParticipantConnected, updateParticipant)
      .on(RoomEvent.ParticipantDisconnected, participantLeft)
      .on(RoomEvent.TrackSubscribed, trackChanged)
      .on(RoomEvent.TrackUnsubscribed, trackChanged)
      .on(RoomEvent.Reconnected, updateAll);
    reconcile.current = updateAll;
    // Register first, then scan tracks published before the hook mounted.
    updateAll();
    return () => {
      reconcile.current = null;
      room
        .off(RoomEvent.TrackPublished, update)
        .off(RoomEvent.TrackUnpublished, removed)
        .off(RoomEvent.ParticipantConnected, updateParticipant)
        .off(RoomEvent.ParticipantDisconnected, participantLeft)
        .off(RoomEvent.TrackSubscribed, trackChanged)
        .off(RoomEvent.TrackUnsubscribed, trackChanged)
        .off(RoomEvent.Reconnected, updateAll);
      videos.forEach((_identity, publication) => {
        if (publication.isDesired) publication.setSubscribed(false);
      });
    };
  }, [room]);
}
