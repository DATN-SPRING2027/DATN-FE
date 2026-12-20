import { describe, expect, it } from "vitest";
import {
  buildProjectCitationHref,
  parseContinuumCitationTarget,
  resolveSessionCitationPreview,
  tokenizeTextWithCitations,
} from "./citation-utils";

describe("tokenizeTextWithCitations", () => {
  it("parses single and compound document & session citations [1], [1, 2], [S1, S2], [1, S1]", () => {
    const tokens = tokenizeTextWithCitations(
      "Quyết định dùng PostgreSQL [1, 2] đã chốt ở phiên trước [S1, S2] và đối chiếu tại [1, S1].",
    );

    const refs = tokens.filter((t) => t.kind !== "text");
    expect(refs).toEqual([
      {
        kind: "citations",
        items: [
          { type: "document", number: 1, label: "1" },
          { type: "document", number: 2, label: "2" },
        ],
      },
      {
        kind: "citations",
        items: [
          { type: "session", ref: "S1", label: "S1" },
          { type: "session", ref: "S2", label: "S2" },
        ],
      },
      {
        kind: "citations",
        items: [
          { type: "document", number: 1, label: "1" },
          { type: "session", ref: "S1", label: "S1" },
        ],
      },
    ]);
  });

  it("ignores bracket patterns inside inline backticks", () => {
    const tokens = tokenizeTextWithCitations(
      "Biến `items[1]` là code, còn bằng chứng nằm ở [1] và `[S1]` không phải link.",
    );
    const citationGroups = tokens.filter((t) => t.kind === "citations");
    expect(citationGroups).toEqual([
      {
        kind: "citations",
        items: [{ type: "document", number: 1, label: "1" }],
      },
    ]);
  });

  it("preserves Markdown links [1](url) and [S1](url) as text while enriching synthetic session excerpts from transcript", () => {
    const tokens = tokenizeTextWithCitations(
      "Xem tài liệu [1](https://continuum.ai/spec) và [S1](https://continuum.ai/session), đối chiếu [2、S2].",
    );
    const citationGroups = tokens.filter((t) => t.kind === "citations");
    expect(citationGroups).toEqual([
      {
        kind: "citations",
        items: [
          { type: "document", number: 2, label: "2" },
          { type: "session", ref: "S2", label: "S2" },
        ],
      },
    ]);

    const messagesById = new Map([
      ["m-u2", { content: "Chốt dùng PostgreSQL + Qdrant cho SAG." }],
    ]);
    expect(
      resolveSessionCitationPreview(
        {
          turnIds: ["m-u2", "m-u1"],
          summaryExcerpt: "Turns #1–#2 · CONFIRMED",
        },
        messagesById,
      ),
    ).toBe("Turns #1–#2 · CONFIRMED — Chốt dùng PostgreSQL + Qdrant cho SAG.");
  });

  it("parses Continuum work_report and work_note citation URIs and builds artifact deep links", () => {
    const projectId = "507f1f77bcf86cd7994390a1";
    const reportId = "507f1f77bcf86cd7994390b2";
    const noteId = "507f1f77bcf86cd7994390c3";

    const parsedReport = parseContinuumCitationTarget({
      documentId: `continuum:work_report:${reportId}`,
    });
    expect(parsedReport).toEqual({
      sourceKind: "work_report",
      entityId: reportId,
      hasExplicitKind: true,
    });
    expect(
      buildProjectCitationHref(
        projectId,
        parsedReport.entityId!,
        parsedReport.sourceKind,
      ),
    ).toBe(`/projects/${projectId}/work-reports?reportId=${reportId}`);

    const parsedNote = parseContinuumCitationTarget({
      documentId: noteId,
      sourceKind: "work_note",
    });
    expect(parsedNote).toEqual({
      sourceKind: "work_note",
      entityId: noteId,
      hasExplicitKind: true,
    });
    expect(
      buildProjectCitationHref(
        projectId,
        parsedNote.entityId!,
        parsedNote.sourceKind,
      ),
    ).toBe(`/projects/${projectId}/work-notes?noteId=${noteId}`);
  });

  it("parses single, compound, and mixed runtime citations [R1], [R1, R2], [1, R1], [r2、S1] while ignoring code/links/invalid tokens", () => {
    const tokens = tokenizeTextWithCitations(
      "Dự án có 4 task [R1], phân bổ chi tiết [R1, R2], đối chiếu tài liệu [1, R1] và ngữ cảnh [r2、S1]. Code `[R1]`, link [R1](https://continuum.ai/ops), [R0] và [README] giữ nguyên text.",
    );

    const citationGroups = tokens.filter((t) => t.kind === "citations");
    expect(citationGroups).toEqual([
      {
        kind: "citations",
        items: [{ type: "runtime", ref: "R1", label: "R1" }],
      },
      {
        kind: "citations",
        items: [
          { type: "runtime", ref: "R1", label: "R1" },
          { type: "runtime", ref: "R2", label: "R2" },
        ],
      },
      {
        kind: "citations",
        items: [
          { type: "document", number: 1, label: "1" },
          { type: "runtime", ref: "R1", label: "R1" },
        ],
      },
      {
        kind: "citations",
        items: [
          { type: "runtime", ref: "R2", label: "R2" },
          { type: "session", ref: "S1", label: "S1" },
        ],
      },
    ]);
  });
});
