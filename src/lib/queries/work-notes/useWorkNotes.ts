"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiClient,
  getCsrfToken,
  getExpectedOrganizationId,
  recoverAuthSession,
} from "@/lib/api-client";

export type KnowledgeIndexState =
  | "NOT_ELIGIBLE"
  | "QUEUED"
  | "INDEXING"
  | "INDEXED"
  | "PAUSED"
  | "FAILED"
  | "REVOKED"
  | "UNVERIFIED";

export type SanitizedKnowledgeErrorCode =
  | "SAG_UNAVAILABLE"
  | "SAG_PARSE_FAILED"
  | "SAG_EXTRACT_FAILED"
  | "SAG_INDEX_FAILED"
  | "SAG_TIMEOUT"
  | "SAG_STORAGE_ERROR"
  | "SAG_UNKNOWN_ERROR";

export type KnowledgeAvailabilityDto = Readonly<{
  reviewVerdict: string;
  indexState: KnowledgeIndexState;
  currentVersion: number;
  approvedVersion: number | null;
  activeIndexedVersion: number | null;
  pendingVersion: number | null;
  progress: number;
  lastAttemptAt: string | null;
  attemptCount: number;
  nextAttemptAt: string | null;
  outboxStatus: "PENDING" | "PUBLISHED" | "FAILED" | null;
  sanitizedErrorCode: SanitizedKnowledgeErrorCode | null;
  canRetry: boolean;
  canRevoke: boolean;
}>;

export type WorkReportsListFilters = Readonly<{
  documentId?: string;
  taskId?: string;
}>;

export type WorkReportsQueryOptions = Readonly<{
  status?: WorkReportStatus | "ALL";
  page?: number;
  scope?: WorkReportScope;
  enabled?: boolean;
  documentId?: string;
  taskId?: string;
}>;

export type WorkNotePermissions = Readonly<{
  canCreate: boolean;
  canEdit: boolean;
  canDelete?: boolean;
  canSubmit: boolean;
  canReview: boolean;
  canConfigure: boolean;
  canControlKnowledge?: boolean;
  canPurgeArtifact?: boolean;
}>;

export type WorkNotesPage<T> = Readonly<{
  data: readonly T[];
  pagination: Readonly<{
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  }>;
}>;

export type TaskNoteInput = Readonly<{
  title: string;
  accomplishments: string;
  approach: string;
  reason: string;
}>;

export type TaskNoteAiChatCitation = Readonly<{
  number: number;
  sourceLabel: string;
  documentId?: string;
  documentName?: string;
  versionNo?: number;
  chunkId?: string;
  heading?: string;
  sectionPath?: string;
  pageFrom?: number;
  pageTo?: number;
}>;

export type TaskNoteAiChatSessionCitation = Readonly<{
  ref: string;
  groupId?: string;
  turnIds: readonly string[];
}>;

export type TaskNoteAiChatSource = Readonly<{
  threadId: string;
  messageId: string;
  citations: readonly TaskNoteAiChatCitation[];
  sessionCitations: readonly TaskNoteAiChatSessionCitation[];
}>;

export type TaskNoteAiChatSourceInput = Omit<
  TaskNoteAiChatSource,
  "citations"
> & {
  citations: readonly Omit<TaskNoteAiChatCitation, "documentName">[];
};

export type TaskNoteReviewStatus =
  | "PENDING_REVIEW"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED";

export type ArtifactFileMetadata = Readonly<{
  name: string;
  contentType: string;
  size: number;
  sha256?: string;
}>;

export type TaskNote = Readonly<{
  title: string;
  accomplishments?: string;
  approach?: string;
  reason?: string;
  contentMarkdown?: string;
  contentSchemaVersion?: 2;
  currentVersionNumber?: number;
  aiChatSource?: TaskNoteAiChatSource;
  id: string;
  projectId: string;
  taskId: string;
  taskKey?: string;
  taskTitle?: string;
  authorId: string;
  authorName: string;
  type: "TASK_NOTE";
  status: "CONFIRMED";
  reviewStatus?: TaskNoteReviewStatus;
  submittedAt?: string;
  reviewedBy?: string;
  reviewerName?: string;
  reviewedAt?: string;
  reviewComment?: string;
  reviewHistory?: readonly ReviewEvent[];
  file?: ArtifactFileMetadata;
  storageReference?: DocumentStorageReference;
  knowledgeSync?: DocumentKnowledgeStatus;
  knowledgeAvailability?: KnowledgeAvailabilityDto;
  createdAt: string;
  updatedAt: string;
  permissions: WorkNotePermissions;
}>;

