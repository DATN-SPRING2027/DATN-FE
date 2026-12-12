import { describe, expect, it } from "vitest";
import {
  MAX_RETURN_URL_LENGTH,
  buildAiChatHref,
  buildDocumentHref,
  buildHandoverHref,
  buildKnowledgeUniverseHref,
  buildTaskHref,
  buildWorkNotesHref,
  buildWorkReportHref,
  sanitizeReturnUrl,
} from "./context-links";

const FALLBACK = "/projects/proj-1/work";

describe("sanitizeReturnUrl", () => {
  it("allows valid internal workspace paths and preserves query params", () => {
    expect(sanitizeReturnUrl("/projects/proj-1/work", FALLBACK)).toBe(
      "/projects/proj-1/work",
    );
    expect(
      sanitizeReturnUrl(
        "/projects/proj-1/handover/ho-1?section=tasks&tab=open",
        FALLBACK,
      ),
    ).toBe("/projects/proj-1/handover/ho-1?section=tasks&tab=open");
    expect(sanitizeReturnUrl("/knowledge?projectId=proj-1&unitId=u-9", FALLBACK)).toBe(
      "/knowledge?projectId=proj-1&unitId=u-9",
    );
    expect(sanitizeReturnUrl("/ai-chat?projectId=proj-1", FALLBACK)).toBe(
      "/ai-chat?projectId=proj-1",
    );
    expect(sanitizeReturnUrl("/dashboard", FALLBACK)).toBe("/dashboard");
    expect(sanitizeReturnUrl("/notifications?unread=true", FALLBACK)).toBe(
      "/notifications?unread=true",
    );
    expect(sanitizeReturnUrl("/chat/room-42", FALLBACK)).toBe("/chat/room-42");
  });

  it("strips optional /en or /vi locale prefix while preserving path and query", () => {
    expect(
      sanitizeReturnUrl(
        "/en/projects/proj-1/documents?documentId=doc-1&version=2",
        FALLBACK,
      ),
    ).toBe("/projects/proj-1/documents?documentId=doc-1&version=2");
    expect(sanitizeReturnUrl("/vi/knowledge?projectId=proj-1", FALLBACK)).toBe(
      "/knowledge?projectId=proj-1",
    );
    expect(sanitizeReturnUrl("/EN/ai-chat?projectId=proj-1", FALLBACK)).toBe(
      "/ai-chat?projectId=proj-1",
    );
    expect(sanitizeReturnUrl("/en", FALLBACK)).toBe(FALLBACK);
    expect(sanitizeReturnUrl("/vi/", FALLBACK)).toBe(FALLBACK);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["empty string", ""],
    ["absolute https URL", "https://evil.com/phish"],
    ["absolute http URL", "http://evil.com"],
    ["protocol-relative URL", "//evil.com/projects/1"],
    ["backslash protocol-relative", "/\\evil.com"],
    ["encoded slash open redirect", "/%2f/evil.com"],
    ["double-encoded slash", "/%252f/evil.com"],
    ["encoded backslash", "/%5cevil.com"],
    ["javascript scheme", "javascript:alert(1)"],
    ["leading slash javascript scheme", "/javascript:alert(1)"],
    ["encoded colon scheme", "/projects/1?x=javascript%3aalert(1)"],
    ["data scheme", "data:text/html,<script>alert(1)</script>"],
    ["raw path traversal", "/projects/../admin"],
    ["deep raw traversal", "/projects/proj-1/../../organization/settings"],
    ["encoded path traversal", "/projects/%2e%2e/admin"],
    ["double-encoded traversal", "/projects/%252e%252e/admin"],
    ["CR control char", "/projects/proj-1/work\rSet-Cookie: a=b"],
    ["LF control char", "/projects/proj-1/work\nLocation: /evil"],
    ["TAB control char", "/projects/proj-1/work\t"],
    ["encoded CRLF", "/projects/proj-1/work%0d%0aSet-Cookie:a=b"],
    ["encoded null byte", "/projects/proj-1/work%00"],
    ["malformed percent encoding", "/projects/proj-1/%E0%A4%A"],
    ["nested external scheme in query", "/projects/proj-1?next=https://evil.com"],
    ["disallowed root path", "/"],
    ["disallowed login path", "/signin"],
    ["disallowed admin path", "/organization/members"],
    ["prefix confusion on /knowledge", "/knowledge-evil"],
    ["prefix confusion on /chat", "/chatbot"],
    ["prefix confusion on /projects without trailing slash", "/projects"],
    ["prefix confusion on /projects-evil", "/projects-evil/1"],
    ["relative path without leading slash", "projects/proj-1/work"],
    ["whitespace leading path", " /projects/proj-1/work"],
  ])("rejects unsafe or disallowed vector (%s) and returns fallback", (_label, input) => {
    expect(sanitizeReturnUrl(input, FALLBACK)).toBe(FALLBACK);
  });

  it("rejects URLs exceeding MAX_RETURN_URL_LENGTH", () => {
    const exactLimit = `/projects/${"a".repeat(MAX_RETURN_URL_LENGTH - "/projects/".length)}`;
    const overLimit = `${exactLimit}b`;
    expect(exactLimit.length).toBe(MAX_RETURN_URL_LENGTH);
    expect(sanitizeReturnUrl(exactLimit, FALLBACK)).toBe(exactLimit);
    expect(sanitizeReturnUrl(overLimit, FALLBACK)).toBe(FALLBACK);
  });
});

