/**
 * Continuum AI — Knowledge Handover Frontend Contract & Domain Types
 * Aligned 100% with handover-v1.openapi.yaml & BE HandoverWorkflowController.
 */

export type HandoverStatus = "OPEN" | "COMPLETED" | "CANCELLED";

export type HandoverCapability =
  | "READ"
  | "MANAGE"
  | "RECEIVE"
  | "REVIEW"
  | "TRANSFER"
  | "FOLLOW_UP";

export type SourceRefKind =
  | "TASK_NOTE"
  | "PROJECT_DOCUMENT"
  | "WORK_REPORT"
  | "KNOWLEDGE_OBJECT";

export type CitationLocatorKind = "CHUNK" | "PAGE" | "LINE" | "SECTION";

export type PublishReviewDecision = "CONTENT_APPROVED" | "GAP_REMAINS";

export type PublishImpact = "UNCHANGED" | "CHANGED";

export type UnderstandingDecision = "UNDERSTOOD" | "NEEDS_CLARIFICATION";

export type ItemAcknowledgementState =
  | "PENDING"
  | "UNDERSTOOD"
  | "NEEDS_CLARIFICATION";

export type EvidenceReviewOutcome = "ACCEPTED" | "CHANGES_REQUESTED";

export type ItemEvidenceReviewState =
  | "NOT_REQUIRED"
  | "PENDING"
  | "ACCEPTED"
  | "CHANGES_REQUESTED";

export type ItemSourceState = "CURRENT" | "CHANGED";

export type HandoverJobKind = "SOURCE_PROPOSAL" | "GENERATION";

export type HandoverJobState =
  | "PENDING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "SUPERSEDED"
  | "CANCELLED";

export type TaskTransferChildResultState =
  | "PENDING"
  | "CONFIRMED"
  | "UNKNOWN"
  | "CONFLICT"
  | "FAILED";

export type TaskTransferAggregateState =
  | "PENDING"
  | "CONFIRMED"
  | "PARTIAL"
  | "UNKNOWN"
  | "CONFLICT"
  | "FAILED";

import type {
  KnowledgeAvailabilitySummary,
  KnowledgeIndexState,
} from "@/components/common/KnowledgeAvailabilityBadge";

export type HandoverSourceKnowledgeIndexState = KnowledgeIndexState;

export type HandoverSourceKnowledgeAvailabilityDto =
  KnowledgeAvailabilitySummary;

export interface HandoverSourceKnowledgeProjection {
  knowledgeIndexState?: HandoverSourceKnowledgeIndexState;
  knowledgeAvailability?: HandoverSourceKnowledgeAvailabilityDto;
}

export interface SourceRefDto {
  kind: SourceRefKind;
  id: string;
  version: string;
}

export type ProjectedSourceRefDto = SourceRefDto &
  HandoverSourceKnowledgeProjection;

export interface CitationDto {
  source: SourceRefDto;
  locator: {
    kind: CitationLocatorKind;
    value: string;
  };
}

export interface ReceiptDto {
  operationId: string;
  handoverId: string;
  version: number;
  status: HandoverStatus;
  revisionId: string | null;
  replayed: boolean;
}

export interface HandoverWorkflowProgressDto {
  step: 1 | 2 | 3 | 4;
  packageAccepted: boolean;
  selectedTaskCount: number;
  verifiedTaskCount: number;
}

export interface HandoverSummaryDto {
  id: string;
  projectId: string;
  teamId: string | null;
  departingUserId: string;
  assignedLeaderId: string;
  successorUserId: string | null;
  assignmentVersion: number;
  title: string;
  version: number;
  status: HandoverStatus;
  publishedRevisionId: string | null;
  draftVersion: number;
  targetCompletionDate: string;
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
  progress?: HandoverWorkflowProgressDto;
}

export interface AvailableItemDto {
  itemId: string;
  access: "AVAILABLE";
  contentVersion: number;
  title: string;
  body: string;
  isRequired: boolean;
  evidenceRequired: boolean;
  requirement: string;
  sources: ProjectedSourceRefDto[];
  citations: CitationDto[];
  contentReview: PublishReviewDecision;
  acknowledgement: ItemAcknowledgementState;
  acknowledgementNote?: string | null;
  acknowledgementAt?: string | null;
  evidenceReview: ItemEvidenceReviewState;
  optionalExceptionAccepted: boolean;
  sourceState: ItemSourceState;
}