export const DOCUMENT_TYPES = [
  "MVP",
  "DATABASE_DESIGN",
  "RSR",
  "ARCHITECTURE",
  "API_SPECIFICATION",
  "RESEARCH",
  "REQUIREMENT",
  "DESIGN",
  "TECHNICAL_SPECIFICATION",
  "OTHER",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type DocumentStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED"
  | "ARCHIVED";

export type ProjectDocumentInput = Readonly<{
  title: string;
  description?: string;
  type: DocumentType;
  content: string;
}>;

export type DocumentKnowledgeControlAction =
  "PAUSE" | "RESUME" | "REPROCESS" | "REVOKE";

export type DocumentKnowledgeStatus = Readonly<{
  documentId: string;
  version: number;
  status: string;
  sagDocumentId?: string;
  sagVersionId?: string;
  sagVersionNo?: number;
  documentVersionId?: string;
  runId?: string;
  ingestionRunId?: string;
  searchStatus?: string;
  knowledgeStatus?: string;
  searchReady?: boolean;
  knowledgeReady?: boolean;
  isDuplicate?: boolean;
  currentStage?: string | null;
  retrievalReadinessState?: string;
  documentStatus?: string | null;
  parserProvider?: string | null;
  parserStatus?: string | null;
  progress?: number;
  chunkCount?: number;
  eventCount?: number;
  tokenUsage?: number;
  fileHash?: string;
  deduplicatedStorage?: boolean;
  stageProgress?: Record<
    string,
    { status: string; duration_ms?: number }
  > | null;
  error?: Record<string, unknown> | string | null;
  lastError?: string | null;
  syncedAt?: string;
  updatedAt?: string;
  approvedVersion?: number | null;
  activeApprovedKnowledgeSync?: DocumentKnowledgeStatus;
  knowledgeAvailability?: KnowledgeAvailabilityDto;
}>;

export type DocumentKnowledgeChunk = Readonly<{
  chunkId: string;
  ordinal: number;
  sectionPath: string;
  blockType: string;
  pageFrom: number;
  pageTo: number;
  tokenCount: number;
  content: string;
}>;

export type DocumentKnowledgeChunksResponse = Readonly<{
  documentId: string;
  version: number;
  sagDocumentId?: string;
  sagVersionNo?: number;
  sourceStage: "SEARCH_UNITS" | "CANONICAL_BLOCKS" | "EMPTY";
  totalChunks: number;
  totalTokens: number;
  items: readonly DocumentKnowledgeChunk[];
}>;

export type DocumentUploadIntentInput = Readonly<{
  fileName: string;
  contentType: string;
  size: number;
  sha256: string;
}>;

export type DocumentUploadIntentResponse = Readonly<{
  mode: "DIRECT_PUT" | "DEDUPLICATED" | "LEGACY_PROXY";
  uploadToken?: string;
  uploadUrl?: string;
  headers?: Readonly<Record<string, string>>;
  expiresInSeconds?: number;
  canonicalContentType?: string;
}>;

export type DocumentConfirmUploadInput = Readonly<{
  uploadToken: string;
  autoSyncSag?: boolean;
}>;

export type DocumentDownloadUrlResponse = Readonly<{
  mode: "DIRECT_GET" | "LEGACY_PROXY";
  downloadUrl?: string;
  fileName: string;
  contentType: string;
  expiresInSeconds?: number;
}>;

export type DocumentStorageReference = Readonly<{
  provider: "CLOUDFLARE_R2" | "LOCAL";
  objectCount: number;
  deletableObjectCount: number;
  sharedObjectCount: number;
  refCount: number;
  externalDocumentRefs: number;
  willDeleteFromStorage: boolean;
  sha256?: string;
}>;

export type DeleteProjectDocumentResult = Readonly<{
  deletedDocumentId: string;
  sagRevoked: boolean;
  r2DeletedKeys: number;
  r2RetainedSharedKeys: number;
}>;

export type PurgeArtifactResult = Readonly<{
  entityId: string;
  status: string;
  sagRevoked: boolean;
  r2DeletedKeys: number;
  r2RetainedSharedKeys: number;
}>;

export type BulkTaskNoteGovernanceAction =
  | "APPROVE"
  | "REQUEST_CHANGES"
  | "REJECT"
  | "SYNC"
  | "PAUSE"
  | "RESUME"
  | "REPROCESS"
  | "REVOKE"
  | "PURGE_ARTIFACT"
  | "DELETE";

export type BulkWorkReportGovernanceAction =
  | "APPROVE"
  | "REQUEST_CHANGES"
  | "REJECT"
  | "SYNC"
  | "PAUSE"
  | "RESUME"
  | "REPROCESS"
  | "REVOKE"
  | "PURGE_ARTIFACT"
  | "REOPEN";

export type BulkGovernanceResult = Readonly<{
  action: string;
  requestedCount: number;
  succeededIds: readonly string[];
  failed: readonly Readonly<{
    id: string;
    message: string;
  }>[];
}>;

export type ProjectDocumentSummary = Readonly<{
  id: string;
  projectId: string;
  title: string;
  description?: string;
  type: DocumentType;
  version: number;
  approvedVersion?: number | null;
  status: DocumentStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewComment?: string;
  file?: Readonly<{ name: string; contentType: string; size: number }>;
  storageReference?: DocumentStorageReference;
  knowledgeSync?: DocumentKnowledgeStatus;
  activeApprovedKnowledgeSync?: DocumentKnowledgeStatus;
  knowledgeAvailability?: KnowledgeAvailabilityDto;
  permissions: WorkNotePermissions;
}>;

export type ReviewEvent = Readonly<{
  action: "PENDING_REVIEW" | "APPROVED" | "CHANGES_REQUESTED" | "REJECTED";
  reviewerId: string;
  comment?: string;
  at: string;
}>;

export type DocumentActivityAction =
  | "CREATED"
  | "UPDATED"
  | "FILE_UPLOADED"
  | "SUBMITTED"
  | "COMMENTED"
  | "APPROVED"
  | "AUTO_APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED"
  | "ARCHIVED"
  | "KNOWLEDGE_SYNCED"
  | "KNOWLEDGE_REPROCESSED"
  | "KNOWLEDGE_PAUSED"
  | "KNOWLEDGE_RESUMED"
  | "KNOWLEDGE_REVOKED";

export type DocumentActivityEvent = Readonly<{
  id: string;
  action: DocumentActivityAction;
  actorId: string;
  version?: number;
  fileName?: string;
  comment?: string;
  deduplicated?: boolean;
  at: string;
}>;

export type ProjectDocument = ProjectDocumentSummary &
  Readonly<{
    content: string;
    file?: Readonly<{ name: string; contentType: string; size: number }>;
    versions: readonly Readonly<{
      version: number;
      status: DocumentStatus;
      createdAt: string;
      editedBy: string;
      title?: string;
      description?: string;
      type?: DocumentType;
      content?: string;
      reviewComment?: string;
      reviewHistory?: readonly ReviewEvent[];
      file?: Readonly<{ name: string; contentType: string; size: number }>;
    }>[];
    reviewHistory: readonly ReviewEvent[];
    activityHistory?: readonly DocumentActivityEvent[];
  }>;

export const REPORT_FREQUENCIES = [
  "DAILY",
  "EVERY_2_DAYS",
  "EVERY_3_DAYS",
  "EVERY_4_DAYS",
  "EVERY_5_DAYS",
  "EVERY_6_DAYS",
  "WEEKLY",
] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];
export type WorkReportScope = "MEMBER" | "LEADER";
export type WorkReportStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED"
  | "OVERDUE";
export type WorkReportInput = Readonly<{
  title: string;
  content: string;
}>;
export type WorkReport = WorkReportInput &
  Readonly<{
    title?: string;
    contentMarkdown?: string;
    accomplishments?: string;
    approach?: string;
    reason?: string;
    blockers?: string;
    nextSteps?: string;
    contentSchemaVersion?: 2;
    currentVersionNumber?: number;
    id: string;
    projectId: string;
    memberId: string;
    memberName: string;
    reportScope?: WorkReportScope;
    frequency: ReportFrequency;
    periodStart: string;
    periodEnd: string;
    dueAt: string;
    status: WorkReportStatus;
    createdAt: string;
    updatedAt: string;
    submittedAt?: string;
    reviewedBy?: string;
    reviewerName?: string;
    reviewedAt?: string;
    reviewComment?: string;
    reviewHistory: readonly ReviewEvent[];
    file?: ArtifactFileMetadata;
    storageReference?: DocumentStorageReference;
    knowledgeSync?: DocumentKnowledgeStatus;
    knowledgeAvailability?: KnowledgeAvailabilityDto;
    documentIds?: readonly string[];
    aiVerification?: import("./work-report-ai.api").WorkReportVerificationSummary;
    permissions: WorkNotePermissions;
  }>;

export type WorkReportSettings = Readonly<{
  reminderLeadMinutes?: number | null;
  projectId: string;
  scope?: WorkReportScope;
  actorRole?: "MANAGER" | "LEADER" | "MEMBER";
  frequency: ReportFrequency;
  effectiveAt: string;
  nextFrequency?: ReportFrequency;
  nextEffectiveAt?: string;
  updatedBy: string;
  history: readonly Readonly<{
    frequency: ReportFrequency;
    effectiveAt: string;
    updatedBy: string;
  }>[];
  permissions: Readonly<{ canConfigure: boolean }>;
  leaderSettings?: Readonly<{
    frequency: ReportFrequency;
    effectiveAt: string;
    updatedBy: string;
    history: readonly Readonly<{
      frequency: ReportFrequency;
      effectiveAt: string;
      updatedBy: string;
    }>[];
    permissions: Readonly<{ canConfigure: boolean }>;
  }>;
}>;

type ListOptions = Readonly<{ page?: number; pageSize?: number }>;
type DocumentAction =
  "submit" | "comment" | "approve" | "request-changes" | "reject" | "archive";
type ReportAction = "submit" | "approve" | "request-changes" | "reject";
type TaskNoteAction = "approve" | "request-changes" | "reject";

async function fetchWithSessionRecovery(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const headers = new Headers(init.headers);
  const orgId = getExpectedOrganizationId();
  if (orgId && !headers.has("X-Expected-Organization-Id")) {
    headers.set("X-Expected-Organization-Id", orgId);
  }
  let response = await fetch(url, { ...init, headers });
  if (response.status === 401 && typeof window !== "undefined") {
    await recoverAuthSession();
    response = await fetch(url, { ...init, headers });
  }
  return response;
}

