import {
  buildDocumentHref,
  buildWorkReportHref,
  sanitizeReturnUrl,
} from "@/lib/navigation/context-links";
import type {
  KnowledgeSearchAiChatContextRef,
  KnowledgeSearchResolveSourceResponse,
} from "@/lib/queries/knowledge-search/knowledge-search.types";

export interface HighlightSegment {
  readonly text: string;
  readonly highlighted: boolean;
}

const TOKEN_SPLIT_RE = /[\s,.;:!?()[\]{}"'`/\\<>|+-]+/u;
const MAX_HIGHLIGHT_TERMS = 12;

const HIGHLIGHT_STOP_WORDS = new Set([
  // English function words
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "did", "do", "does", "for", "from", "had", "has", "have", "how",
  "if", "in", "into", "is", "it", "its", "of", "on", "or", "same", "so",
  "than", "that", "the", "their", "them", "then", "there", "these", "they",
  "this", "to", "was", "we", "were", "what", "when", "where", "which",
  "who", "why", "will", "with", "would", "you", "your",
  // Vietnamese function words
  "bị", "bởi", "các", "cái", "cần", "cho", "có", "của", "cũng", "đã",
  "đang", "để", "đến", "đó", "được", "hay", "hoặc", "khi", "không", "là",
  "lại", "làm", "mà", "một", "nào", "này", "nếu", "như", "nhưng", "những",
  "ở", "ra", "rất", "sẽ", "sau", "tại", "theo", "thì", "thế", "trong",
  "trên", "từ", "và", "vào", "về", "vì", "với",
]);

/**
 * Builds the canonical internal return URL for Knowledge Search (opaque projectId only;
 * never embeds query text or snippets in URLs).
 */
export function buildKnowledgeSearchReturnUrl(projectId: string): string {
  const trimmed = projectId.trim();
  if (!trimmed) return "/knowledge";
  const params = new URLSearchParams();
  params.set("projectId", trimmed);
  params.set("tab", "search");
  return `/knowledge?${params.toString()}`;
}

/**
 * Builds the "Open in AI Chat" href carrying ONLY opaque server-authorized IDs.
 * Never encodes confidential snippet text, source titles, or query strings (G06-R11, T-G06-06).
 */
export function buildKnowledgeSearchAiChatHref(
  contextRef: KnowledgeSearchAiChatContextRef,
  returnUrl?: string | null,
): string {
  const params = new URLSearchParams();
  if (contextRef.projectId.trim()) {
    params.set("projectId", contextRef.projectId.trim());
  }
  if (contextRef.sourceRef.trim()) {
    params.set("sourceRef", contextRef.sourceRef.trim());
  }
  if (contextRef.documentVersionId.trim()) {
    params.set("docVersionId", contextRef.documentVersionId.trim());
  }
  params.set("sourceType", contextRef.sourceType);
  if (
    typeof contextRef.versionNo === "number" &&
    Number.isInteger(contextRef.versionNo) &&
    contextRef.versionNo >= 1
  ) {
    params.set("versionNo", String(contextRef.versionNo));
  }
  const safeReturn = sanitizeReturnUrl(returnUrl, "");
  if (safeReturn) {
    params.set("returnUrl", safeReturn);
  }
  return `/ai-chat?${params.toString()}`;
}

/**
 * Builds the Continuum destination href from a server-revalidated `resolve-source` payload.
 * Uses only opaque server-returned IDs (`projectId`, `entityId`, `versionNo`).
 */
export function buildResolvedSourceHref(
  navigation: KnowledgeSearchResolveSourceResponse["navigation"],
  returnUrl?: string | null,
): string {
  if (navigation.targetKind === "WORK_REPORT") {
    return buildWorkReportHref({
      projectId: navigation.projectId,
      reportId: navigation.entityId,
      returnUrl,
    });
  }
  return buildDocumentHref({
    projectId: navigation.projectId,
    documentId: navigation.entityId,
    version: navigation.versionNo,
    returnUrl,
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Tokenizes a plain-text snippet into safe React highlight spans without ever
 * using HTML injection or `dangerouslySetInnerHTML`.
 */
export function splitHighlightedSnippet(
  snippet: string,
  query: string,
): readonly HighlightSegment[] {
  if (!snippet) return [];
  const rawTerms = query
    .trim()
    .split(TOKEN_SPLIT_RE)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);
  if (rawTerms.length === 0) {
    return [{ text: snippet, highlighted: false }];
  }

  const contentTerms = rawTerms.filter(
    (term) => !HIGHLIGHT_STOP_WORDS.has(term.toLowerCase()),
  );
  const effectiveTerms = contentTerms.length > 0 ? contentTerms : rawTerms;

  const uniqueTerms = Array.from(
    new Set(effectiveTerms.map((term) => term.toLowerCase())),
  )
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_HIGHLIGHT_TERMS);

  const pattern = new RegExp(`(${uniqueTerms.map(escapeRegExp).join("|")})`, "giu");
  const parts = snippet.split(pattern);
  const termSet = new Set(uniqueTerms);

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      highlighted: termSet.has(part.toLowerCase()),
    }));
}
