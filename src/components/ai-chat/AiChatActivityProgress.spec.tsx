import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import viMessages from "@/messages/vi.json";
import AiChatActivityProgress, {
  type AiChatActivityProgressProps,
} from "./AiChatActivityProgress";

const defaults: AiChatActivityProgressProps = {
  isStreaming: true,
  hasContent: false,
  status: "ok",
  steps: [],
  startedAt: Date.parse("2026-10-30T05:00:00Z"),
};

function ui(props = defaults, locale = "en") {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "vi" ? viMessages : en}
    >
      <AiChatActivityProgress {...props} />
    </NextIntlClientProvider>
  );
}

describe("AI Chat activity progress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(defaults.startedAt!);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens during a run and reveals a public status progressively without claiming a retrieval", () => {
    render(ui());
    expect(screen.getByRole("button", { name: /Thinking/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparing a response to your question.",
    );
    const animated = screen.getByTestId("activity-animated-text");
    expect(animated.textContent!.length).toBeLessThan(
      "Preparing a response to your question.".length,
    );
    act(() => vi.advanceTimersByTime(2000));
    expect(animated).toHaveTextContent(
      "Preparing a response to your question.",
    );
    expect(screen.getByRole("button", { name: /Thinking/ })).toHaveTextContent(
      "2s",
    );
    expect(
      screen.queryByText("Searching project documents"),
    ).not.toBeInTheDocument();
  });

  it("updates from real steps and switches to writing when answer content arrives", () => {
    const { rerender } = render(ui());
    const steps = [
      {
        kind: "tool" as const,
        label: "Search project documents",
        durationMs: 180,
        count: 3,
      },
    ];
    rerender(ui({ ...defaults, steps }));
    expect(screen.getByText("Search project documents")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Received the tool results. Preparing the answer.",
    );
    rerender(ui({ ...defaults, steps, hasContent: true }));
    expect(screen.getByRole("status")).toHaveTextContent("Writing the answer.");
  });

  it("supports collapse and keeps completed timing stable across rerenders", () => {
    const { rerender } = render(ui());
    fireEvent.click(screen.getByRole("button", { name: /Thinking/ }));
    expect(screen.getByRole("button", { name: /Thinking/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    rerender(
      ui({
        ...defaults,
        isStreaming: false,
        hasContent: true,
        finishedAt: defaults.startedAt! + 3100,
      }),
    );
    expect(screen.getByRole("button", { name: /Processed/ })).toHaveTextContent(
      "3s",
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("button", { name: /Processed/ })).toHaveTextContent(
      "3s",
    );
  });

  it.each(["failed", "cancelled"] as const)(
    "stops animation for %s and preserves the activity history",
    (status) => {
      const { rerender } = render(
        ui({
          ...defaults,
          isStreaming: false,
          status,
          defaultExpanded: true,
          steps: [{ kind: "tool", label: "Search documents", durationMs: 50 }],
        }),
      );
      expect(screen.getByText("Search documents")).toBeVisible();
      expect(
        screen.queryByTestId("activity-animated-text"),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("button")).toHaveTextContent(
        status === "failed" ? "Failed" : "Stopped",
      );
      rerender(
        ui({
          ...defaults,
          isStreaming: false,
          status,
          defaultExpanded: true,
          steps: [],
        }),
      );
      expect(
        screen.queryByText("The response is ready."),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(
          status === "failed"
            ? "The response could not be completed. You can try again."
            : "Response generation was stopped.",
        ),
      ).toBeVisible();
    },
  );

  it("localizes the status and does not reveal a thinking payload", () => {
    render(
      ui(
        {
          ...defaults,
          steps: [
            { kind: "thinking", label: "PRIVATE_REASONING", durationMs: 1 },
          ],
        },
        "vi",
      ),
    );
    expect(screen.getByRole("button")).toHaveTextContent("Đang suy nghĩ");
    expect(screen.queryByText("PRIVATE_REASONING")).not.toBeInTheDocument();
  });

  it("respects reduced motion without starting the typewriter interval", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(ui());
    expect(vi.getTimerCount()).toBe(1);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparing a response to your question.",
    );
    expect(screen.getByTestId("activity-animated-text")).toHaveClass(
      "motion-reduce:hidden",
    );
  });

  it("limits busy state to the active response and cleans up timers on unmount", () => {
    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={en}>
        <AiChatActivityProgress {...defaults} />
        <AiChatActivityProgress
          {...defaults}
          isStreaming={false}
          finishedAt={defaults.startedAt! + 1000}
        />
      </NextIntlClientProvider>,
    );
    const regions = screen.getAllByRole("region", { name: "AI activity" });
    expect(regions[0]).toHaveAttribute("aria-busy", "true");
    expect(regions[1]).toHaveAttribute("aria-busy", "false");
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("wraps long activity labels and keeps historical answers free from invented timing", () => {
    render(
      ui({
        ...defaults,
        isStreaming: false,
        startedAt: undefined,
        defaultExpanded: true,
        steps: [{ kind: "tool", label: "x".repeat(500), durationMs: 42 }],
      }),
    );
    expect(screen.getByText("x".repeat(500))).toHaveClass("break-words");
    expect(screen.getByRole("button")).toHaveTextContent("Activity");
    expect(screen.getByRole("button")).not.toHaveTextContent(/\d+s/);
  });

  it("renders real-time running, completed, and failed step states and localizes canonical SAG tool labels", () => {
    const { rerender } = render(
      ui({
        ...defaults,
        steps: [
          {
            id: "session-context",
            status: "completed",
            kind: "session_context",
            label: "Session Memory (ECCE)",
            durationMs: 38,
            mode: "on",
          },
          {
            id: "model-turn-1",
            status: "completed",
            kind: "thinking",
            label: "Reasoning",
            durationMs: 210,
          },
          {
            id: "tool-call-1",
            status: "running",
            kind: "tool",
            label: "Tìm trong kho tri thức",
            durationMs: 0,
          },
        ],
      }),
    );

    expect(screen.getByText("Session memory (ECCE)")).toBeVisible();
    expect(screen.getByText("Analyzing question & planning")).toBeVisible();
    expect(screen.getByText("Search project knowledge base")).toBeVisible();
    expect(screen.getByText("In progress…")).toBeVisible();
    expect(screen.queryByText("0ms")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Running: Search project knowledge base…",
    );

    rerender(
      ui(
        {
          ...defaults,
          steps: [
            {
              id: "tool-call-1",
              status: "failed",
              kind: "tool",
              label: "Tra cứu thực thể",
              durationMs: 65,
            },
            {
              id: "model-turn-2",
              status: "running",
              kind: "answer",
              label: "Answer Synthesis",
              durationMs: 0,
            },
          ],
        },
        "vi",
      ),
    );

    expect(screen.getByText("Tra cứu thực thể tri thức")).toBeVisible();
    expect(screen.getByText("Thất bại")).toBeVisible();
    expect(screen.getByText("65ms")).toBeVisible();
    expect(
      screen.getByText("Tổng hợp & đối chiếu trích dẫn"),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Đang tổng hợp câu trả lời và đối chiếu trích dẫn…",
    );
  });

  it("renders cognitive phases, localized execute_code sub-tool pills, refs, and retry diagnostics without leaking thinking text", () => {
    render(
      ui({
        ...defaults,
        isStreaming: false,
        defaultExpanded: true,
        steps: [
          {
            id: "model-turn-1",
            status: "completed",
            kind: "thinking",
            label: "PRIVATE_REASONING_SHOULD_HIDE",
            phase: "plan",
            subTools: ["continuum_get_task"],
            durationMs: 420,
          },
          {
            id: "tc-1",
            status: "failed",
            kind: "tool",
            label: "Thực thi truy vấn vận hành",
            retryReason: "invalid_argument",
            count: 0,
            durationMs: 120,
          },
          {
            id: "model-turn-2",
            status: "completed",
            kind: "thinking",
            label: "PRIVATE_REASONING_2",
            phase: "replan_error",
            subTools: ["continuum_list_tasks", "continuum_list_project_members"],
            durationMs: 650,
          },
          {
            id: "tc-2",
            status: "completed",
            kind: "tool",
            label: "Thực thi truy vấn vận hành",
            count: 2,
            subTools: ["continuum_list_tasks", "continuum_list_project_members"],
            refs: ["R1", "R2"],
            durationMs: 310,
          },
          {
            id: "model-turn-3",
            status: "completed",
            kind: "answer",
            label: "Answer Synthesis",
            count: 2,
            verificationStatus: "verified_operational_fast_pass",
            durationMs: 900,
          },
        ],
      }),
    );

    expect(
      screen.queryByText("PRIVATE_REASONING_SHOULD_HIDE"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Adjusting strategy after query error")).toBeVisible();
    expect(
      screen.getByText("Invalid ID/argument — resolving exact ID"),
    ).toBeVisible();
    expect(screen.getAllByText("Query live project workspace").length).toBe(2);
    expect(screen.getAllByText("Tasks").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Members").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("[R1]")).toBeVisible();
    expect(screen.getByText("[R2]")).toBeVisible();
    expect(screen.getByText("Deterministic check verified")).toBeVisible();
  });

  it("renders real streamed/persisted AI reasoning and tool result summaries while keeping raw thinking labels hidden", () => {
    const longThought =
      "Câu hỏi yêu cầu biết dự án này đang làm gì, nên ưu tiên kiểm tra thông tin tổng quan dự án và tài liệu trước thay vì nhảy ngay sang danh sách task. " +
      "Chi tiết kiểm tra thêm ".repeat(28);
    render(
      ui(
        {
          ...defaults,
          isStreaming: false,
          defaultExpanded: true,
          steps: [
            {
              id: "model-turn-1",
              status: "completed",
              kind: "thinking",
              label: "PRIVATE_RAW_LABEL_HIDDEN",
              phase: "plan",
              thought: longThought,
              durationMs: 850,
            },
            {
              id: "tc-1",
              status: "completed",
              kind: "tool",
              label: "Thực thi truy vấn vận hành",
              count: 0,
              subTools: ["continuum_get_project", "continuum_list_documents"],
              resultSummary: "project: Đồ án tốt nghiệp – Kỳ 8 · docs (4)",
              durationMs: 240,
            },
          ],
        },
        "vi",
      ),
    );

    expect(
      screen.queryByText("PRIVATE_RAW_LABEL_HIDDEN"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Có nhật ký tư duy")).toBeVisible();
    expect(screen.getByTestId("step-thought-block")).toHaveTextContent(
      "Câu hỏi yêu cầu biết dự án này đang làm gì",
    );
    const expandBtn = screen.getByRole("button", {
      name: "Xem toàn bộ suy luận",
    });
    expect(expandBtn).toBeVisible();
    fireEvent.click(expandBtn);
    expect(
      screen.getByRole("button", { name: "Thu gọn" }),
    ).toBeVisible();
    expect(screen.getByTestId("step-result-summary")).toHaveTextContent(
      "Thu được: project: Đồ án tốt nghiệp – Kỳ 8 · docs (4)",
    );
    expect(screen.queryByText("0 mục")).not.toBeInTheDocument();
  });

  it("W35-08: displays localized non-sensitive progressPhase during streaming and security-withheld state when revoked", () => {
    const { rerender } = render(
      ui({
        ...defaults,
        progressPhase: "searching_knowledge",
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      en.AiChat.progressSearchingKnowledge,
    );

    rerender(
      ui(
        {
          ...defaults,
          progressPhase: "verifying_answer",
        },
        "vi",
      ),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      viMessages.AiChat.progressVerifyingAnswer,
    );

    rerender(
      ui({
        ...defaults,
        isStreaming: false,
        hasContent: false,
        revokedBySecurityGuard: true,
        defaultExpanded: true,
        finishedAt: defaults.startedAt! + 1200,
      }),
    );
    expect(screen.getByRole("button")).toHaveTextContent(
      en.AiChat.statusSecurityWithheld,
    );
    expect(screen.getByText(en.AiChat.activitySecurityWithheld)).toBeVisible();
    expect(screen.queryByText(en.AiChat.activityNoSteps)).not.toBeInTheDocument();
  });

  it("renders localized labels for Cortex probe kinds and extended SAG tools (R5)", () => {
    render(
      ui(
        {
          ...defaults,
          isStreaming: false,
          hasContent: true,
          defaultExpanded: true,
          steps: [
            {
              id: "p-1",
              status: "completed",
              kind: "tool",
              label: "find_exact",
              probeKind: "exact_grep",
              count: 4,
              durationMs: 42,
            },
            {
              id: "p-2",
              status: "completed",
              kind: "tool",
              label: "Kiểm tra lịch sử thay thế & xung đột",
              probeKind: "lineage_check",
              count: 2,
              durationMs: 65,
            },
            {
              id: "p-3",
              status: "completed",
              kind: "tool",
              label: "outline_document",
              count: 1,
              durationMs: 25,
            },
          ],
        },
        "en",
      ),
    );

    expect(screen.getByText("Exact identifier & clause lookup")).toBeVisible();
    expect(screen.getByText("Verify version lineage & conflicts")).toBeVisible();
    expect(screen.getByText("Inspect document outline")).toBeVisible();
  });

  it("formats >=1000ms durations in seconds, renders Cortex answer verification thoughts and verified badge, and summarizes reasoning/lookup counts", () => {
    render(
      ui(
        {
          ...defaults,
          isStreaming: false,
          hasContent: true,
          defaultExpanded: true,
          steps: [
            {
              id: "model-turn-1",
              status: "completed",
              kind: "thinking",
              label: "Reasoning",
              phase: "plan",
              thought:
                "• Dạng câu hỏi: So sánh & đối chiếu kỹ thuật.\n• Phân rã thành 2 ý cần xác minh.",
              durationMs: 1240,
            },
            {
              id: "probe-1",
              status: "completed",
              kind: "tool",
              label: "Tìm trong kho tri thức",
              count: 8,
              refs: ["1", "4"],
              resultSummary:
                'Truy vấn "Direct KMS vs Envelope Encryption" → 8 đoạn từ Key Management Standard.',
              durationMs: 1496,
            },
            {
              id: "model-turn-2",
              status: "completed",
              kind: "answer",
              label: "Answer Synthesis",
              count: 5,
              verificationStatus: "verified",
              thought:
                "• Nguồn sử dụng: 5 trích dẫn từ 1 tài liệu (Key Management Standard).",
              durationMs: 9899,
            },
          ],
        },
        "vi",
      ),
    );

    expect(screen.getByText("1.2s")).toBeVisible();
    expect(screen.getByText("1.5s")).toBeVisible();
    expect(screen.getByText("9.9s")).toBeVisible();
    expect(screen.getByText("1 bước phân tích · 1 lượt tra cứu")).toBeVisible();
    expect(screen.getByText("Tổng hợp & kiểm chứng")).toBeVisible();
    expect(
      screen.getByText("Đã kiểm chứng số liệu & trích dẫn"),
    ).toBeVisible();
    expect(screen.getByText("[1]")).toBeVisible();
    expect(screen.getByText("[4]")).toBeVisible();
    expect(screen.getAllByTestId("step-thought-block")).toHaveLength(2);
  });
});