async function downloadCaptureArtifactBlob(
  basePath: string,
  version?: number,
): Promise<Blob> {
  const urlParams = new URLSearchParams();
  if (typeof version === "number") {
    urlParams.set("version", String(version));
  }
  urlParams.set("format", "url");
  try {
    const descriptorResponse = await fetchWithSessionRecovery(
      `/api/backend${basePath}?${urlParams.toString()}`,
      {
        credentials: "include",
        cache: "no-store",
      },
    );
    if (descriptorResponse.ok) {
      const descriptor =
        (await descriptorResponse.json()) as DocumentDownloadUrlResponse;
      if (descriptor.mode === "DIRECT_GET" && descriptor.downloadUrl) {
        try {
          const directResponse = await fetch(descriptor.downloadUrl, {
            credentials: "omit",
            cache: "no-store",
          });
          if (directResponse.ok) {
            return directResponse.blob();
          }
        } catch {
          // Fall through to authenticated proxy download if R2 CORS is not enabled in local dev
        }
      }
    }
  } catch {
    // Fall through to proxy download
  }

  const proxyParams = new URLSearchParams();
  if (typeof version === "number") {
    proxyParams.set("version", String(version));
  }
  proxyParams.set("proxy", "true");
  const response = await fetchWithSessionRecovery(
    `/api/backend${basePath}?${proxyParams.toString()}`,
    {
      credentials: "include",
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new Error(`Could not download artifact file (${response.status}).`);
  }
  return response.blob();
}

export function csrfHeaders(): HeadersInit {
  const token = getCsrfToken();
  return token ? { "X-CSRF-Token": token } : {};
}

function computeAdaptiveKnowledgePollInterval(
  isActive: boolean,
  dataUpdateCount: number,
  baseMs: number,
  maxMs: number,
): number | false {
  if (!isActive) return false;
  if (typeof document !== "undefined" && document.hidden) return false;
  const step = Math.min(4, Math.max(0, dataUpdateCount - 1));
  return Math.min(maxMs, baseMs * 2 ** step);
}

function projectPath(projectId: string) {
  return `/capture/projects/${encodeURIComponent(projectId)}`;
}

function listQuery(options: ListOptions = {}) {
  const params = new URLSearchParams({
    page: String(options.page ?? 1),
    pageSize: String(options.pageSize ?? 100),
  });
  return params.toString();
}

const WORK_NOTES_LIST_PAGE_SIZE = 50;

export const workNoteKeys = {
  project: (projectId: string) => ["work-notes", projectId] as const,
  taskNotes: (projectId: string, taskId: string) =>
    [...workNoteKeys.project(projectId), "task", taskId] as const,
  note: (projectId: string, noteId: string) =>
    [...workNoteKeys.project(projectId), "note", noteId] as const,
  noteKnowledgeStatus: (projectId: string, noteId: string) =>
    [
      ...workNoteKeys.project(projectId),
      "note",
      noteId,
      "knowledge-status",
    ] as const,
  noteKnowledgeChunks: (
    projectId: string,
    noteId: string,
    version?: number,
  ) =>
    [
      ...workNoteKeys.project(projectId),
      "note",
      noteId,
      "knowledge-chunks",
      version ?? "latest",
    ] as const,
  projectNotes: (projectId: string, page: number) =>
    [...workNoteKeys.project(projectId), "list", page] as const,
  documents: (
    projectId: string,
    status: DocumentStatus | "ALL",
    page: number,
  ) => [...workNoteKeys.project(projectId), "documents", status, page] as const,
  document: (projectId: string, documentId: string) =>
    [...workNoteKeys.project(projectId), "document", documentId] as const,
  documentKnowledgeStatus: (projectId: string, documentId: string) =>
    [
      ...workNoteKeys.project(projectId),
      "document",
      documentId,
      "knowledge-status",
    ] as const,
  documentKnowledgeChunks: (
    projectId: string,
    documentId: string,
    version?: number,
  ) =>
    [
      ...workNoteKeys.project(projectId),
      "document",
      documentId,
      "knowledge-chunks",
      version ?? "latest",
    ] as const,
  reports: (
    projectId: string,
    status: WorkReportStatus | "ALL",
    page: number,
    scope: WorkReportScope = "MEMBER",
    filters?: WorkReportsListFilters,
  ) => {
    const hasFilters = Boolean(filters?.documentId || filters?.taskId);
    const base =
      scope === "LEADER"
        ? ([
            ...workNoteKeys.project(projectId),
            "reports",
            "LEADER",
            status,
            page,
          ] as const)
        : ([
            ...workNoteKeys.project(projectId),
            "reports",
            status,
            page,
          ] as const);
    return hasFilters
      ? ([
          ...base,
          {
            ...(filters?.documentId ? { documentId: filters.documentId } : {}),
            ...(filters?.taskId ? { taskId: filters.taskId } : {}),
          },
        ] as const)
      : base;
  },
  report: (projectId: string, reportId: string) =>
    [...workNoteKeys.project(projectId), "report", reportId] as const,
  settings: (projectId: string, scope: WorkReportScope = "MEMBER") =>
    scope === "LEADER"
      ? ([...workNoteKeys.project(projectId), "settings", "LEADER"] as const)
      : ([...workNoteKeys.project(projectId), "settings"] as const),
  reportKnowledgeStatus: (projectId: string, reportId: string) =>
    [
      ...workNoteKeys.project(projectId),
      "report",
      reportId,
      "knowledge-status",
    ] as const,
  reportKnowledgeChunks: (
    projectId: string,
    reportId: string,
    version?: number,
  ) =>
    [
      ...workNoteKeys.project(projectId),
      "report",
      reportId,
      "knowledge-chunks",
      version ?? "latest",
    ] as const,
};

export const workNotesApi = {
  listTaskNotes(projectId: string, taskId: string, signal?: AbortSignal) {
    return apiClient<WorkNotesPage<TaskNote>>(
      `${projectPath(projectId)}/tasks/${encodeURIComponent(taskId)}/notes?${listQuery({ pageSize: 100 })}`,
      { signal, cache: "no-store" },
    );
  },
  listProjectTaskNotes(
    projectId: string,
    page: number,
    signal?: AbortSignal,
    reviewStatus?: TaskNoteReviewStatus | "ALL",
    taskId?: string,
    pageSize = WORK_NOTES_LIST_PAGE_SIZE,
  ) {
    const params = new URLSearchParams(listQuery({ page, pageSize }));
    if (reviewStatus && reviewStatus !== "ALL") {
      params.set("reviewStatus", reviewStatus);
    }
    const trimmedTaskId = taskId?.trim();
    if (trimmedTaskId && trimmedTaskId !== "ALL") {
      params.set("taskId", trimmedTaskId);
    }
    return apiClient<WorkNotesPage<TaskNote>>(
      `${projectPath(projectId)}/work-notes?${params.toString()}`,
      { signal, cache: "no-store" },
    );
  },
  getProjectTaskNote(projectId: string, noteId: string, signal?: AbortSignal) {
    return apiClient<TaskNote>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}`,
      { signal, cache: "no-store" },
    );
  },
  taskNoteAction(
    projectId: string,
    noteId: string,
    action: TaskNoteAction,
    comment?: string,
  ) {
    return apiClient<TaskNote>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/${action}`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({ ...(comment ? { comment } : {}) }),
      },
    );
  },
  getTaskNoteKnowledgeStatus(
    projectId: string,
    noteId: string,
    signal?: AbortSignal,
  ) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/knowledge-status`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  getTaskNoteKnowledgeChunks(
    projectId: string,
    noteId: string,
    options?: Readonly<{
      limit?: number;
      offset?: number;
      signal?: AbortSignal;
    }>,
  ) {
    const params = new URLSearchParams();
    if (typeof options?.limit === "number") {
      params.set("limit", String(options.limit));
    }
    if (typeof options?.offset === "number" && options.offset > 0) {
      params.set("offset", String(options.offset));
    }
    const query = params.size > 0 ? `?${params.toString()}` : "";
    return apiClient<DocumentKnowledgeChunksResponse>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/knowledge-chunks${query}`,
      {
        signal: options?.signal,
        cache: "no-store",
      },
    );
  },
  syncTaskNoteToSag(projectId: string, noteId: string) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/knowledge-sync`,
      {
        method: "POST",
        headers: csrfHeaders(),
      },
    );
  },
  controlTaskNoteKnowledge(
    projectId: string,
    noteId: string,
    action: DocumentKnowledgeControlAction,
  ) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/knowledge-control`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({ action }),
      },
    );
  },
  downloadTaskNoteFile(projectId: string, noteId: string) {
    const basePath = `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/file`;
    return downloadCaptureArtifactBlob(basePath);
  },
  deleteProjectTaskNote(projectId: string, noteId: string) {
    return apiClient<PurgeArtifactResult>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}`,
      {
        method: "DELETE",
        headers: csrfHeaders(),
      },
    );
  },
  purgeTaskNoteFile(
    projectId: string,
    noteId: string,
    options?: Readonly<{ reopen?: boolean; comment?: string }>,
  ) {
    const query = options?.reopen ? "?reopen=true" : "";
    return apiClient<PurgeArtifactResult>(
      `${projectPath(projectId)}/work-notes/${encodeURIComponent(noteId)}/file${query}`,
      {
        method: "DELETE",
        headers: csrfHeaders(),
        ...(options?.comment || options?.reopen
          ? {
              body: JSON.stringify({
                ...(options.reopen ? { reopen: true } : {}),
                ...(options.comment ? { comment: options.comment } : {}),
              }),
            }
          : {}),
      },
    );
  },
  bulkTaskNoteAction(
    projectId: string,
    input: Readonly<{
      ids: readonly string[];
      action: BulkTaskNoteGovernanceAction;
      comment?: string;
      reopen?: boolean;
    }>,
  ) {
    return apiClient<BulkGovernanceResult>(
      `${projectPath(projectId)}/work-notes/bulk-action`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(input),
      },
    );
  },
  createTaskNote(projectId: string, taskId: string, input: TaskNoteInput) {
    return apiClient<TaskNote>(
      `${projectPath(projectId)}/tasks/${encodeURIComponent(taskId)}/notes`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(input),
      },
    );
  },
  updateTaskNote(
    projectId: string,
    taskId: string,
    noteId: string,
    input: TaskNoteInput,
    options?: Readonly<{ ifMatch?: string }>,
  ) {
    return apiClient<TaskNote>(
      `${projectPath(projectId)}/tasks/${encodeURIComponent(taskId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: "PATCH",
        headers: {
          ...csrfHeaders(),
          ...(options?.ifMatch ? { "If-Match": options.ifMatch } : {}),
        },
        body: JSON.stringify(input),
      },
    );
  },
  deleteTaskNote(projectId: string, taskId: string, noteId: string) {
    return apiClient<void>(
      `${projectPath(projectId)}/tasks/${encodeURIComponent(taskId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: "DELETE",
        headers: csrfHeaders(),
      },
    );
  },
  listDocuments(
    projectId: string,
    status: DocumentStatus | "ALL",
    page: number,
    signal?: AbortSignal,
    pageSize = WORK_NOTES_LIST_PAGE_SIZE,
  ) {
    const params = new URLSearchParams(listQuery({ page, pageSize }));
    if (status !== "ALL") params.set("status", status);
    return apiClient<WorkNotesPage<ProjectDocumentSummary>>(
      `${projectPath(projectId)}/documents?${params}`,
      { signal, cache: "no-store" },
    );
  },
  getDocument(projectId: string, documentId: string, signal?: AbortSignal) {
    return apiClient<ProjectDocument>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  createDocument(projectId: string, input: ProjectDocumentInput) {
    return apiClient<ProjectDocument>(`${projectPath(projectId)}/documents`, {
      method: "POST",
      headers: csrfHeaders(),
      body: JSON.stringify(input),
    });
  },
  updateDocument(
    projectId: string,
    documentId: string,
    input: ProjectDocumentInput,
    options?: Readonly<{ ifMatch?: string }>,
  ) {
    return apiClient<ProjectDocument>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}`,
      {
        method: "PATCH",
        headers: {
          ...csrfHeaders(),
          ...(options?.ifMatch ? { "If-Match": options.ifMatch } : {}),
        },
        body: JSON.stringify(input),
      },
    );
  },
  deleteDocument(projectId: string, documentId: string) {
    return apiClient<DeleteProjectDocumentResult>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}`,
      {
        method: "DELETE",
        headers: csrfHeaders(),
      },
    );
  },
  createDocumentUploadIntent(
    projectId: string,
    documentId: string,
    input: DocumentUploadIntentInput,
    signal?: AbortSignal,
  ) {
    return apiClient<DocumentUploadIntentResponse>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/file/upload-intent`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(input),
        ...(signal ? { signal } : {}),
      },
    );
  },
  confirmDocumentUpload(
    projectId: string,
    documentId: string,
    input: DocumentConfirmUploadInput,
    signal?: AbortSignal,
  ) {
    return apiClient<ProjectDocument>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/file/confirm-upload`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(input),
        ...(signal ? { signal } : {}),
      },
    );
  },
  uploadDocumentFile(
    projectId: string,
    documentId: string,
    file: File,
    options?: Readonly<{
      sha256?: string;
      autoSyncSag?: boolean;
      onProgress?: (percent: number, loaded: number, total: number) => void;
      signal?: AbortSignal;
    }>,
  ) {
    const isMockedApiClient =
      typeof (apiClient as unknown as { mock?: unknown }).mock === "object";
    if (!isMockedApiClient) {
      return uploadDocumentFileWithProgress(
        projectId,
        documentId,
        file,
        options,
      );
    }
    const headers = new Headers(csrfHeaders());
    headers.set("Content-Type", file.type || "application/octet-stream");
    headers.set("X-File-Name", encodeURIComponent(file.name));
    if (options?.sha256) {
      headers.set("X-Content-Sha256", options.sha256);
    }
    if (options?.autoSyncSag) {
      headers.set("X-Auto-Sync-Sag", "true");
    }
    options?.onProgress?.(50, Math.floor(file.size / 2), file.size);
    return apiClient<ProjectDocument>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/file`,
      {
        method: "PUT",
        headers,
        body: file,
        ...(options?.signal ? { signal: options.signal } : {}),
      },
    ).then((res) => {
      options?.onProgress?.(100, file.size, file.size);
      return res;
    });
  },
  getDocumentKnowledgeStatus(
    projectId: string,
    documentId: string,
    signal?: AbortSignal,
  ) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/knowledge-status`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  getDocumentKnowledgeChunks(
    projectId: string,
    documentId: string,
    options?: Readonly<{
      limit?: number;
      offset?: number;
      signal?: AbortSignal;
    }>,
  ) {
    const params = new URLSearchParams();
    if (typeof options?.limit === "number") {
      params.set("limit", String(options.limit));
    }
    if (typeof options?.offset === "number" && options.offset > 0) {
      params.set("offset", String(options.offset));
    }
    const query = params.size > 0 ? `?${params.toString()}` : "";
    return apiClient<DocumentKnowledgeChunksResponse>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/knowledge-chunks${query}`,
      {
        signal: options?.signal,
        cache: "no-store",
      },
    );
  },
  syncDocumentToSag(projectId: string, documentId: string) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/knowledge-sync`,
      {
        method: "POST",
        headers: csrfHeaders(),
      },
    );
  },
  controlDocumentKnowledge(
    projectId: string,
    documentId: string,
    action: DocumentKnowledgeControlAction,
  ) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/knowledge-control`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({ action }),
      },
    );
  },
  downloadDocumentFile(
    projectId: string,
    documentId: string,
    version?: number,
  ) {
    const basePath = `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/file`;
    return downloadCaptureArtifactBlob(basePath, version);
  },
  documentAction(
    projectId: string,
    documentId: string,
    action: DocumentAction,
    comment?: string,
  ) {
    return apiClient<ProjectDocument>(
      `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/${action}`,
      {
        method: "POST",
        headers: csrfHeaders(),
        ...(action === "comment" ||
        action === "approve" ||
        action === "request-changes" ||
        action === "reject"
          ? { body: JSON.stringify({ ...(comment ? { comment } : {}) }) }
          : {}),
      },
    );
  },
  getReportSettings(
    projectId: string,
    signal?: AbortSignal,
    scope?: WorkReportScope,
  ) {
    const query = scope && scope !== "MEMBER" ? `?scope=${scope}` : "";
    return apiClient<WorkReportSettings>(
      `${projectPath(projectId)}/work-report-settings${query}`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  updateReportReminder(
    projectId: string,
    reminderLeadMinutes: number | null,
    scope: WorkReportScope,
  ) {
    return apiClient<WorkReportSettings>(
      `${projectPath(projectId)}/work-report-settings`,
      {
        method: "PATCH",
        headers: csrfHeaders(),
        body: JSON.stringify({ reminderLeadMinutes, scope }),
      },
    );
  },
  updateReportSettings(
    projectId: string,
    frequency: ReportFrequency,
    scope?: WorkReportScope,
  ) {
    return apiClient<WorkReportSettings>(
      `${projectPath(projectId)}/work-report-settings`,
      {
        method: "PATCH",
        headers: csrfHeaders(),
        body: JSON.stringify(
          scope && scope !== "MEMBER" ? { frequency, scope } : { frequency },
        ),
      },
    );
  },
  listReports(
    projectId: string,
    status: WorkReportStatus | "ALL",
    page: number,
    signal?: AbortSignal,
    scope?: WorkReportScope,
    filters?: WorkReportsListFilters,
  ) {
    const params = new URLSearchParams(listQuery({ page, pageSize: 100 }));
    if (status !== "ALL") params.set("status", status);
    if (scope && scope !== "MEMBER") params.set("scope", scope);
    const trimmedDocId = filters?.documentId?.trim();
    if (trimmedDocId) params.set("documentId", trimmedDocId);
    const trimmedTaskId = filters?.taskId?.trim();
    if (trimmedTaskId) params.set("taskId", trimmedTaskId);
    return apiClient<WorkNotesPage<WorkReport>>(
      `${projectPath(projectId)}/work-reports?${params}`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  getWorkReport(projectId: string, reportId: string, signal?: AbortSignal) {
    return apiClient<WorkReport>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  saveCurrentReport(
    projectId: string,
    input: WorkReportInput,
    scope?: WorkReportScope,
  ) {
    const query = scope && scope !== "MEMBER" ? `?scope=${scope}` : "";
    return apiClient<WorkReport>(
      `${projectPath(projectId)}/work-reports${query}`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(input),
      },
    );
  },
  updateReport(
    projectId: string,
    reportId: string,
    input: WorkReportInput,
    options?: Readonly<{ ifMatch?: string }>,
  ) {
    return apiClient<WorkReport>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}`,
      {
        method: "PATCH",
        headers: {
          ...csrfHeaders(),
          ...(options?.ifMatch ? { "If-Match": options.ifMatch } : {}),
        },
        body: JSON.stringify(input),
      },
    );
  },
  reportAction(
    projectId: string,
    reportId: string,
    action: ReportAction,
    comment?: string,
  ) {
    return apiClient<WorkReport>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/${action}`,
      {
        method: "POST",
        headers: csrfHeaders(),
        ...(action === "approve" ||
        action === "request-changes" ||
        action === "reject"
          ? { body: JSON.stringify({ ...(comment ? { comment } : {}) }) }
          : {}),
      },
    );
  },
  getWorkReportKnowledgeStatus(
    projectId: string,
    reportId: string,
    signal?: AbortSignal,
  ) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/knowledge-status`,
      {
        signal,
        cache: "no-store",
      },
    );
  },
  getWorkReportKnowledgeChunks(
    projectId: string,
    reportId: string,
    options?: Readonly<{
      limit?: number;
      offset?: number;
      signal?: AbortSignal;
    }>,
  ) {
    const params = new URLSearchParams();
    if (typeof options?.limit === "number") {
      params.set("limit", String(options.limit));
    }
    if (typeof options?.offset === "number" && options.offset > 0) {
      params.set("offset", String(options.offset));
    }
    const query = params.size > 0 ? `?${params.toString()}` : "";
    return apiClient<DocumentKnowledgeChunksResponse>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/knowledge-chunks${query}`,
      {
        signal: options?.signal,
        cache: "no-store",
      },
    );
  },
  syncWorkReportToSag(projectId: string, reportId: string) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/knowledge-sync`,
      {
        method: "POST",
        headers: csrfHeaders(),
      },
    );
  },
  controlWorkReportKnowledge(
    projectId: string,
    reportId: string,
    action: DocumentKnowledgeControlAction,
  ) {
    return apiClient<DocumentKnowledgeStatus>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/knowledge-control`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({ action }),
      },
    );
  },
  downloadWorkReportFile(projectId: string, reportId: string) {
    const basePath = `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/file`;
    return downloadCaptureArtifactBlob(basePath);
  },
  purgeWorkReportFile(
    projectId: string,
    reportId: string,
    options?: Readonly<{ reopen?: boolean; comment?: string }>,
  ) {
    const query = options?.reopen ? "?reopen=true" : "";
    return apiClient<PurgeArtifactResult>(
      `${projectPath(projectId)}/work-reports/${encodeURIComponent(reportId)}/file${query}`,
      {
        method: "DELETE",
        headers: csrfHeaders(),
        ...(options?.comment || options?.reopen
          ? {
              body: JSON.stringify({
                ...(options.reopen ? { reopen: true } : {}),
                ...(options.comment ? { comment: options.comment } : {}),
              }),
            }
          : {}),
      },
    );
  },
  bulkWorkReportAction(
    projectId: string,
    input: Readonly<{
      ids: readonly string[];
      action: BulkWorkReportGovernanceAction;
      comment?: string;
      reopen?: boolean;
    }>,
  ) {
    return apiClient<BulkGovernanceResult>(
      `${projectPath(projectId)}/work-reports/bulk-action`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(input),
      },
    );
  },
};

