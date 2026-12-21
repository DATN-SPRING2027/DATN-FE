import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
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
import MeetingSidePanel from "../MeetingSidePanel";
import MeetingVideoTile from "../MeetingVideoTile";
import useJavisVoice, {
  JAVIS_COMMAND_TOPIC,
  JAVIS_VOICE_TOPIC,
} from "../useJavisVoice";
import JavisFloatingHud from "./JavisFloatingHud";

const HOST_ID = "6ad88b6fed7cd148fcd0e616";
const PROJECT_ID = "6ad88b71ed7cd148fcd0e620";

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
  const local = {
    identity: localIdentity,
    name: "Host User",
    publishData: vi.fn().mockResolvedValue(undefined),
  };
  const room = {
    state: ConnectionState.Connected,
    localParticipant: local,
    remoteParticipants: new Map([[javisRemote.identity, javisRemote]]),
    on: vi.fn((event: RoomEvent, fn: Receive) => {
      if (event === RoomEvent.DataReceived) listeners.add(fn);
    }),
    off: vi.fn((event: RoomEvent, fn: Receive) => {
      if (event === RoomEvent.DataReceived) listeners.delete(fn);
    }),
  };
  const emitJson = (value: unknown) => {
    act(() => {
      listeners.forEach((fn) =>
        fn(
          new TextEncoder().encode(JSON.stringify(value)),
          javisRemote,
          undefined,
          JAVIS_VOICE_TOPIC,
        ),
      );
    });
  };
  return { room: room as unknown as Room, local, emitJson };
}