export interface UnavailableItemDto {
  itemId: string;
  access: "UNAVAILABLE";
}

export type ItemProjectionDto = AvailableItemDto | UnavailableItemDto;

export interface RevisionProjectionDto {
  id: string;
  handoverId: string;
  number: number;
  publishedAt: string;
  publishedBy: string;
  items: ItemProjectionDto[];
  isCurrent: boolean;
}

export interface HandoverQaSourceScopeDto {
  officialReadableCount: number;
  taskNoteReadableCount: number;
}

export interface HandoverReadinessSummaryDto {
  selectedTaskCount: number;
  tasksWithNotesCount: number;
  verifiedTaskCount: number;
  totalItemCount: number;
  understoodItemCount: number;
  clarificationItemCount: number;
  pendingItemCount: number;
  openFollowUpCount: number;
  driftedSourceCount: number;
  revokedSourceCount: number;
}

export type PostAcceptanceLifecycleStage =
  | "AWAITING_ACCEPTANCE"
  | "ACCEPTED_PENDING_TRANSFER"
  | "TRANSFER_ATTENTION_REQUIRED"
  | "IN_PROGRESS_FOLLOW_UPS"
  | "READY_TO_COMPLETE"
  | "COMPLETED"
  | "CANCELLED";

export type PostAcceptanceTaskAssigneeScope =
  | "DEPARTING"
  | "SUCCESSOR"
  | "THIRD_PARTY"
  | "UNASSIGNED"
  | "UNAVAILABLE";

export type PostAcceptanceTaskTransferState =
  | "PENDING"
  | "COMMITTED"
  | "ALREADY_ASSIGNED"
  | "CONFLICT"
  | "UNKNOWN"
  | "DRIFTED"
  | "SKIPPED";

export type PostAcceptanceSafeConflictCode =
  | "TASK_REASSIGNED_AFTER_DISPATCH"
  | "SELECTED_TASK_ASSIGNEE_DRIFTED"
  | "TASK_VERSION_CONFLICT"
  | "TASK_NOT_FOUND";

export type PostAcceptanceNextAction =
  | "ACCEPT_PACKAGE"
  | "REVIEW_CHECKLIST"
  | "REQUEST_LEADER_TRANSFER"
  | "REVIEW_TRANSFERRED_TASKS"
  | "RECONCILE_CONFLICT"
  | "RESOLVE_FOLLOW_UPS"
  | "ASK_CLARIFICATION"
  | "COMPLETE_HANDOVER";

export interface PostAcceptanceWorkspaceTaskItemDto {
  taskId: string;
  key: string;
  title: string;
  liveStatus: string | null;
  liveAssigneeScope: PostAcceptanceTaskAssigneeScope;
  ownedBySuccessor: boolean;
  transferState: PostAcceptanceTaskTransferState;
  safeConflictCode?: PostAcceptanceSafeConflictCode;
  noteCount: number;
}

export interface PostAcceptanceWorkspaceFollowUpItemDto {
  id: string;
  title: string;
  status: "OPEN" | "RESOLVED";
  ownerRole: "DEPARTING" | "SUCCESSOR" | "LEADER" | "OTHER";
  assignedToMe: boolean;
  dueDate: string | null;
}

export interface PostAcceptanceWorkspaceDto {
  acceptance: {
    accepted: boolean;
    acceptedAt: string | null;
    revisionId: string;
    revisionNumber: number;
    assignmentVersion: number;
  };
  lifecycleStage: PostAcceptanceLifecycleStage;
  taskSummary: {
    selectedCount: number;
    transferredCount: number;
    pendingCount: number;
    alreadyAssignedCount: number;
    conflictCount: number;
    unknownCount: number;
    liveTerminalCount: number;
  };
  taskItems: PostAcceptanceWorkspaceTaskItemDto[];
  sourceHealth: {
    totalPinnedCount: number;
    readableCurrentCount: number;
    driftedCount: number;
    revokedCount: number;
    indexedCount: number;
    pendingIndexCount: number;
  };
  followUpSummary: {
    openCount: number;
    myOpenCount: number;
    resolvedCount: number;
    items: PostAcceptanceWorkspaceFollowUpItemDto[];
  };
  blockers: string[];
  nextActions: PostAcceptanceNextAction[];
}

