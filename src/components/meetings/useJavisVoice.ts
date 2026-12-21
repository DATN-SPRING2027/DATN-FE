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
export type JavisVoiceDetail =
  | "hearing"
  | "waiting_incomplete"
  | "transcribing"
  | "thinking"
  | "querying_project"
  | "searching_docs"
  | "synthesizing"
  | null;
export type JavisScope = "ROOM" | "PRIVATE";
export type JavisPresenceMode =
  | "ACTIVE_COHOST"
  | "ON_DEMAND_MENTION"
  | "SILENT_SCRIBE"
  | "PUSH_TO_TALK";

export const JAVIS_VOICE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  accent: string;
}> = [
  { id: "hai_dang", label: "Hải Đăng", accent: "Nam · Bắc · Tự nhiên" },
  { id: "ngoc_huyen", label: "Ngọc Huyền", accent: "Nữ · Bắc · Tự nhiên" },
  { id: "bao_trang", label: "Bảo Trang", accent: "Nữ · Bắc · Tin tức" },
  { id: "thuy_dung", label: "Thùy Dung", accent: "Nữ · Nam · Tin tức" },
  { id: "quang_son", label: "Quang Sơn", accent: "Nam · Trung · Tự nhiên" },
  { id: "minh_duc", label: "Minh Đức", accent: "Nam · Bắc · Trầm ấm" },
  { id: "thanh_binh", label: "Thanh Bình", accent: "Nam · Nam · Tự nhiên" },
];

export type JavisUiKpiMetric = {
  key: "total" | "done" | "in_progress" | "blocked" | "overdue";
  count: number;
};

export type JavisUiTaskRow = {
  id: string;
  key: string;
  title: string;
  status: string;
  priority?: string;
  dueDate?: string | null;
};

export type JavisUiReceiptItem = {
  tool: string;
  ok: boolean;
  entityKind: "task" | "work_note" | "work_report" | "document" | "other";
  id?: string;
  key?: string;
  title: string;
  status?: string;
  priority?: string;
};

export type JavisUiBlock =
  | { kind: "kpi_strip"; metrics: ReadonlyArray<JavisUiKpiMetric> }
  | {
      kind: "task_list";
      totalShown: number;
      totalAvailable: number;
      items: ReadonlyArray<JavisUiTaskRow>;
    }
  | { kind: "receipt_list"; items: ReadonlyArray<JavisUiReceiptItem> };

export type JavisCompactCitation = {
  ref: string;
  kind: "document" | "operational" | "session";
  title: string;
  subtitle?: string;
  snippet: string;
  documentId?: string;
  tool?: string;
};

export type JavisStagedWrite = {
  name: string;
  args: Record<string, unknown>;
};

export type JavisTurnItem = {
  turnId: string;
  scope: JavisScope;
  speakerId: string;
  speakerName: string;
  query?: string;
  output?: string;
  uiBlocks: ReadonlyArray<JavisUiBlock>;
  citationMap: Readonly<Record<string, JavisCompactCitation>>;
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
  writes: ReadonlyArray<JavisStagedWrite>;
  expiresAt: string;
  status: "pending" | "submitted";
};

export type JavisVoiceController = {
  voiceState: JavisVoiceState;
  voiceDetail: JavisVoiceDetail;
  activeSpeakerId: string | null;
  presenceMode: JavisPresenceMode;
  ttsVoice: string;
  ttsSpeed: number;
  ttsDegraded: boolean;
  liveCaption: string | null;
  pttActive: boolean;
  localMuted: boolean;
  roomTurns: JavisTurnItem[];
  privateTurns: JavisTurnItem[];
  pendingProposal: JavisProposalCardItem | null;
  askJavis: (scope: JavisScope, text: string) => Promise<boolean>;
  decideProposal: (
    scope: JavisScope,
    proposalId: string,
    action: "confirm" | "cancel",
    patchedWrites?: ReadonlyArray<JavisStagedWrite>,
  ) => Promise<boolean>;
  stopJavis: () => Promise<boolean>;
  setJavisConfig: (patch: {
    presenceMode?: JavisPresenceMode;
    voice?: string;
    speed?: number;
  }) => Promise<boolean>;
  setPushToTalk: (active: boolean) => Promise<boolean>;
  toggleLocalMute: () => void;
};

