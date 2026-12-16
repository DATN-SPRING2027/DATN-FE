export type AiProductFeatureKey =
  | "KNOWLEDGE_SEARCH"
  | "TASK_ASSISTANT"
  | "KNOWLEDGE_GAP"
  | "KNOWLEDGE_GAP_EXPLANATION"
  | "WORK_NOTE_ASSISTANT"
  | "WORK_REPORT_ASSISTANT"
  | "HANDOVER_COPILOT";

export type AiFeatureAvailabilityResponse = Readonly<{
  projectId: string;
  features: Readonly<Record<AiProductFeatureKey, boolean>>;
}>;

export type KnowledgeSearchSourceType =
  | "PROJECT_DOCUMENT"
  | "WORK_REPORT"
  | "SAG_DOCUMENT";

export type KnowledgeSearchFilters = Readonly<{
  sourceTypes?: readonly KnowledgeSearchSourceType[];
  taskId?: string | null;
  versionNo?: number | null;
}>;

export type KnowledgeSearchAppliedFilters = Readonly<{
  sourceTypes: readonly KnowledgeSearchSourceType[];
  taskId: string | null;
  versionNo: number | null;
}>;

export type KnowledgeSearchRequest = Readonly<{
  query: string;
  filters?: KnowledgeSearchFilters;
  page?: number;
  pageSize?: number;
}>;

export type KnowledgeSearchContinuumSource = Readonly<{
  kind: "PROJECT_DOCUMENT" | "WORK_NOTE" | "WORK_REPORT";
  id: string;
  version: number | null;
  title: string | null;
  taskId: string | null;
  status: string | null;
}>;

export type KnowledgeSearchAiChatContextRef = Readonly<{
  projectId: string;
  sourceRef: string;
  documentVersionId: string;
  sourceType: KnowledgeSearchSourceType;
  versionNo: number | null;
}>;

export type KnowledgeSearchItemNavigation = Readonly<{
  canOpenSource: boolean;
  canOpenSection: boolean;
  canOpenTask: boolean;
  canOpenInAiChat: boolean;
  aiChatContextRef: KnowledgeSearchAiChatContextRef;
}>;

export type KnowledgeSearchItem = Readonly<{
  rank: number;
  provenance: "VERIFIED_KNOWLEDGE";
  sourceType: KnowledgeSearchSourceType;
  title: string;
  sagSourceId: string | null;
  sagDocumentId: string;
  documentVersionId: string;
  versionNo: number | null;
  heading: string | null;
  sectionPath: string | null;
  pageFrom: number | null;
  pageTo: number | null;
  chunkId: string | null;
  searchUnitId: string | null;
  snippet: string;
  continuumSource: KnowledgeSearchContinuumSource | null;
  relatedTaskId: string | null;
  taskLinked: boolean;
  navigation: KnowledgeSearchItemNavigation;
}>;

export type KnowledgeSearchPagination = Readonly<{
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  boundedMaxResults: number;
}>;

export type KnowledgeSearchContextIdentity = Readonly<{
  feature: "KNOWLEDGE_SEARCH";
  projectId: string;
  contextType: "PROJECT";
  contextId: string | null;
  contextRevision: string | null;
  assignmentVersion: number | null;
  resolvedAt: string;
}>;

export type KnowledgeSearchResponse = Readonly<{
  requestId: string | null;
  context: KnowledgeSearchContextIdentity;
  query: string;
  appliedFilters: KnowledgeSearchAppliedFilters;
  items: readonly KnowledgeSearchItem[];
  pagination: KnowledgeSearchPagination;
  disposition: "EVIDENCE_FOUND" | "NO_EVIDENCE" | "WITHHELD";
  reasonCode: string | null;
  limitations: readonly string[];
  revokedBySecurityGuard: boolean;
  degraded: boolean;
  generationCalls: 0;
}>;

export type KnowledgeSearchResolveSourceRequest = Readonly<{
  sagDocumentId: string;
  documentVersionId?: string | null;
  versionNo?: number | null;
}>;

export type KnowledgeSearchResolveSourceResponse = Readonly<{
  authorized: true;
  projectId: string;
  source: KnowledgeSearchContinuumSource;
  navigation: Readonly<{
    targetKind: "PROJECT_DOCUMENT" | "WORK_REPORT";
    projectId: string;
    entityId: string;
    versionNo: number | null;
    taskId: string | null;
  }>;
  resolvedAt: string;
}>;