export interface HandoverDetailDto {
  handover: HandoverSummaryDto;
  publishedRevision: RevisionProjectionDto | null;
  capabilities: HandoverCapability[];
  requiredPendingCount: number;
  canComplete: boolean;
  participantView?: HandoverParticipantView;
  taskTransfer?: {
    selectedCount: number;
    verifiedCount: number;
    blockingCount?: number;
    isComplete?: boolean;
  };
  qaSourceScope?: HandoverQaSourceScopeDto;
  readinessSummary?: HandoverReadinessSummaryDto;
  postAcceptanceWorkspace?: PostAcceptanceWorkspaceDto;
}

export interface HandoverParticipantView {
  role: "DEPARTING" | "SUCCESSOR";
  packageAccepted: boolean;
  canQuickAccept: boolean;
  tasks: Array<{
    id: string;
    key: string;
    title: string;
    status: string;
    priority?: string | null;
    dueDate: string | null;
    disposition: "DEPARTING" | "TRANSFERRED" | "ALREADY_ASSIGNED";
    canAddNote: boolean;
    hasNote?: boolean;
    noteCount?: number;
  }>;
  sources: Array<
    ProjectedSourceRefDto & { title: string; isCurrent?: boolean }
  >;
}

export interface HandoverResource {
  detail: HandoverDetailDto;
  etag: string;
}

export interface HandoverListSummaryDto {
  total: number;
  open: number;
  overdue: number;
  completed: number;
  unassignedSuccessor: number;
}

export interface HandoverListDto {
  data: HandoverSummaryDto[];
  nextCursor: string | null;
  summary?: HandoverListSummaryDto;
}

export interface DraftItemDto {
  itemId: string;
  contentVersion: number;
  title: string;
  body: string;
  isRequired: boolean;
  evidenceRequired: boolean;
  sources: SourceRefDto[];
  citations: CitationDto[];
  requirement: string;
}

export interface DraftItemInputDto {
  itemId: string | null;
  title: string;
  body: string;
  isRequired: boolean;
  evidenceRequired: boolean;
  sources: SourceRefDto[];
  citations: CitationDto[];
  requirement: string;
}

export interface DraftProjectionDto {
  handoverId: string;
  draftVersion: number;
  items: DraftItemDto[];
  taskIds: string[];
  selectedSources: SourceRefDto[];
}

export interface DraftResource {
  draft: DraftProjectionDto;
  etag: string;
}

export interface HandoverAiCoverageDto {
  requestedSources: number;
  includedSources: SourceRefDto[];
  skippedSources: SourceRefDto[];
  truncatedSources: SourceRefDto[];
  totalEvidenceUnits?: number;
  truncated: boolean;
}

export interface JobDto {
  id: string;
  handoverId: string;
  kind: HandoverJobKind;
  state: HandoverJobState;
  inputDraftVersion: number;
  safeErrorCode: string | null;
  warnings?: HandoverAiWarning[];
  coverage?: HandoverAiCoverageDto;
  createdAt: string;
}

export interface SourceCandidateDto {
  source: SourceRefDto;
  title: string;
  reason: string;
}

export interface SourceCandidatesDto {
  jobId: string;
  data: SourceCandidateDto[];
  state: HandoverJobState;
}

export interface EvidenceReceiptDto {
  id: string;
  handoverId: string;
  itemId: string;
  revisionId: string;
  submittedBy: string;
  assignmentVersion: number;
  review: "PENDING" | "ACCEPTED" | "CHANGES_REQUESTED";
  createdAt: string;
}

export interface ItemEvidenceDetailDto extends EvidenceReceiptDto {
  contentVersion: number;
  resultText: string;
  links: string[];
  reviewNote: string | null;
}

export interface ItemEvidenceListDto {
  data: ItemEvidenceDetailDto[];
}

export interface FollowUpDto {
  id: string;
  handoverId: string;
  revisionId: string;
  itemId: string;
  ownerUserId: string;
  dueAt: string;
  reason: string;
  status: "OPEN" | "RESOLVED";
  version: number;
  createdBy?: string;
  resolvedAt: string | null;
  resolvedBy?: string | null;
  resolutionNote?: string | null;
}

export interface FollowUpListDto {
  data: FollowUpDto[];
  nextCursor: string | null;
}