function isObj(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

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
    if (!isObj(raw)) return null;
    if (raw.v !== 1 || typeof raw.type !== "string") return null;
    return raw;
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
        uiBlocks: patch.uiBlocks ?? [],
        citationMap: patch.citationMap ?? {},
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
    ...(patch.uiBlocks !== undefined ? { uiBlocks: patch.uiBlocks } : {}),
    ...(patch.citationMap !== undefined
      ? { citationMap: patch.citationMap }
      : {}),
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
  const [voiceDetail, setVoiceDetail] = useState<JavisVoiceDetail>(null);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [presenceMode, setPresenceMode] =
    useState<JavisPresenceMode>("ACTIVE_COHOST");
  const [ttsVoice, setTtsVoice] = useState<string>("hai_dang");
  const [ttsSpeed, setTtsSpeed] = useState<number>(1.0);
  const [ttsDegraded, setTtsDegraded] = useState<boolean>(false);
  const [liveCaption, setLiveCaption] = useState<string | null>(null);
  const [pttActive, setPttActive] = useState<boolean>(false);
  const [localMuted, setLocalMuted] = useState<boolean>(false);
  const [roomTurns, setRoomTurns] = useState<JavisTurnItem[]>([]);
  const [privateTurns, setPrivateTurns] = useState<JavisTurnItem[]>([]);
  const [pendingProposal, setPendingProposal] =
    useState<JavisProposalCardItem | null>(null);
  const submittedProposalsRef = useRef(new Set<string>());

  useEffect(() => {
    if (!room) return;
    const javisParticipant = room.remoteParticipants?.get("javis");
    if (!javisParticipant?.audioTrackPublications) return;
    for (const pub of javisParticipant.audioTrackPublications.values()) {
      const track = pub.audioTrack as
        | { setVolume?: (volume: number) => void }
        | undefined;
      track?.setVolume?.(localMuted ? 0 : 1);
    }
  }, [room, localMuted]);

  useEffect(() => {
    if (!room) return;
    let disposed = false;

    const receive = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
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
          if (st === "IDLE") {
            setLiveCaption(null);
            setPttActive(false);
          }
          const rawDetail =
            typeof packet.detail === "string" ? packet.detail : null;
          setVoiceDetail(
            st === "IDLE"
              ? null
              : rawDetail === "hearing" ||
                  rawDetail === "waiting_incomplete" ||
                  rawDetail === "transcribing" ||
                  rawDetail === "thinking" ||
                  rawDetail === "querying_project" ||
                  rawDetail === "searching_docs" ||
                  rawDetail === "synthesizing"
                ? rawDetail
                : null,
          );
          setActiveSpeakerId(
            typeof packet.activeSpeakerId === "string"
              ? packet.activeSpeakerId
              : null,
          );
        }
        return;
      }

      if (type === "javis.caption") {
        const sentence =
          typeof packet.sentence === "string" ? packet.sentence.trim() : "";
        if (sentence) {
          setLiveCaption(sentence.slice(0, 320));
        }
        if (typeof packet.ttsDegraded === "boolean") {
          setTtsDegraded(packet.ttsDegraded);
        }
        return;
      }

      if (type === "javis.config") {
        const pm = packet.presenceMode;
        if (
          pm === "ACTIVE_COHOST" ||
          pm === "ON_DEMAND_MENTION" ||
          pm === "SILENT_SCRIBE" ||
          pm === "PUSH_TO_TALK"
        ) {
          setPresenceMode(pm);
        }
        if (typeof packet.voice === "string" && packet.voice.trim()) {
          setTtsVoice(packet.voice.trim());
        }
        if (
          typeof packet.speed === "number" &&
          Number.isFinite(packet.speed)
        ) {
          setTtsSpeed(packet.speed);
        }
        if (typeof packet.ttsDegraded === "boolean") {
          setTtsDegraded(packet.ttsDegraded);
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
          typeof packet.toolName === "string"
            ? packet.toolName
            : "execute_code";
        setVoiceState("THINKING");
        setVoiceDetail(
          toolName === "search_context" ? "searching_docs" : "querying_project",
        );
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
        const writes: JavisStagedWrite[] = Array.isArray(packet.writes)
          ? packet.writes
              .filter(
                (w): w is Record<string, unknown> =>
                  isObj(w) && typeof w.name === "string" && isObj(w.args),
              )
              .map((w) => ({
                name: String(w.name),
                args: w.args as Record<string, unknown>,
              }))
          : [];
        setPendingProposal({
          proposalId,
          turnId,
          scope,
          actorId,
          speakerName,
          summary,
          writes,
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
          ? (packet.citations.filter(isObj) as ReadonlyArray<
              Record<string, unknown>
            >)
          : [];
        const uiBlocks = Array.isArray(packet.uiBlocks)
          ? (packet.uiBlocks.filter(
              (b): b is JavisUiBlock =>
                isObj(b) &&
                (b.kind === "kpi_strip" ||
                  b.kind === "task_list" ||
                  b.kind === "receipt_list"),
            ) as ReadonlyArray<JavisUiBlock>)
          : [];
        const citationMap: Record<string, JavisCompactCitation> = {};
        if (isObj(packet.citationMap)) {
          for (const [key, val] of Object.entries(packet.citationMap)) {
            if (
              isObj(val) &&
              typeof val.ref === "string" &&
              typeof val.title === "string" &&
              (val.kind === "document" ||
                val.kind === "operational" ||
                val.kind === "session")
            ) {
              citationMap[key] = {
                ref: val.ref,
                kind: val.kind,
                title: val.title,
                ...(typeof val.subtitle === "string"
                  ? { subtitle: val.subtitle }
                  : {}),
                snippet: typeof val.snippet === "string" ? val.snippet : "",
                ...(typeof val.documentId === "string"
                  ? { documentId: val.documentId }
                  : {}),
                ...(typeof val.tool === "string" ? { tool: val.tool } : {}),
              };
            }
          }
        }
        setTarget((curr) =>
          upsertTurn(curr, turnId, {
            scope,
            speakerId,
            speakerName,
            output,
            uiBlocks,
            citationMap,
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
      const sent = await sendCommand({
        type: "javis.cmd.ask",
        scope,
        text: trimmed,
      });
      if (sent) {
        setVoiceState("THINKING");
        setVoiceDetail("thinking");
      }
      return sent;
    },
    [sendCommand],
  );

  const decideProposal = useCallback(
    async (
      scope: JavisScope,
      proposalId: string,
      action: "confirm" | "cancel",
      patchedWrites?: ReadonlyArray<JavisStagedWrite>,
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
        ...(patchedWrites && patchedWrites.length > 0
          ? { patchedWrites }
          : {}),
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
    async (): Promise<boolean> => {
      setLiveCaption(null);
      return sendCommand({ type: "javis.cmd.stop" });
    },
    [sendCommand],
  );

  const setJavisConfig = useCallback(
    async (patch: {
      presenceMode?: JavisPresenceMode;
      voice?: string;
      speed?: number;
    }): Promise<boolean> => {
      if (patch.presenceMode) setPresenceMode(patch.presenceMode);
      if (patch.voice) setTtsVoice(patch.voice);
      if (patch.speed !== undefined) setTtsSpeed(patch.speed);
      return sendCommand({
        type: "javis.cmd.set_config",
        ...(patch.presenceMode ? { presenceMode: patch.presenceMode } : {}),
        ...(patch.voice ? { voice: patch.voice } : {}),
        ...(patch.speed !== undefined ? { speed: patch.speed } : {}),
      });
    },
    [sendCommand],
  );

  const setPushToTalk = useCallback(
    async (active: boolean): Promise<boolean> => {
      setPttActive(active);
      return sendCommand({ type: "javis.cmd.ptt", active });
    },
    [sendCommand],
  );

  const toggleLocalMute = useCallback(() => {
    setLocalMuted((prev) => !prev);
  }, []);

  return {
    voiceState,
    voiceDetail,
    activeSpeakerId,
    presenceMode,
    ttsVoice,
    ttsSpeed,
    ttsDegraded,
    liveCaption,
    pttActive,
    localMuted,
    roomTurns,
    privateTurns,
    pendingProposal,
    askJavis,
    decideProposal,
    stopJavis,
    setJavisConfig,
    setPushToTalk,
    toggleLocalMute,
  };
}