export function useTaskNotesQuery(projectId: string, taskId: string) {
  return useQuery({
    queryKey: workNoteKeys.taskNotes(projectId, taskId),
    queryFn: ({ signal }) =>
      workNotesApi.listTaskNotes(projectId, taskId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(taskId),
    retry: false,
    staleTime: 10_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const items = query.state.data?.data;
      const active = Boolean(
        items?.some(
          (item) =>
            (item.reviewStatus ?? "PENDING_REVIEW") === "APPROVED" &&
            isKnowledgeSyncActive(item.knowledgeSync),
        ),
      );
      return computeAdaptiveKnowledgePollInterval(
        active,
        query.state.dataUpdateCount,
        4_000,
        20_000,
      );
    },
  });
}

export function useProjectTaskNotesQuery(
  projectId: string,
  page: number,
  reviewStatus?: TaskNoteReviewStatus | "ALL",
  taskId?: string,
  pageSize = WORK_NOTES_LIST_PAGE_SIZE,
) {
  const normalizedTaskId =
    taskId && taskId.trim() !== "" && taskId !== "ALL" ? taskId.trim() : undefined;
  const baseKey =
    reviewStatus && reviewStatus !== "ALL"
      ? ([...workNoteKeys.projectNotes(projectId, page), reviewStatus] as const)
      : workNoteKeys.projectNotes(projectId, page);
  const scopedKey = normalizedTaskId
    ? ([...baseKey, { taskId: normalizedTaskId }] as const)
    : baseKey;
  const key =
    pageSize === WORK_NOTES_LIST_PAGE_SIZE
      ? scopedKey
      : ([...scopedKey, { pageSize }] as const);
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      workNotesApi.listProjectTaskNotes(
        projectId,
        page,
        signal,
        reviewStatus,
        normalizedTaskId,
        pageSize,
      ),
    enabled: isWorkNoteId(projectId),
    retry: false,
    staleTime: 10_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const items = query.state.data?.data;
      const active = Boolean(
        items?.some(
          (item) =>
            (item.reviewStatus ?? "PENDING_REVIEW") === "APPROVED" &&
            isKnowledgeSyncActive(item.knowledgeSync),
        ),
      );
      return computeAdaptiveKnowledgePollInterval(
        active,
        query.state.dataUpdateCount,
        4_000,
        20_000,
      );
    },
  });
}