export interface TaskTransferResultDto {
  taskId: string;
  intentId: string;
  state: TaskTransferChildResultState;
  expectedTaskVersion: number;
  committedTaskVersion: number | null;
  disposition?: "TRANSFERRED" | "ALREADY_ASSIGNED";
  safeErrorCode: string | null;
}

export interface TransferDto {
  id: string;
  handoverId: string;
  revisionId: string;
  successorUserId: string;
  assignmentVersion: number;
  tasks: TaskTransferResultDto[];
  state: TaskTransferAggregateState;
}

export interface TransferListDto {
  data: TransferDto[];
}

export interface AnswerSectionDto {
  text: string;
  citations: CitationDto[];
  groundedInPackageContext?: boolean;
}

export type HandoverAiWarning = "AI_EVIDENCE_INCOMPLETE";

export interface HandoverAnswerDto {
  revisionId: string;
  answerStatus: "ANSWERED" | "INSUFFICIENT_EVIDENCE";
  message: string;
  sections: AnswerSectionDto[];
  warnings?: HandoverAiWarning[];
  coverage?: HandoverAiCoverageDto;
}

// Command Input Payloads

export interface CreateHandoverDto {
  departingUserId: string;
  assignedLeaderId: string;
  successorUserId: string | null;
  teamId: string | null;
  targetCompletionDate: string;
  title: string;
}

export interface UpdateMetadataDto {
  title?: string;
  targetCompletionDate?: string;
}

export interface SetSuccessorDto {
  successorUserId: string | null;
  reason: string;
}

export interface SetCoordinatorDto {
  assignedLeaderId: string;
  reason: string;
}

export interface DraftRequestDto {
  expectedDraftVersion: number;
  items: DraftItemInputDto[];
  taskIds: string[];
  selectedSources: SourceRefDto[];
}

export interface SourceJobRequestDto {
  query: string;
  expectedDraftVersion: number;
}

export interface GenerateRequestDto {
  expectedDraftVersion: number;
}

export interface RetryJobDto {
  expectedDraftVersion: number;
}

export interface PublishReviewDto {
  itemId: string;
  contentVersion: number;
  decision: PublishReviewDecision;
  impact: PublishImpact;
  reason: string;
}

export interface GapAssignmentDto {
  itemId: string;
  reason: string;
  ownerUserId: string;
  dueAt: string;
}

export interface PublishRequestDto {
  expectedDraftVersion: number;
  reviewNote: string;
  itemReviews: PublishReviewDto[];
  gapAssignments: GapAssignmentDto[];
}

export interface AcceptRequestDto {
  revisionId: string;
}

export interface HandoverQuestionTurnDto {
  role: "user" | "assistant";
  content: string;
}

export interface QuestionRequestDto {
  revisionId: string;
  assignmentVersion: number;
  question: string;
  history?: HandoverQuestionTurnDto[];
}

export interface AcknowledgeRequestDto {
  revisionId: string;
  contentVersion: number;
  assignmentVersion: number;
  decision: UnderstandingDecision;
  note: string;
}

export interface SubmitEvidenceDto {
  revisionId: string;
  contentVersion: number;
  assignmentVersion: number;
  resultText: string;
  links: string[];
}

export interface ReviewEvidenceDto {
  revisionId: string;
  evidenceId: string;
  outcome: EvidenceReviewOutcome;
  note: string;
}

export interface OptionalExceptionDto {
  revisionId: string;
  contentVersion: number;
  reason: string;
  ownerUserId: string;
  dueAt: string;
}

export interface TransferTaskInputDto {
  taskId: string;
  expectedTaskVersion: number;
}

export interface StartTransferDto {
  revisionId: string;
  assignmentVersion: number;
  tasks: TransferTaskInputDto[];
}

export interface ReconcileTransferDto {
  transferId: string;
}

export interface CompleteRequestDto {
  revisionId: string;
  assignmentVersion: number;
  reviewNote: string;
}

export interface CancelRequestDto {
  reason: string;
}

export interface ResolveFollowUpDto {
  resolutionNote: string;
  references: SourceRefDto[];
}


export interface DepartingMemberProjectSummaryDto {
  projectId: string;
  key: string;
  name: string;
  membershipStatus: string;
  unfinishedTaskCount: number;
  taskNoteCount: number;
  documentCount?: number;
  projectDocumentCount?: number;
  workReportCount: number;
}

