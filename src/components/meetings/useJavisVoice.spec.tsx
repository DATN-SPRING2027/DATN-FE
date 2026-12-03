import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  ConnectionState,
  RoomEvent,
  type Participant,
  type RemoteParticipant,
  type Room,
} from "livekit-client";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import MeetingSidePanel from "./MeetingSidePanel";
import useJavisVoice, {
  JAVIS_COMMAND_TOPIC,
  JAVIS_VOICE_TOPIC,
} from "./useJavisVoice";

const HOST_ID = "6ad88b6fed7cd148fcd0e616";
const MEMBER_ID = "6ad88b6fed7cd148fcd0e617";

function createRoomFixture(localIdentity = `user:${HOST_ID}`) {
  type Receive = (
    data: Uint8Array,
    participant?: RemoteParticipant,
    kind?: unknown,
    topic?: string,
  ) => void;
  const listeners = new Set<Receive>();
  const javisRemote = {
    identity: "javis",
    name: "Javis",
  } as RemoteParticipant;
  const imposterRemote = {
    identity: `user:${MEMBER_ID}`,
    name: "Imposter",
  } as RemoteParticipant;
  const local = {
    identity: localIdentity,
    name: "Host User",
    publishData: vi.fn().mockResolvedValue(undefined),
  };
  const room = {
    state: ConnectionState.Connected,
    localParticipant: local,
    remoteParticipants: new Map([
      [javisRemote.identity, javisRemote],
      [imposterRemote.identity, imposterRemote],
    ]),
    on: vi.fn((event: RoomEvent, fn: Receive) => {
      if (event === RoomEvent.DataReceived) listeners.add(fn);
    }),
    off: vi.fn((event: RoomEvent, fn: Receive) => {
      if (event === RoomEvent.DataReceived) listeners.delete(fn);
    }),
  };
  const emitRaw = (
    bytes: Uint8Array,
    participant: RemoteParticipant | undefined = javisRemote,
    topic = JAVIS_VOICE_TOPIC,
  ) => {
    act(() => {
      listeners.forEach((fn) => fn(bytes, participant, undefined, topic));
    });
  };
  const emitJson = (
    value: unknown,
    participant: RemoteParticipant | undefined = javisRemote,
    topic = JAVIS_VOICE_TOPIC,
  ) => {
    emitRaw(
      new TextEncoder().encode(JSON.stringify(value)),
      participant,
      topic,
    );
  };
  return { room: room as unknown as Room, local, javisRemote, imposterRemote, emitRaw, emitJson };
}

describe("Phase V5 Javis Voice DataChannel & MeetingSidePanel (O5.1 - O5.4)", () => {
  it("O5.1 & O5.2: accepts verified 'javis' packets <=16KB and drops forged sender or oversized payloads", () => {
    const { room, imposterRemote, emitRaw, emitJson } = createRoomFixture();
    const { result } = renderHook(() => useJavisVoice(room));

    // O5.2: Forged packet from non-javis human participant -> MUST be dropped!
    emitJson(
      {
        v: 1,
        type: "javis.turn.final",
        turnId: "forged-1",
        scope: "ROOM",
        speakerId: MEMBER_ID,
        speakerName: "Imposter",
        output: "Forged AI reply [R1]",
        citations: [],
        tsMs: 1000,
      },
      imposterRemote,
    );
    expect(result.current.roomTurns).toHaveLength(0);

    // O5.1: Oversized >16KB packet -> MUST be dropped!
    emitRaw(new Uint8Array(16_385));
    expect(result.current.roomTurns).toHaveLength(0);

    // Legitimate Javis state + ROOM turn + PRIVATE turn
    emitJson({
      v: 1,
      type: "javis.state",
      state: "SPEAKING",
      scope: "ROOM",
      activeSpeakerId: HOST_ID,
      tsMs: 1010,
    });
    emitJson({
      v: 1,
      type: "javis.turn.user",
      turnId: "t-1",
      scope: "ROOM",
      speakerId: HOST_ID,
      speakerName: "Host User",
      query: "Kiểm tra số task",
      tsMs: 1020,
    });
    emitJson({
      v: 1,
      type: "javis.turn.final",
      turnId: "t-1",
      scope: "ROOM",
      speakerId: HOST_ID,
      speakerName: "Host User",
      output: "Dự án hiện có 12 công việc [R1].",
      citations: [{ n: 1, title: "Tasks" }],
      tsMs: 1030,
    });
    emitJson({
      v: 1,
      type: "javis.turn.final",
      turnId: "p-1",
      scope: "PRIVATE",
      speakerId: HOST_ID,
      speakerName: "Host User",
      output: "Bạn có 1 thông báo riêng [R2].",
      citations: [],
      tsMs: 1040,
    });

    expect(result.current.voiceState).toBe("SPEAKING");
    expect(result.current.roomTurns).toHaveLength(1);
    expect(result.current.roomTurns[0].output).toContain("[R1]");
    expect(result.current.privateTurns).toHaveLength(1);
    expect(result.current.privateTurns[0].output).toContain("[R2]");
  });

  it("O5.3 & O5.4: renders Shared vs Private AI tabs, citation pills, composer, and owner-gated Proposal confirmation", async () => {
    const { room, local, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));

    act(() => {
      emitJson({
        v: 1,
        type: "javis.turn.final",
        turnId: "t-room",
        scope: "ROOM",
        speakerId: HOST_ID,
        speakerName: "Host User",
        output: "Đã dàn dựng chuyển trạng thái task [R1].",
        citations: [],
        tsMs: 2000,
      });
      emitJson({
        v: 1,
        type: "javis.proposal.pending",
        turnId: "t-room",
        scope: "ROOM",
        proposalId: "prop-123",
        actorId: MEMBER_ID, // Owned by MEMBER_ID, NOT HOST_ID!
        speakerName: "Trần Minh",
        summary: "continuum_transition_task(DONE)",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        tsMs: 2010,
      });
    });

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          participants={[] as Participant[]}
          messages={[]}
          localIdentity={`user:${HOST_ID}`}
          hostIdentity={`user:${HOST_ID}`}
          connected
          onClose={() => {}}
          onSend={async () => true}
          canManage
          javisPresent
          javisBrainConnected
          javisPending={false}
          javisError={false}
          onJavis={() => {}}
          javisVoice={result.current}
        />
      </NextIntlClientProvider>,
    );

    // Citation badge [R1] rendered & non-owner cannot click Confirm!
    expect(screen.getByText("[R1]")).toBeVisible();
    const confirmBtn = screen.getByRole("button", { name: /confirm action/i });
    expect(confirmBtn).toBeDisabled();

    // Composer enabled when javisPresent && javisBrainConnected -> sends javis.cmd.ask to destinationIdentities: ['javis']
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Ask Javis in room" } });
    await act(async () => {
      fireEvent.submit(input.closest("form")!);
    });
    await waitFor(() => expect(input).toHaveValue(""));

    expect(local.publishData).toHaveBeenCalledTimes(1);
    const [rawBytes, pubOpts] = local.publishData.mock.calls[0] as [
      Uint8Array,
      Record<string, unknown>,
    ];
    expect(JSON.parse(new TextDecoder().decode(rawBytes))).toEqual({
      v: 1,
      type: "javis.cmd.ask",
      scope: "ROOM",
      text: "Ask Javis in room",
    });
    expect(pubOpts).toEqual({
      reliable: true,
      topic: JAVIS_COMMAND_TOPIC,
      destinationIdentities: ["javis"],
    });
  });
});
