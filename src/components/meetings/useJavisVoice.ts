"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  RoomEvent,
  type RemoteParticipant,
  type Room,
} from "livekit-client";

export const JAVIS_VOICE_TOPIC = "javis.voice.v1";
export const JAVIS_COMMAND_TOPIC = "javis.cmd.v1";
const MAX_VOICE_PACKET_BYTES = 16_384;

export type JavisVoiceState = "IDLE" | "LISTENING" | "THINKING" | "SPEAKING";
export type JavisScope = "ROOM" | "PRIVATE";

export type JavisTurnItem = {
  turnId: string;
  scope: JavisScope;
  speakerId: string;
  speakerName: string;
  query?: string;
  output?: string;
  citations: ReadonlyArray<Record<string, unknown>>;
  toolName?: string;
  tsMs: number;
};

export type JavisProposalCardItem = {
  proposalId: string;
  turnId: string;
  scope: JavisScope;
  actorId: string;
  speakerName: string;
  summary: string;
  expiresAt: string;
  status: "pending" | "submitted";
};

export type JavisVoiceController = {
  voiceState: JavisVoiceState;
  activeSpeakerId: string | null;
  roomTurns: JavisTurnItem[];
  privateTurns: JavisTurnItem[];
  pendingProposal: JavisProposalCardItem | null;
  askJavis: (scope: JavisScope, text: string) => Promise<boolean>;
  decideProposal: (
    scope: JavisScope,
    proposalId: string,
    action: "confirm" | "cancel",
  ) => Promise<boolean>;
  stopJavis: () => Promise<boolean>;
};

function decodeJavisPacket(
  payload: Uint8Array,
): Record<string, unknown> | null {
  if (payload.byteLength === 0 || payload.byteLength > MAX_VOICE_PACKET_BYTES) {
    return null;
  }
  try {
    const raw: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(payload),
    );
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const obj = raw as Record<string, unknown>;
    if (obj.v !== 1 || typeof obj.type !== "string") return null;
    return obj;
  } catch {
    return null;
  }
}

function upsertTurn(
  list: JavisTurnItem[],
  turnId: string,
  patch: Partial<JavisTurnItem> & {
    scope: JavisScope;
    speakerId: string;
    speakerName: string;
    tsMs: number;
  },
): JavisTurnItem[] {
  const idx = list.findIndex((item) => item.turnId === turnId);
  if (idx === -1) {
    return [
      ...list,
      {
        turnId,
        scope: patch.scope,
        speakerId: patch.speakerId,
        speakerName: patch.speakerName,
        query: patch.query,
        output: patch.output,
        citations: patch.citations ?? [],
        toolName: patch.toolName,
        tsMs: patch.tsMs,
      },
    ].slice(-80);
  }
  const next = [...list];
  const existing = next[idx];
  next[idx] = {
    ...existing,
    ...(patch.query !== undefined ? { query: patch.query } : {}),
    ...(patch.output !== undefined ? { output: patch.output } : {}),
    ...(patch.citations !== undefined ? { citations: patch.citations } : {}),
    ...(patch.toolName !== undefined ? { toolName: patch.toolName } : {}),
    tsMs: Math.max(existing.tsMs, patch.tsMs),
  };
  return next;
}