describe("Phase U2 & U3 JARVIS Rich Agent UI, Editable Drafts & Zero Cross-Impact (OU.2 - OU.3)", () => {
  it("OU.2a: supports inline editing on JavisDraftCard, layered Escape without closing SidePanel, and sends patchedWrites", async () => {
    const { room, local, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));
    const onClosePanel = vi.fn();

    emitJson({
      v: 1,
      type: "javis.proposal.pending",
      turnId: "t-draft",
      scope: "ROOM",
      proposalId: "prop-edit-1",
      actorId: HOST_ID,
      speakerName: "Host User",
      summary: "continuum_create_task(Sửa lỗi viên bay)",
      writes: [
        {
          name: "continuum_create_task",
          args: {
            projectId: PROJECT_ID,
            title: "Sửa lỗi viên bay",
            type: "BUG",
            priority: "MEDIUM",
            dueDate: "2026-12-10",
          },
        },
      ],
      expiresAt: new Date(Date.now() + 540_000).toISOString(),
      tsMs: 1000,
    });

    const { rerender } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
          participants={[] as Participant[]}
          messages={[]}
          localIdentity={`user:${HOST_ID}`}
          hostIdentity={`user:${HOST_ID}`}
          connected
          onClose={onClosePanel}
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

    // Structured Task Draft renders human title + quick edit button
    expect(screen.getByText("Sửa lỗi viên bay")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /quick edit/i }));

    const titleInput = screen.getByLabelText(/draft title/i);
    fireEvent.change(titleInput, { target: { value: "Sửa lỗi cổng VNPAY" } });

    // Pressing Escape inside inline edit exits edit mode WITHOUT closing MeetingSidePanel!
    fireEvent.keyDown(titleInput, { key: "Escape" });
    expect(onClosePanel).not.toHaveBeenCalled();

    // Re-open quick edit, update title & priority, and confirm with patchedWrites
    fireEvent.click(screen.getByRole("button", { name: /quick edit/i }));
    const titleInput2 = screen.getByLabelText(/draft title/i);
    fireEvent.change(titleInput2, { target: { value: "Sửa lỗi cổng VNPAY" } });
    const prioritySelect = screen.getByLabelText(/priority/i);
    fireEvent.change(prioritySelect, { target: { value: "HIGH" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /save & confirm/i }));
    });

    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
          participants={[] as Participant[]}
          messages={[]}
          localIdentity={`user:${HOST_ID}`}
          hostIdentity={`user:${HOST_ID}`}
          connected
          onClose={onClosePanel}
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

    expect(local.publishData).toHaveBeenCalledTimes(1);
    const [rawBytes, opts] = local.publishData.mock.calls[0] as [
      Uint8Array,
      Record<string, unknown>,
    ];
    const sent = JSON.parse(new TextDecoder().decode(rawBytes)) as Record<
      string,
      unknown
    >;
    expect(opts.topic).toBe(JAVIS_COMMAND_TOPIC);
    expect(sent).toMatchObject({
      v: 1,
      type: "javis.cmd.proposal_action",
      proposalId: "prop-edit-1",
      action: "confirm",
      patchedWrites: [
        {
          name: "continuum_create_task",
          args: expect.objectContaining({
            title: "Sửa lỗi cổng VNPAY",
            priority: "HIGH",
          }),
        },
      ],
    });
  });

  it("OU.2b: renders KPI strip, compact task list, in-panel CitationQuickPeek, and enforces target='_blank' on all deep links", () => {
    const { room, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));
    const onClosePanel = vi.fn();

    emitJson({
      v: 1,
      type: "javis.turn.final",
      turnId: "t-rich-1",
      scope: "ROOM",
      speakerId: HOST_ID,
      speakerName: "Host User",
      output: "Sprint 4 đạt tiến độ tốt [1, R1].",
      uiBlocks: [
        {
          kind: "kpi_strip",
          metrics: [
            { key: "total", count: 24 },
            { key: "done", count: 16 },
            { key: "in_progress", count: 6 },
            { key: "blocked", count: 2 },
          ],
        },
        {
          kind: "task_list",
          totalShown: 1,
          totalAvailable: 2,
          items: [
            {
              id: "6ad88b71ed7cd148fcd0e688",
              key: "BE-114",
              title: "Cập nhật đối soát VNPAY",
              status: "BLOCKED",
              priority: "HIGH",
            },
          ],
        },
      ],
      citationMap: {
        "1": {
          ref: "1",
          kind: "document",
          title: "Payment Architecture Spec",
          subtitle: "3.2 Timeout Policy",
          snippet: "Auto-reconcile all transactions exceeding 15s.",
          documentId: "6ad88b71ed7cd148fcd0e699",
        },
        R1: {
          ref: "R1",
          kind: "operational",
          title: "project task summary",
          tool: "continuum_get_project_task_summary",
          snippet: '{"total":24,"done":16}',
        },
      },
      citations: [],
      tsMs: 2000,
    });

    const { container } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
          participants={[] as Participant[]}
          messages={[]}
          localIdentity={`user:${HOST_ID}`}
          hostIdentity={`user:${HOST_ID}`}
          connected
          onClose={onClosePanel}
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

    // Zero-CLS layout locks on outer <aside>
    const aside = container.querySelector("aside")!;
    expect(aside.className).toContain("overflow-hidden");
    expect(aside.className).toContain("xl:w-80");
    expect(aside.className).toContain("xl:max-w-80");

    // KPI & Task list rendered
    expect(screen.getByText("24")).toBeVisible();
    expect(screen.getByText("BE-114")).toBeVisible();

    // Click [1] citation chip -> opens Quick-Peek inside panel
    fireEvent.click(screen.getByRole("button", { name: "[1]" }));
    expect(screen.getByText("Payment Architecture Spec")).toBeVisible();
    expect(
      screen.getByText("Auto-reconcile all transactions exceeding 15s."),
    ).toBeVisible();

    // Every anchor inside MeetingSidePanel MUST open in a new tab so WebRTC never disconnects!
    const anchors = Array.from(container.querySelectorAll("a"));
    expect(anchors.length).toBeGreaterThan(0);
    for (const a of anchors) {
      expect(a).toHaveAttribute("target", "_blank");
      expect(a.getAttribute("rel")).toContain("noopener");
    }

    // Pressing Escape closes Quick-Peek FIRST without closing MeetingSidePanel!
    fireEvent.keyDown(aside, { key: "Escape" });
    expect(onClosePanel).not.toHaveBeenCalled();
  });

  it("OU.3: JavisFloatingHud alerts closed-panel owner of pending drafts with 0 layout impact and MeetingVideoTile shows live voice status", () => {
    const { room, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));
    const onOpenJavis = vi.fn();

    emitJson({
      v: 1,
      type: "javis.state",
      state: "SPEAKING",
      scope: "ROOM",
      activeSpeakerId: HOST_ID,
      tsMs: 3000,
    });
    emitJson({
      v: 1,
      type: "javis.proposal.pending",
      turnId: "t-hud",
      scope: "ROOM",
      proposalId: "prop-hud-1",
      actorId: HOST_ID,
      speakerName: "Host User",
      summary: "continuum_create_task(Kiểm tra bảo mật)",
      writes: [
        {
          name: "continuum_create_task",
          args: { projectId: PROJECT_ID, title: "Kiểm tra bảo mật" },
        },
      ],
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      tsMs: 3010,
    });

    const fakeJavisParticipant = {
      identity: "javis",
      name: "Javis",
      isLocal: false,
      isSpeaking: true,
      isMicrophoneEnabled: true,
      attributes: {},
      getTrackPublication: () => undefined,
    } as unknown as Participant;

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <div>
          <JavisFloatingHud
            visible
            localIdentity={`user:${HOST_ID}`}
            javisVoice={result.current}
            onOpenPanel={onOpenJavis}
          />
          <MeetingVideoTile
            participant={fakeJavisParticipant}
            javisBrainConnected
            javisVoiceState="SPEAKING"
          />
        </div>
      </NextIntlClientProvider>,
    );

    // MeetingVideoTile shows live speaking state instead of hardcoded disconnected label!
    expect(
      screen.queryByText(/AI processing not connected/i),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText(/speaking/i).length).toBeGreaterThanOrEqual(1);

    // Floating HUD displays draft action button and triggers onOpenJavis on click
    fireEvent.click(screen.getByRole("button", { name: /review draft/i }));
    expect(onOpenJavis).toHaveBeenCalledOnce();
  });

  it("PR #176 P1a: preserves untouched task fields on plain confirmation (priority-only update never invents title/TASK/null dueDate)", async () => {
    const { room, local, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));

    emitJson({
      v: 1,
      type: "javis.proposal.pending",
      turnId: "t-prio-only",
      scope: "ROOM",
      proposalId: "prop-prio-only",
      actorId: HOST_ID,
      speakerName: "Host User",
      summary: "continuum_update_task(HIGH)",
      writes: [
        {
          name: "continuum_update_task",
          args: {
            projectId: PROJECT_ID,
            taskId: "6ad88b71ed7cd148fcd0e688",
            priority: "HIGH",
          },
        },
      ],
      expiresAt: new Date(Date.now() + 540_000).toISOString(),
      tsMs: 4000,
    });

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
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

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /confirm action/i }));
    });

    expect(local.publishData).toHaveBeenCalledTimes(1);
    const [rawBytes] = local.publishData.mock.calls[0] as [Uint8Array];
    const sent = JSON.parse(new TextDecoder().decode(rawBytes)) as Record<
      string,
      unknown
    >;
    expect(sent).toEqual({
      v: 1,
      type: "javis.cmd.proposal_action",
      scope: "ROOM",
      proposalId: "prop-prio-only",
      action: "confirm",
    });
    expect("patchedWrites" in sent).toBe(false);
  });

  it("PR #176 P1b & P1c: blocks empty batch selection in Quick edit and keeps edits pinned to their original batch index", async () => {
    const { room, local, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));

    emitJson({
      v: 1,
      type: "javis.proposal.pending",
      turnId: "t-batch",
      scope: "ROOM",
      proposalId: "prop-batch-2",
      actorId: HOST_ID,
      speakerName: "Host User",
      summary: "2 tasks",
      writes: [
        {
          name: "continuum_create_task",
          args: {
            projectId: PROJECT_ID,
            title: "First task A",
            priority: "LOW",
          },
        },
        {
          name: "continuum_create_task",
          args: {
            projectId: PROJECT_ID,
            title: "Second task B",
            priority: "HIGH",
          },
        },
      ],
      expiresAt: new Date(Date.now() + 540_000).toISOString(),
      tsMs: 5000,
    });

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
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

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);

    // Edit item 0 title, go back, then deselect BOTH -> both Confirm and Quick edit are disabled!
    fireEvent.click(screen.getByRole("button", { name: /quick edit/i }));
    fireEvent.change(screen.getByLabelText(/draft title/i), {
      target: { value: "Edited item 0 only" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^back$/i }));

    const liveCheckboxes = screen.getAllByRole("checkbox");
    fireEvent.click(liveCheckboxes[0]);
    fireEvent.click(liveCheckboxes[1]);
    expect(screen.getByRole("button", { name: /confirm action/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /quick edit/i })).toBeDisabled();

    // Re-select ONLY item 1 (item 0 stays deselected) -> item 1 MUST keep its own original title & priority!
    fireEvent.click(liveCheckboxes[1]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /confirm action/i }));
    });

    expect(local.publishData).toHaveBeenCalledTimes(1);
    const [rawBytes] = local.publishData.mock.calls[0] as [Uint8Array];
    const sent = JSON.parse(new TextDecoder().decode(rawBytes)) as {
      patchedWrites?: Array<{ name: string; args: Record<string, unknown> }>;
    };
    expect(sent.patchedWrites).toEqual([
      {
        name: "continuum_create_task",
        args: {
          projectId: PROJECT_ID,
          title: "Second task B",
          priority: "HIGH",
        },
      },
    ]);
  });

  it("PR #176 P2: renders failed writes in receipt_list as Failed instead of completed green checks", () => {
    const { room, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));

    emitJson({
      v: 1,
      type: "javis.turn.final",
      turnId: "t-receipt-mixed",
      scope: "ROOM",
      speakerId: HOST_ID,
      speakerName: "Host User",
      output: "Batch finished with 1 success and 1 failure [R1].",
      uiBlocks: [
        {
          kind: "receipt_list",
          items: [
            {
              tool: "continuum_create_task",
              ok: true,
              entityKind: "task",
              key: "BE-201",
              title: "Created cleanly",
            },
            {
              tool: "continuum_transition_task",
              ok: false,
              entityKind: "task",
              key: "BE-202",
              title: "Invalid transition",
            },
          ],
        },
      ],
      citationMap: {},
      citations: [],
      tsMs: 6000,
    });

    const { container } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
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

    expect(screen.getByText("Created cleanly")).toBeVisible();
    expect(screen.getByText("Invalid transition")).toBeVisible();
    expect(screen.getByText("Failed")).toBeVisible();
    // Only the successful item should get an external link; the failed item must not!
    const anchors = container.querySelectorAll("a");
    expect(anchors).toHaveLength(1);
  });

  it("auto-selects the Only you tab when opening MeetingSidePanel with an owned PRIVATE pending draft", () => {
    const { room, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));

    emitJson({
      v: 1,
      type: "javis.proposal.pending",
      turnId: "t-priv-draft",
      scope: "PRIVATE",
      proposalId: "prop-private-99",
      actorId: HOST_ID,
      speakerName: "Host User",
      summary: "continuum_create_task(Kiểm thử Javis Hải Đăng)",
      writes: [
        {
          name: "continuum_create_task",
          args: {
            projectId: PROJECT_ID,
            title: "Kiểm thử Javis Hải Đăng",
            type: "TASK",
            priority: "MEDIUM",
          },
        },
      ],
      expiresAt: new Date(Date.now() + 540_000).toISOString(),
      tsMs: 7000,
    });

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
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

    const onlyYouBtn = screen.getByRole("button", { name: /only you/i });
    expect(onlyYouBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Kiểm thử Javis Hải Đăng")).toBeVisible();
  });

  it("renders unmistakable live THINKING spinner and phase detail on MeetingVideoTile", () => {
    const fakeJavisParticipant = {
      identity: "javis",
      name: "Javis",
      isLocal: false,
      isSpeaking: false,
      isMicrophoneEnabled: true,
      attributes: {},
      getTrackPublication: () => undefined,
    } as unknown as Participant;

    const { container } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingVideoTile
          participant={fakeJavisParticipant}
          javisBrainConnected
          javisVoiceState="THINKING"
          javisVoiceDetail="querying_project"
        />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByText(/Querying live project records/i),
    ).toBeVisible();
    expect(container.querySelector(".animate-spin")).not.toBeNull();
  });

  it("Meet AI v2: renders live synchronized captions, waiting_incomplete state, consent notice, presence/voice controls, and sends javis.cmd.set_config", async () => {
    const { room, local, emitJson } = createRoomFixture(`user:${HOST_ID}`);
    const { result } = renderHook(() => useJavisVoice(room));

    // 1. Emit waiting_incomplete -> HUD displays waiting-for-completion label
    emitJson({
      v: 1,
      type: "javis.state",
      state: "LISTENING",
      detail: "waiting_incomplete",
      tsMs: 1000,
    });
    const { rerender } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <JavisFloatingHud
          visible
          localIdentity={`user:${HOST_ID}`}
          javisVoice={result.current}
          onOpenPanel={() => {}}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(/Waiting for you to finish/i)).toBeVisible();

    // 2. Emit SPEAKING + javis.caption -> HUD shows live synchronized caption strip
    emitJson({
      v: 1,
      type: "javis.state",
      state: "SPEAKING",
      tsMs: 2000,
    });
    emitJson({
      v: 1,
      type: "javis.caption",
      turnId: "t-cap-1",
      sentence: "Project has 4 open tasks with 2 high-priority blockers.",
      index: 0,
      ttsDegraded: false,
      tsMs: 2050,
    });
    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <JavisFloatingHud
          visible
          localIdentity={`user:${HOST_ID}`}
          javisVoice={result.current}
          onOpenPanel={() => {}}
        />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByText("Project has 4 open tasks with 2 high-priority blockers."),
    ).toBeVisible();

    // 3. Side panel shows audio privacy consent notice and sends javis.cmd.set_config on mode/voice change
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeetingSidePanel
          panel="javis"
          projectId={PROJECT_ID}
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
    expect(screen.getByText(/raw audio is never recorded/i)).toBeVisible();

    const modeSelect = screen.getByLabelText(/Presence mode/i);
    await act(async () => {
      fireEvent.change(modeSelect, { target: { value: "ON_DEMAND_MENTION" } });
    });
    const voiceSelect = screen.getByLabelText(/Voice/i);
    await act(async () => {
      fireEvent.change(voiceSelect, { target: { value: "ngoc_huyen" } });
    });

    const sentPackets = local.publishData.mock.calls.map(([bytes, opts]) => ({
      topic: opts?.topic,
      body: JSON.parse(new TextDecoder().decode(bytes as Uint8Array)),
    }));
    expect(sentPackets).toContainEqual({
      topic: JAVIS_COMMAND_TOPIC,
      body: {
        v: 1,
        type: "javis.cmd.set_config",
        presenceMode: "ON_DEMAND_MENTION",
      },
    });
    expect(sentPackets).toContainEqual({
      topic: JAVIS_COMMAND_TOPIC,
      body: {
        v: 1,
        type: "javis.cmd.set_config",
        voice: "ngoc_huyen",
      },
    });
  });
});