export function useProjectTaskNoteQuery(projectId: string, noteId: string) {
  return useQuery({
    queryKey: workNoteKeys.note(projectId, noteId),
    queryFn: ({ signal }) =>
      workNotesApi.getProjectTaskNote(projectId, noteId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(noteId),
    retry: false,
    staleTime: 15_000,
  });
}

export function useTaskNoteKnowledgeStatusQuery(
  projectId: string,
  noteId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: workNoteKeys.noteKnowledgeStatus(projectId, noteId),
    queryFn: ({ signal }) =>
      workNotesApi.getTaskNoteKnowledgeStatus(projectId, noteId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(noteId) && enabled,
    retry: false,
    staleTime: 5_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      computeAdaptiveKnowledgePollInterval(
        isKnowledgeSyncActive(query.state.data),
        query.state.dataUpdateCount,
        2_000,
        15_000,
      ),
  });
}

export function useTaskNoteKnowledgeChunksQuery(
  projectId: string,
  noteId: string,
  enabled = true,
  version?: number,
) {
  return useQuery({
    queryKey: workNoteKeys.noteKnowledgeChunks(projectId, noteId, version),
    queryFn: ({ signal }) =>
      workNotesApi.getTaskNoteKnowledgeChunks(projectId, noteId, {
        limit: 100,
        signal,
      }),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(noteId) && enabled,
    retry: false,
    staleTime: 30_000,
  });
}