export default function useJavisVoice(
  room: Room | null,
): JavisVoiceController {
  const [voiceState, setVoiceState] = useState<JavisVoiceState>("IDLE");
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [roomTurns, setRoomTurns] = useState<JavisTurnItem[]>([]);
  const [privateTurns, setPrivateTurns] = useState<JavisTurnItem[]>([]);
  const [pendingProposal, setPendingProposal] =
    useState<JavisProposalCardItem | null>(null);
  const submittedProposalsRef = useRef(new Set<string>());

  useEffect(() => {
    if (!room) return;
    let disposed = false;

    const receive = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
      // O5.2: Reject any packet not originating from SFU-verified remote participant "javis"!
      if (
        disposed ||
        topic !== JAVIS_VOICE_TOPIC ||
        !participant ||
        participant.identity !== "javis" ||
        room.remoteParticipants.get("javis") !== participant
      ) {
        return;
      }

      const packet = decodeJavisPacket(payload);
      if (!packet) return;

      const type = packet.type;
      const scope: JavisScope =
        packet.scope === "PRIVATE" ? "PRIVATE" : "ROOM";
      const tsMs =
        typeof packet.tsMs === "number" && Number.isFinite(packet.tsMs)
          ? packet.tsMs
          : Date.now();

      if (type === "javis.state") {
        const st = packet.state;
        if (
          st === "IDLE" ||
          st === "LISTENING" ||
          st === "THINKING" ||
          st === "SPEAKING"
        ) {
          setVoiceState(st);
          setActiveSpeakerId(
            typeof packet.activeSpeakerId === "string"
              ? packet.activeSpeakerId
              : null,
          );
        }
        return;
      }

      const turnId =
        typeof packet.turnId === "string" && packet.turnId.length <= 100
          ? packet.turnId
          : "";
      if (!turnId) return;

      const speakerId =
        typeof packet.speakerId === "string" ? packet.speakerId : "";
      const speakerName =
        typeof packet.speakerName === "string" && packet.speakerName.trim()
          ? packet.speakerName.trim()
          : "Participant";
      const setTarget = scope === "PRIVATE" ? setPrivateTurns : setRoomTurns;

      if (type === "javis.turn.user") {
        const query =
          typeof packet.query === "string" ? packet.query.slice(0, 2000) : "";
        if (!query) return;
        setTarget((curr) =>
          upsertTurn(curr, turnId, {
            scope,
            speakerId,
            speakerName,
            query,
            tsMs,
          }),
        );
        return;
      }

      if (type === "javis.tool.status") {
        const toolName =
          typeof packet.toolName === "string" ? packet.toolName : "execute_code";
        setTarget((curr) =>
          upsertTurn(curr, turnId, {
            scope,
            speakerId,
            speakerName,
            toolName,
            tsMs,
          }),
        );
        return;
      }

      if (type === "javis.proposal.pending") {
        const proposalId =
          typeof packet.proposalId === "string" ? packet.proposalId : "";
        const actorId =
          typeof packet.actorId === "string" ? packet.actorId : speakerId;
        const summary =
          typeof packet.summary === "string"
            ? packet.summary
            : "Staged operational action";
        const expiresAt =
          typeof packet.expiresAt === "string" ? packet.expiresAt : "";
        if (!proposalId || !actorId) return;
        setPendingProposal({
          proposalId,
          turnId,
          scope,
          actorId,
          speakerName,
          summary,
          expiresAt,
          status: submittedProposalsRef.current.has(proposalId)
            ? "submitted"
            : "pending",
        });
        return;
      }

      if (type === "javis.turn.final") {
        const output =
          typeof packet.output === "string" ? packet.output.slice(0, 8000) : "";
        if (!output) return;
        const citations = Array.isArray(packet.citations)
          ? (packet.citations.filter(
              (c): c is Record<string, unknown> =>
                Boolean(c) && typeof c === "object" && !Array.isArray(c),
            ) as ReadonlyArray<Record<string, unknown>>)
          : [];
        setTarget((curr) =>
          upsertTurn(curr, turnId, {
            scope,
            speakerId,
            speakerName,
            output,
            citations,
            toolName: undefined,
            tsMs,
          }),
        );
      }
    };

    room.on(RoomEvent.DataReceived, receive);
    return () => {
      disposed = true;
      room.off(RoomEvent.DataReceived, receive);
    };
  }, [room]);

  const sendCommand = useCallback(
    async (payload: Record<string, unknown>): Promise<boolean> => {
      if (!room || room.state !== ConnectionState.Connected) return false;
      try {
        await room.localParticipant.publishData(
          new TextEncoder().encode(JSON.stringify({ v: 1, ...payload })),
          {
            reliable: true,
            topic: JAVIS_COMMAND_TOPIC,
            destinationIdentities: ["javis"],
          },
        );
        return true;
      } catch {
        return false;
      }
    },
    [room],
  );

  const askJavis = useCallback(
    async (scope: JavisScope, text: string): Promise<boolean> => {
      const trimmed = text.trim();
      if (!trimmed || trimmed.length > 2000) return false;
      return sendCommand({
        type: "javis.cmd.ask",
        scope,
        text: trimmed,
      });
    },
    [sendCommand],
  );

  const decideProposal = useCallback(
    async (
      scope: JavisScope,
      proposalId: string,
      action: "confirm" | "cancel",
    ): Promise<boolean> => {
      if (!proposalId || submittedProposalsRef.current.has(proposalId)) {
        return false;
      }
      submittedProposalsRef.current.add(proposalId);
      setPendingProposal((curr) =>
        curr && curr.proposalId === proposalId
          ? { ...curr, status: "submitted" }
          : curr,
      );
      const sent = await sendCommand({
        type: "javis.cmd.proposal_action",
        scope,
        proposalId,
        action,
      });
      if (!sent) {
        submittedProposalsRef.current.delete(proposalId);
        setPendingProposal((curr) =>
          curr && curr.proposalId === proposalId
            ? { ...curr, status: "pending" }
            : curr,
        );
      } else {
        setPendingProposal((curr) =>
          curr && curr.proposalId === proposalId ? null : curr,
        );
      }
      return sent;
    },
    [sendCommand],
  );

  const stopJavis = useCallback(
    async (): Promise<boolean> => sendCommand({ type: "javis.cmd.stop" }),
    [sendCommand],
  );

  return {
    voiceState,
    activeSpeakerId,
    roomTurns,
    privateTurns,
    pendingProposal,
    askJavis,
    decideProposal,
    stopJavis,
  };
}