describe("canonical context link builders", () => {
  it("buildTaskHref builds canonical work routes and prefers taskKey over taskId", () => {
    expect(buildTaskHref({ projectId: "proj-1" })).toBe("/projects/proj-1/work");
    expect(
      buildTaskHref({ projectId: "proj-1", taskKey: "CORE-42", taskId: "507f1f77bcf86cd799439011" }),
    ).toBe("/projects/proj-1/work/CORE-42");
    expect(
      buildTaskHref({ projectId: "proj-1", taskId: "507f1f77bcf86cd799439011" }),
    ).toBe("/projects/proj-1/work/507f1f77bcf86cd799439011");
    expect(
      buildTaskHref({
        projectId: "proj-1",
        taskKey: "CORE-42",
        returnUrl: "/en/projects/proj-1/handover/ho-1?section=tasks",
      }),
    ).toBe(
      "/projects/proj-1/work/CORE-42?returnUrl=%2Fprojects%2Fproj-1%2Fhandover%2Fho-1%3Fsection%3Dtasks",
    );
    expect(
      buildTaskHref({
        projectId: "proj-1",
        taskKey: "CORE-42",
        returnUrl: "https://evil.com",
      }),
    ).toBe("/projects/proj-1/work/CORE-42");
  });

  it("buildWorkNotesHref preserves taskId, noteId, and safe returnUrl", () => {
    expect(buildWorkNotesHref({ projectId: "proj-1" })).toBe(
      "/projects/proj-1/work-notes",
    );
    expect(
      buildWorkNotesHref({
        projectId: "proj-1",
        taskId: "task-1",
        noteId: "note-9",
        returnUrl: "/projects/proj-1/work/CORE-42",
      }),
    ).toBe(
      "/projects/proj-1/work-notes?taskId=task-1&noteId=note-9&returnUrl=%2Fprojects%2Fproj-1%2Fwork%2FCORE-42",
    );
  });

  it("buildDocumentHref preserves documentId, numeric or string version, and safe returnUrl", () => {
    expect(buildDocumentHref({ projectId: "proj-1" })).toBe(
      "/projects/proj-1/documents",
    );
    expect(
      buildDocumentHref({
        projectId: "proj-1",
        documentId: "doc-1",
        version: 2,
        returnUrl: "/ai-chat?projectId=proj-1",
      }),
    ).toBe(
      "/projects/proj-1/documents?documentId=doc-1&version=2&returnUrl=%2Fai-chat%3FprojectId%3Dproj-1",
    );
  });

  it("buildWorkReportHref preserves reportId and safe returnUrl", () => {
    expect(
      buildWorkReportHref({
        projectId: "proj-1",
        reportId: "rep-5",
        returnUrl: "/projects/proj-1/handover/ho-1?section=sources",
      }),
    ).toBe(
      "/projects/proj-1/work-reports?reportId=rep-5&returnUrl=%2Fprojects%2Fproj-1%2Fhandover%2Fho-1%3Fsection%3Dsources",
    );
  });

  it("buildHandoverHref handles list and detail paths with optional section and returnUrl", () => {
    expect(buildHandoverHref({ projectId: "proj-1" })).toBe(
      "/projects/proj-1/handover",
    );
    expect(
      buildHandoverHref({
        projectId: "proj-1",
        handoverId: "ho-1",
        section: "tasks",
        returnUrl: "/projects/proj-1/work/CORE-42",
      }),
    ).toBe(
      "/projects/proj-1/handover/ho-1?section=tasks&returnUrl=%2Fprojects%2Fproj-1%2Fwork%2FCORE-42",
    );
  });

  it("buildAiChatHref preserves projectId, prompt, and safe returnUrl", () => {
    expect(buildAiChatHref()).toBe("/ai-chat");
    expect(
      buildAiChatHref({
        projectId: "proj-1",
        prompt: "Summarize release checklist",
        returnUrl: "/knowledge?projectId=proj-1",
      }),
    ).toBe(
      "/ai-chat?projectId=proj-1&prompt=Summarize+release+checklist&returnUrl=%2Fknowledge%3FprojectId%3Dproj-1",
    );
  });

  it("buildKnowledgeUniverseHref preserves projectId, unitId, and safe returnUrl", () => {
    expect(buildKnowledgeUniverseHref()).toBe("/knowledge");
    expect(
      buildKnowledgeUniverseHref({
        projectId: "proj-1",
        unitId: "unit-7",
        returnUrl: "/projects/proj-1/documents?documentId=doc-1",
      }),
    ).toBe(
      "/knowledge?projectId=proj-1&unitId=unit-7&returnUrl=%2Fprojects%2Fproj-1%2Fdocuments%3FdocumentId%3Ddoc-1",
    );
  });
});