const ACTIVE_INGESTION_STATUSES = new Set([
  "QUEUED_OUTBOX",
  "QUEUED",
  "RECEIVED",
  "UPLOADING",
  "PARSING",
  "EXTRACTING",
  "INDEXING",
  "PROCESSING",
]);

const SETTLED_KNOWLEDGE_STATUSES = new Set([
  "DATA_READY",
  "KNOWLEDGE_READY",
  "READY",
]);

export function isKnowledgeSyncActive(sync?: DocumentKnowledgeStatus): boolean {
  if (!sync) return false;
  const normalized = (sync.status ?? "").toUpperCase();
  const stage = (sync.currentStage ?? "").toUpperCase();
  const docStatus = (sync.documentStatus ?? "").toUpperCase();
  const knowledgeStatus = (sync.knowledgeStatus ?? "").toUpperCase();
  const isKnowledgeSettled =
    sync.knowledgeReady === true ||
    SETTLED_KNOWLEDGE_STATUSES.has(knowledgeStatus);

  if (stage === "PAUSING" || docStatus === "PAUSING") {
    return true;
  }
  if (
    normalized === "PAUSED" ||
    stage === "PAUSED" ||
    docStatus === "PAUSED" ||
    normalized === "FAILED" ||
    normalized === "INDEX_FAILED" ||
    normalized === "REVOKED" ||
    docStatus === "FAILED"
  ) {
    return false;
  }
  if (
    docStatus === "PENDING" ||
    docStatus === "LOADING" ||
    docStatus === "EXTRACTING"
  ) {
    return true;
  }
  if (ACTIVE_INGESTION_STATUSES.has(normalized)) return true;
  if (
    (normalized === "SEARCH_READY" || sync.searchReady === true) &&
    !isKnowledgeSettled &&
    ["PROCESSING", "EXTRACTING", "QUEUED", "RUNNING", "PENDING"].includes(
      knowledgeStatus,
    )
  ) {
    return true;
  }
  return false;
}

export function useDocumentsQuery(
  projectId: string,
  status: DocumentStatus | "ALL",
  page: number,
  pageSize = WORK_NOTES_LIST_PAGE_SIZE,
) {
  return useQuery({
    queryKey:
      pageSize === WORK_NOTES_LIST_PAGE_SIZE
        ? workNoteKeys.documents(projectId, status, page)
        : ([
            ...workNoteKeys.documents(projectId, status, page),
            { pageSize },
          ] as const),
    queryFn: ({ signal }) =>
      workNotesApi.listDocuments(projectId, status, page, signal, pageSize),
    enabled: isWorkNoteId(projectId),
    retry: false,
    staleTime: 10_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const items = query.state.data?.data;
      const active = Boolean(
        items?.some(
          (item) =>
            item.status === "APPROVED" &&
            isKnowledgeSyncActive(item.knowledgeSync),
        ),
      );
      return computeAdaptiveKnowledgePollInterval(
        active,
        query.state.dataUpdateCount,
        4_000,
        20_000,
      );
    },
  });
}

export function useDocumentQuery(projectId: string, documentId: string) {
  return useQuery({
    queryKey: workNoteKeys.document(projectId, documentId),
    queryFn: ({ signal }) =>
      workNotesApi.getDocument(projectId, documentId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(documentId),
    retry: false,
    staleTime: 15_000,
  });
}

export function useDocumentKnowledgeStatusQuery(
  projectId: string,
  documentId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: workNoteKeys.documentKnowledgeStatus(projectId, documentId),
    queryFn: ({ signal }) =>
      workNotesApi.getDocumentKnowledgeStatus(projectId, documentId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(documentId) && enabled,
    retry: false,
    staleTime: 5_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      computeAdaptiveKnowledgePollInterval(
        isKnowledgeSyncActive(query.state.data),
        query.state.dataUpdateCount,
        2_000,
        15_000,
      ),
  });
}

export function useDocumentKnowledgeChunksQuery(
  projectId: string,
  documentId: string,
  enabled = true,
  version?: number,
) {
  return useQuery({
    queryKey: workNoteKeys.documentKnowledgeChunks(
      projectId,
      documentId,
      version,
    ),
    queryFn: ({ signal }) =>
      workNotesApi.getDocumentKnowledgeChunks(projectId, documentId, {
        limit: 100,
        signal,
      }),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(documentId) && enabled,
    retry: false,
    staleTime: 30_000,
  });
}

export async function computeFileSha256(file: File): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return "";
  }
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

class DirectCloudNetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DirectCloudNetworkError";
  }
}

function putFileDirectToCloudWithProgress(
  uploadUrl: string,
  file: File,
  headers: Readonly<Record<string, string>>,
  options?: Readonly<{
    onProgress?: (percent: number, loaded: number, total: number) => void;
    signal?: AbortSignal;
  }>,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.withCredentials = false;

    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException("Upload cancelled by user", "AbortError"));
    };
    if (options?.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options?.onProgress) {
        const percent = Math.min(
          98,
          Math.round((event.loaded / Math.max(1, event.total)) * 98),
        );
        options.onProgress(percent, event.loaded, event.total);
      }
    };

    xhr.onload = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Direct cloud upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      if (options?.signal?.aborted) {
        reject(new DOMException("Upload cancelled by user", "AbortError"));
        return;
      }
      reject(
        new DirectCloudNetworkError(
          "Direct cloud upload network or CORS error.",
        ),
      );
    };

    xhr.onabort = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Upload cancelled by user", "AbortError"));
    };

    xhr.send(file);
  });
}

