import { describe, expect, it } from "vitest";
import {
  buildKnowledgeSearchAiChatHref,
  buildKnowledgeSearchReturnUrl,
  buildResolvedSourceHref,
  splitHighlightedSnippet,
} from "@/components/knowledge-search/knowledge-search.utils";
import { ApiError } from "@/lib/api-client";
import {
  classifyKnowledgeSearchError,
  knowledgeSearchKeys,
} from "./useKnowledgeSearch";

const PROJECT_ID = "69e923c77859fd1c702d4c21";

describe("knowledge-search helpers & error classification", () => {
  it("scopes query keys by userId, organizationId, projectId, query, filters, and page", () => {
    const keyA = knowledgeSearchKeys.search(
      "user-a",
      "org-1",
      PROJECT_ID,
      "policy",
      { sourceTypes: ["PROJECT_DOCUMENT"] },
      1,
      10,
    );
    const keyB = knowledgeSearchKeys.search(
      "user-b",
      "org-1",
      PROJECT_ID,
      "policy",
      { sourceTypes: ["PROJECT_DOCUMENT"] },
      1,
      10,
    );
    expect(keyA).not.toEqual(keyB);
    expect(keyA[2]).toBe("user-a");
    expect(keyB[2]).toBe("user-b");
  });

  it("builds opaque AI Chat and Continuum source URLs without leaking confidential text", () => {
    const returnUrl = buildKnowledgeSearchReturnUrl(PROJECT_ID);
    expect(returnUrl).toBe(`/knowledge?projectId=${PROJECT_ID}&tab=search`);

    const aiHref = buildKnowledgeSearchAiChatHref(
      {
        projectId: PROJECT_ID,
        sourceRef: "sag-doc-77",
        documentVersionId: "sag-ver-3",
        sourceType: "PROJECT_DOCUMENT",
        versionNo: 3,
      },
      returnUrl,
    );
    expect(aiHref).toContain(`projectId=${PROJECT_ID}`);
    expect(aiHref).toContain("sourceRef=sag-doc-77");
    expect(aiHref).toContain("docVersionId=sag-ver-3");
    expect(aiHref).toContain("versionNo=3");

    const docHref = buildResolvedSourceHref(
      {
        targetKind: "PROJECT_DOCUMENT",
        projectId: PROJECT_ID,
        entityId: "69f000000000000000000001",
        versionNo: 3,
        taskId: null,
      },
      returnUrl,
    );
    expect(docHref).toContain(
      `/projects/${PROJECT_ID}/documents?documentId=69f000000000000000000001&version=3`,
    );

    const reportHref = buildResolvedSourceHref(
      {
        targetKind: "WORK_REPORT",
        projectId: PROJECT_ID,
        entityId: "69f000000000000000000002",
        versionNo: 1,
        taskId: null,
      },
      returnUrl,
    );
    expect(reportHref).toContain(
      `/projects/${PROJECT_ID}/work-reports?reportId=69f000000000000000000002`,
    );
  });

  it("highlights matching Vietnamese and English terms cleanly as plain-text tokens", () => {
    const segments = splitHighlightedSnippet(
      "Chính sách thu hồi quyền truy cập tài liệu dự án",
      "thu hồi tài liệu",
    );
    const highlighted = segments
      .filter((seg) => seg.highlighted)
      .map((seg) => seg.text.toLowerCase());
    expect(highlighted).toEqual(["thu", "hồi", "tài", "liệu"]);
  });

  it("classifies BE error codes deterministically", () => {
    expect(
      classifyKnowledgeSearchError(
        new ApiError(404, "AI_FEATURE_DISABLED", "Disabled"),
      ).kind,
    ).toBe("DISABLED");
    expect(
      classifyKnowledgeSearchError(
        new ApiError(404, "PROJECT_NOT_FOUND", "Not found"),
      ).kind,
    ).toBe("UNAUTHORIZED");
    expect(
      classifyKnowledgeSearchError(
        new ApiError(
          503,
          "KNOWLEDGE_SOURCE_AUTHORIZATION_UNAVAILABLE",
          "Authz down",
        ),
      ).kind,
    ).toBe("AUTHZ_UNAVAILABLE");
    expect(
      classifyKnowledgeSearchError(
        new ApiError(503, "SEARCH_INDEX_UNAVAILABLE", "Index down"),
      ).kind,
    ).toBe("INDEX_UNAVAILABLE");
    expect(
      classifyKnowledgeSearchError(
        new ApiError(503, "AI_ENGINE_UNAVAILABLE", "SAG down"),
      ).kind,
    ).toBe("INDEX_UNAVAILABLE");
    expect(
      classifyKnowledgeSearchError(
        new ApiError(502, "AI_ENGINE_UPSTREAM_ERROR", "Provider down"),
      ).kind,
    ).toBe("PROVIDER_UNAVAILABLE");
  });
});