export type PreflightSourceExclusionReason =
  | "RECIPIENT_ACL_DENIED"
  | "NO_EXCERPT"
  | "CAP_EXCEEDED"
  | "SOURCE_REVOKED";

export type PreflightHardBlockerCode =
  | "HANDOVER_EMPTY_SCOPE"
  | "TASK_NOT_IN_HANDOVER_SELECTION"
  | "SOURCE_NOT_ELIGIBLE"
  | "SOURCE_VERSION_NOT_CURRENT"
  | "SOURCE_REVOKED"
  | "SUCCESSOR_NOT_ACTIVE_PROJECT_MEMBER";

export type PreflightWarningCode =
  | "CRITICAL_TASKS_MISSING_NOTES"
  | "TASKS_MISSING_NOTES"
  | "SOURCES_EXCLUDED_FOR_RECIPIENT"
  | "SUCCESSOR_UNASSIGNED"
  | "SOURCES_NOT_INDEXED_IN_AI";

export interface PreflightIssueDto {
  code: PreflightHardBlockerCode | PreflightWarningCode;
  severity: "HARD_BLOCKER" | "WARNING";
  message: string;
  count?: number;
  taskId?: string;
  sourceKind?: SourceRefKind;
  sourceId?: string;
  reason?: PreflightSourceExclusionReason;
}

export interface PreflightExcludedSourceDto {
  kind: SourceRefKind;
  id: string;
  version: string;
  title?: string;
  reason: PreflightSourceExclusionReason;
}

export interface PreflightMissingNoteTaskDto {
  taskId: string;
  key: string;
  title: string;
  status: string;
  priority: string | null;
  isCriticalOrHigh: boolean;
}

export interface AutoBundlePreflightCountsDto {
  selectedTaskCount: number;
  criticalOrHighMissingNotesCount: number;
  tasksWithNotesCount: number;
  tasksMissingNotesCount: number;
  selectedSourceCount: number;
  recipientReadableSourceCount: number;
  excludedSourceCount: number;
}

export interface AutoBundlePreflightDto {
  preflightHash: string;
  readyToPublish: boolean;
  requiresFullDraftHint: boolean;
  hardBlockers: PreflightIssueDto[];
  warnings: PreflightIssueDto[];
  excludedSources: PreflightExcludedSourceDto[];
  missingNoteTasks: PreflightMissingNoteTaskDto[];
  counts: AutoBundlePreflightCountsDto;
}

export interface DepartingMemberTaskDto {
  id?: string;
  taskId?: string;
  key: string;
  title: string;
  status: string;
  priority: string;
  type?: string;
  version: number;
  assigneeId?: string | null;
  updatedAt: string;
  hasConfirmedNote?: boolean;
  confirmedNoteCount?: number;
}

export interface DepartingMemberSourceDto
  extends HandoverSourceKnowledgeProjection {
  kind: SourceRefKind;
  id: string;
  version: string | number;
  title: string;
  summary: string;
  locator?: {
    kind: CitationLocatorKind;
    value: string;
  };
  isDepartingAuthor?: boolean;
  updatedAt?: string;
  recipientReadable?: boolean;
  recipientExclusionReason?: PreflightSourceExclusionReason;
}

export interface DepartingMemberPreviewDto {
  departingUserId: string;
  projectId?: string;
  currentProjectId?: string;
  relatedProjects: DepartingMemberProjectSummaryDto[];
  tasks: DepartingMemberTaskDto[];
  sources: DepartingMemberSourceDto[];
  preflight?: AutoBundlePreflightDto;
}

export interface AutoBundlePreflightRequestDto {
  taskIds?: string[];
  selectedSources?: SourceRefDto[];
}

export interface DepartingPreviewPreflightRequestDto {
  departingUserId: string;
  successorUserId?: string | null;
  taskIds?: string[];
  selectedSources?: SourceRefDto[];
}

export interface AutoBundleDeclaredGapDto {
  itemId?: string;
  reason: string;
  ownerUserId: string;
  dueAt: string;
}

export interface AutoBundleHandoverDto {
  taskIds?: string[];
  selectedSources?: SourceRefDto[];
  expectedPreflightHash?: string;
  acknowledgeWarnings?: boolean;
  declaredGaps?: AutoBundleDeclaredGapDto[];
}

export interface QuickAcceptHandoverDto {
  note?: string;
}

export interface QuickTransferTasksDto {
  taskIds?: string[];
}