function uploadDocumentFileLegacyProxyAttempt(
  projectId: string,
  documentId: string,
  file: File,
  options?: Readonly<{
    sha256?: string;
    autoSyncSag?: boolean;
    onProgress?: (percent: number, loaded: number, total: number) => void;
    signal?: AbortSignal;
  }>,
): Promise<{ status: number; document?: ProjectDocument; errorMessage?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const path = `${projectPath(projectId)}/documents/${encodeURIComponent(documentId)}/file`;
    xhr.open("PUT", `/api/backend${path}`, true);
    xhr.withCredentials = true;

    const csrf = csrfHeaders() as Record<string, string>;
    for (const [key, value] of Object.entries(csrf)) {
      xhr.setRequestHeader(key, value);
    }
    const orgId = getExpectedOrganizationId();
    if (orgId) {
      xhr.setRequestHeader("X-Expected-Organization-Id", orgId);
    }
    xhr.setRequestHeader(
      "Content-Type",
      file.type || "application/octet-stream",
    );
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    if (options?.sha256) {
      xhr.setRequestHeader("X-Content-Sha256", options.sha256);
    }
    if (options?.autoSyncSag) {
      xhr.setRequestHeader("X-Auto-Sync-Sag", "true");
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException("Upload cancelled by user", "AbortError"));
    };
    if (options?.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options?.onProgress) {
        const percent = Math.min(
          98,
          Math.round((event.loaded / Math.max(1, event.total)) * 98),
        );
        options.onProgress(percent, event.loaded, event.total);
      }
    };

    xhr.onload = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as ProjectDocument;
          options?.onProgress?.(100, file.size, file.size);
          resolve({ status: xhr.status, document: parsed });
        } catch {
          reject(new Error("Invalid response payload from document upload."));
        }
      } else {
        let message = `Upload failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            message?: string;
            code?: string;
          };
          if (parsed.message) message = parsed.message;
          else if (parsed.code) message = parsed.code;
        } catch {
          // ignore JSON parse error
        }
        resolve({ status: xhr.status, errorMessage: message });
      }
    };

    xhr.onerror = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      reject(new Error("Network error while uploading document."));
    };

    xhr.onabort = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Upload cancelled by user", "AbortError"));
    };

    xhr.send(file);
  });
}

async function uploadDocumentFileLegacyProxy(
  projectId: string,
  documentId: string,
  file: File,
  options?: Readonly<{
    sha256?: string;
    autoSyncSag?: boolean;
    onProgress?: (percent: number, loaded: number, total: number) => void;
    signal?: AbortSignal;
  }>,
): Promise<ProjectDocument> {
  let attempt = await uploadDocumentFileLegacyProxyAttempt(
    projectId,
    documentId,
    file,
    options,
  );
  if (attempt.status === 401 && typeof window !== "undefined") {
    await recoverAuthSession();
    attempt = await uploadDocumentFileLegacyProxyAttempt(
      projectId,
      documentId,
      file,
      options,
    );
  }
  if (attempt.document) {
    return attempt.document;
  }
  throw new Error(attempt.errorMessage ?? `Upload failed (${attempt.status})`);
}

export async function uploadDocumentFileWithProgress(
  projectId: string,
  documentId: string,
  file: File,
  options?: Readonly<{
    sha256?: string;
    autoSyncSag?: boolean;
    onProgress?: (percent: number, loaded: number, total: number) => void;
    signal?: AbortSignal;
  }>,
): Promise<ProjectDocument> {
  if (options?.signal?.aborted) {
    throw new DOMException("Upload cancelled by user", "AbortError");
  }

  const candidateSha = options?.sha256?.trim().toLowerCase() ?? "";
  const sha256 = /^[a-f0-9]{64}$/.test(candidateSha)
    ? candidateSha
    : (await computeFileSha256(file)).trim().toLowerCase();

  if (options?.signal?.aborted) {
    throw new DOMException("Upload cancelled by user", "AbortError");
  }

  if (/^[a-f0-9]{64}$/.test(sha256) && file.size > 0) {
    let intent: DocumentUploadIntentResponse | null = null;
    try {
      intent = await workNotesApi.createDocumentUploadIntent(
        projectId,
        documentId,
        {
          fileName: file.name,
          contentType: file.type || "application/octet-stream",
          size: file.size,
          sha256,
        },
        options?.signal,
      );
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      if (status !== 404 && status !== 501) {
        throw error;
      }
    }

    if (intent?.mode === "DEDUPLICATED" && intent.uploadToken) {
      options?.onProgress?.(100, file.size, file.size);
      return workNotesApi.confirmDocumentUpload(
        projectId,
        documentId,
        {
          uploadToken: intent.uploadToken,
          ...(options?.autoSyncSag ? { autoSyncSag: true } : {}),
        },
        options?.signal,
      );
    }

    if (
      intent?.mode === "DIRECT_PUT" &&
      intent.uploadUrl &&
      intent.uploadToken
    ) {
      const signedHeaders: Record<string, string> = intent.headers
        ? { ...intent.headers }
        : {
            "Content-Type":
              intent.canonicalContentType ||
              file.type ||
              "application/octet-stream",
          };
      try {
        await putFileDirectToCloudWithProgress(
          intent.uploadUrl,
          file,
          signedHeaders,
          {
            onProgress: options?.onProgress,
            signal: options?.signal,
          },
        );
      } catch (error) {
        if (
          error instanceof DirectCloudNetworkError &&
          !options?.signal?.aborted
        ) {
          return uploadDocumentFileLegacyProxy(projectId, documentId, file, {
            ...options,
            sha256,
          });
        }
        throw error;
      }

      const confirmed = await workNotesApi.confirmDocumentUpload(
        projectId,
        documentId,
        {
          uploadToken: intent.uploadToken,
          ...(options?.autoSyncSag ? { autoSyncSag: true } : {}),
        },
        options?.signal,
      );
      options?.onProgress?.(100, file.size, file.size);
      return confirmed;
    }
  }

  return uploadDocumentFileLegacyProxy(projectId, documentId, file, {
    ...options,
    ...(sha256 ? { sha256 } : {}),
  });
}

export function deriveKnowledgeAvailability(input: Readonly<{
  reviewVerdict: string;
  knowledgeAvailability?: KnowledgeAvailabilityDto;
  knowledgeSync?: DocumentKnowledgeStatus;
  activeApprovedKnowledgeSync?: DocumentKnowledgeStatus;
  currentVersion?: number;
  approvedVersion?: number | null;
  canControlKnowledge?: boolean;
}>): KnowledgeAvailabilityDto {
  if (input.knowledgeAvailability) {
    return input.knowledgeAvailability;
  }

  const normalizedVerdict = (input.reviewVerdict || "DRAFT").toUpperCase();
  const currentVersion =
    typeof input.currentVersion === "number" && input.currentVersion >= 1
      ? Math.trunc(input.currentVersion)
      : (input.knowledgeSync?.version ?? 1);
  const approvedVersion =
    typeof input.approvedVersion === "number" && input.approvedVersion >= 1
      ? Math.trunc(input.approvedVersion)
      : normalizedVerdict === "APPROVED"
        ? currentVersion
        : null;
  const canControl = Boolean(input.canControlKnowledge);

  const isSyncIndexed = (sync?: DocumentKnowledgeStatus): boolean => {
    if (!sync) return false;
    const st = (sync.status ?? "").toUpperCase();
    const docSt = (sync.documentStatus ?? "").toUpperCase();
    const knSt = (sync.knowledgeStatus ?? "").toUpperCase();
    const stage = (sync.currentStage ?? "").toUpperCase();
    if (
      st === "REVOKED" ||
      st === "FAILED" ||
      st === "INDEX_FAILED" ||
      st === "PAUSED" ||
      st === "PAUSING" ||
      docSt === "FAILED" ||
      docSt === "PAUSED" ||
      docSt === "PENDING" ||
      docSt === "LOADING" ||
      docSt === "EXTRACTING"
    ) {
      return false;
    }
    const settled =
      sync.knowledgeReady === true ||
      knSt === "DATA_READY" ||
      knSt === "KNOWLEDGE_READY" ||
      knSt === "READY";
    return (
      st === "COMPLETED" ||
      st === "KNOWLEDGE_READY" ||
      st === "READY" ||
      ((st === "SEARCH_READY" || sync.searchReady === true || stage === "COMPLETE") &&
        (settled ||
          (![
            "PROCESSING",
            "EXTRACTING",
            "RUNNING",
            "QUEUED",
            "PENDING",
          ].includes(knSt) &&
            (sync.progress ?? 100) >= 100)))
    );
  };

  const approvedSync =
    input.activeApprovedKnowledgeSync ??
    (approvedVersion !== null && input.knowledgeSync?.version === approvedVersion
      ? input.knowledgeSync
      : undefined);
  const activeIndexedVersion =
    approvedVersion !== null && isSyncIndexed(approvedSync)
      ? approvedVersion
      : null;

  const hasApprovedVersion = approvedVersion !== null && approvedVersion >= 1;
  if (normalizedVerdict !== "APPROVED" && !hasApprovedVersion) {
    return {
      reviewVerdict: normalizedVerdict,
      indexState: "NOT_ELIGIBLE",
      currentVersion,
      approvedVersion: null,
      activeIndexedVersion: null,
      pendingVersion: null,
      progress: 0,
      lastAttemptAt: null,
      attemptCount: 0,
      nextAttemptAt: null,
      outboxStatus: null,
      sanitizedErrorCode: null,
      canRetry: false,
      canRevoke: false,
    };
  }

  const targetSync =
    normalizedVerdict === "APPROVED"
      ? (input.knowledgeSync ?? approvedSync)
      : (approvedSync ?? input.knowledgeSync);

  const rawStatus = (targetSync?.status ?? "NOT_SYNCED").toUpperCase();
  const rawStage = (targetSync?.currentStage ?? targetSync?.parserStatus ?? "").toUpperCase();
  const rawDocStatus = (targetSync?.documentStatus ?? "").toUpperCase();

  let indexState: KnowledgeIndexState = "UNVERIFIED";
  if (rawStatus === "REVOKED" || rawStage === "REVOKED") {
    indexState = "REVOKED";
  } else if (
    rawStatus === "FAILED" ||
    rawStatus === "INDEX_FAILED" ||
    rawStatus === "ERROR" ||
    rawDocStatus === "FAILED"
  ) {
    indexState = "FAILED";
  } else if (
    rawStatus === "PAUSED" ||
    rawStatus === "PAUSING" ||
    rawStage === "PAUSED" ||
    rawStage === "PAUSING" ||
    rawDocStatus === "PAUSED" ||
    rawDocStatus === "PAUSING"
  ) {
    indexState = "PAUSED";
  } else if (rawStatus === "UNVERIFIED" || rawStatus === "NOT_SYNCED") {
    indexState = "UNVERIFIED";
  } else if (isSyncIndexed(targetSync)) {
    indexState = "INDEXED";
  } else if (
    rawStatus === "QUEUED_OUTBOX" ||
    rawStatus === "QUEUED" ||
    rawStatus === "RECEIVED" ||
    rawStage === "QUEUED" ||
    rawStage.includes("OUTBOX") ||
    (rawStage.includes("RECEIVE") &&
      rawDocStatus !== "LOADING" &&
      rawStatus !== "UPLOADING")
  ) {
    indexState = "QUEUED";
  } else if (targetSync) {
    indexState = "INDEXING";
  }

  const rawErrorCode =
    targetSync?.error &&
    typeof targetSync.error === "object" &&
    typeof (targetSync.error as Record<string, unknown>).code === "string"
      ? String((targetSync.error as Record<string, unknown>).code).toUpperCase()
      : null;

  const knownCodes = new Set<SanitizedKnowledgeErrorCode>([
    "SAG_UNAVAILABLE",
    "SAG_PARSE_FAILED",
    "SAG_EXTRACT_FAILED",
    "SAG_INDEX_FAILED",
    "SAG_TIMEOUT",
    "SAG_STORAGE_ERROR",
    "SAG_UNKNOWN_ERROR",
  ]);
  const sanitizedErrorCode: SanitizedKnowledgeErrorCode | null =
    rawErrorCode && knownCodes.has(rawErrorCode as SanitizedKnowledgeErrorCode)
      ? (rawErrorCode as SanitizedKnowledgeErrorCode)
      : indexState === "FAILED"
        ? "SAG_UNKNOWN_ERROR"
        : null;

  const pendingVersion =
    activeIndexedVersion !== null && currentVersion > activeIndexedVersion
      ? currentVersion
      : indexState === "QUEUED" || indexState === "INDEXING"
        ? currentVersion
        : null;

  return {
    reviewVerdict: normalizedVerdict,
    indexState,
    currentVersion,
    approvedVersion,
    activeIndexedVersion:
      indexState === "INDEXED"
        ? (activeIndexedVersion ?? approvedVersion ?? currentVersion)
        : activeIndexedVersion,
    pendingVersion,
    progress:
      typeof targetSync?.progress === "number" && Number.isFinite(targetSync.progress)
        ? Math.max(0, Math.min(100, Math.round(targetSync.progress)))
        : indexState === "INDEXED"
          ? 100
          : 0,
    lastAttemptAt: targetSync?.syncedAt ?? targetSync?.updatedAt ?? null,
    attemptCount: 0,
    nextAttemptAt: null,
    outboxStatus: null,
    sanitizedErrorCode,
    canRetry:
      canControl &&
      normalizedVerdict === "APPROVED" &&
      (indexState === "FAILED" || indexState === "UNVERIFIED"),
    canRevoke:
      canControl &&
      hasApprovedVersion &&
      indexState !== "REVOKED",
  };
}

export function useWorkReportsQuery(
  projectId: string,
  statusOrOptions: WorkReportStatus | "ALL" | WorkReportsQueryOptions,
  page?: number,
  scope?: WorkReportScope,
  enabled?: boolean,
  filters?: WorkReportsListFilters,
): ReturnType<typeof useQuery<WorkNotesPage<WorkReport>>>;
export function useWorkReportsQuery(
  projectId: string,
  statusOrOptions: WorkReportStatus | "ALL" | WorkReportsQueryOptions = "ALL",
  page = 1,
  scope: WorkReportScope = "MEMBER",
  enabled = true,
  filters?: WorkReportsListFilters,
) {
  const isOptionsObject =
    typeof statusOrOptions === "object" && statusOrOptions !== null;
  const resolvedStatus: WorkReportStatus | "ALL" = isOptionsObject
    ? (statusOrOptions.status ?? "ALL")
    : statusOrOptions;
  const resolvedPage = isOptionsObject ? (statusOrOptions.page ?? 1) : page;
  const resolvedScope: WorkReportScope = isOptionsObject
    ? (statusOrOptions.scope ?? "MEMBER")
    : scope;
  const resolvedEnabled = isOptionsObject
    ? (statusOrOptions.enabled ?? true)
    : enabled;
  const resolvedFilters: WorkReportsListFilters | undefined = isOptionsObject
    ? statusOrOptions.documentId || statusOrOptions.taskId
      ? {
          ...(statusOrOptions.documentId
            ? { documentId: statusOrOptions.documentId }
            : {}),
          ...(statusOrOptions.taskId ? { taskId: statusOrOptions.taskId } : {}),
        }
      : undefined
    : filters;

  return useQuery({
    queryKey: workNoteKeys.reports(
      projectId,
      resolvedStatus,
      resolvedPage,
      resolvedScope,
      resolvedFilters,
    ),
    queryFn: ({ signal }) =>
      resolvedFilters
        ? workNotesApi.listReports(
            projectId,
            resolvedStatus,
            resolvedPage,
            signal,
            resolvedScope === "LEADER" ? "LEADER" : undefined,
            resolvedFilters,
          )
        : resolvedScope === "LEADER"
          ? workNotesApi.listReports(
              projectId,
              resolvedStatus,
              resolvedPage,
              signal,
              "LEADER",
            )
          : workNotesApi.listReports(
              projectId,
              resolvedStatus,
              resolvedPage,
              signal,
            ),
    enabled: isWorkNoteId(projectId) && resolvedEnabled,
    retry: false,
    staleTime: 10_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const items = query.state.data?.data;
      const active = Boolean(
        items?.some(
          (item) =>
            item.status === "APPROVED" &&
            isKnowledgeSyncActive(item.knowledgeSync),
        ),
      );
      return computeAdaptiveKnowledgePollInterval(
        active,
        query.state.dataUpdateCount,
        4_000,
        20_000,
      );
    },
  });
}

export function useWorkReportQuery(
  projectId: string,
  reportId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: workNoteKeys.report(projectId, reportId),
    queryFn: ({ signal }) =>
      workNotesApi.getWorkReport(projectId, reportId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(reportId) && enabled,
    retry: false,
    staleTime: 15_000,
  });
}

export function useWorkReportKnowledgeStatusQuery(
  projectId: string,
  reportId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: workNoteKeys.reportKnowledgeStatus(projectId, reportId),
    queryFn: ({ signal }) =>
      workNotesApi.getWorkReportKnowledgeStatus(projectId, reportId, signal),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(reportId) && enabled,
    retry: false,
    staleTime: 5_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      computeAdaptiveKnowledgePollInterval(
        isKnowledgeSyncActive(query.state.data),
        query.state.dataUpdateCount,
        2_000,
        15_000,
      ),
  });
}

export function useWorkReportKnowledgeChunksQuery(
  projectId: string,
  reportId: string,
  enabled = true,
  version?: number,
) {
  return useQuery({
    queryKey: workNoteKeys.reportKnowledgeChunks(projectId, reportId, version),
    queryFn: ({ signal }) =>
      workNotesApi.getWorkReportKnowledgeChunks(projectId, reportId, {
        limit: 100,
        signal,
      }),
    enabled: isWorkNoteId(projectId) && isWorkNoteId(reportId) && enabled,
    retry: false,
    staleTime: 30_000,
  });
}

export function useWorkReportSettingsQuery(
  projectId: string,
  scope: WorkReportScope = "MEMBER",
  enabled = true,
) {
  return useQuery({
    queryKey: workNoteKeys.settings(projectId, scope),
    queryFn: ({ signal }) =>
      scope === "LEADER"
        ? workNotesApi.getReportSettings(projectId, signal, "LEADER")
        : workNotesApi.getReportSettings(projectId, signal),
    enabled: isWorkNoteId(projectId) && enabled,
    retry: false,
    staleTime: 15_000,
  });
}

export function useWorkNotesMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
  invalidationKeys: readonly (readonly unknown[])[],
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all(
        invalidationKeys.map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function isWorkNoteId(value: string) {
  return /^[a-f\d]{24}$/i.test(value);
}
