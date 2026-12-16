import type {
  CitationDto,
  HandoverAiCoverageDto,
  HandoverAiWarning,
  HandoverQuestionTurnDto,
  HandoverStatus,
} from "./handover.types";

export type AiProductFeatureKey =
  | "KNOWLEDGE_SEARCH"
  | "TASK_ASSISTANT"
  | "KNOWLEDGE_GAP"
  | "KNOWLEDGE_GAP_EXPLANATION"
  | "WORK_NOTE_ASSISTANT"
  | "WORK_REPORT_ASSISTANT"
  | "HANDOVER_COPILOT";

export interface ProjectAiFeatureAvailabilityDto {
  projectId: string;
  features: Record<AiProductFeatureKey, boolean>;
}

export type HandoverCopilotActorRole =
  | "SUCCESSOR"
  | "COORDINATOR"
  | "DEPARTING";

export type OfficialCopilotSourceKind =
  | "PROJECT_DOCUMENT"
  | "WORK_REPORT"
  | "KNOWLEDGE_OBJECT";

export type CopilotStaleReason =
  | "REVISION_CHANGED"
  | "ASSIGNMENT_CHANGED"
  | "EVIDENCE_OUTDATED"
  | "EVIDENCE_REVOKED_OR_DENIED"
  | "HANDOVER_TERMINAL";

export type CopilotReadingCategory =
  | "PROJECT_TASK_OVERVIEW"
  | "ARCHITECTURE"
  | "API_CONTRACTS"
  | "IMPLEMENTATION_DECISIONS"
  | "OPERATIONAL_PROCEDURES"
  | "RISKS_LIMITATIONS"
  | "UNRESOLVED_QUESTIONS";

export type CopilotReadingPriority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type CopilotReadingReasonCode =
  | "REQUIRED_REVISION_EVIDENCE"
  | "HIGH_PRIORITY_TASK_CONTEXT"
  | "ARCHITECTURE_FOUNDATION"
  | "API_CONTRACT_REFERENCE"
  | "IMPLEMENTATION_DECISION"
  | "OPERATIONAL_RUNBOOK"
  | "RISK_OR_GAP_CONTEXT"
  | "FOLLOW_UP_CONTEXT"
  | "RELATED_PROJECT_KNOWLEDGE";

export type CopilotReadingState = "UNREAD" | "OPENED" | "READ";

export type CopilotPlanReviewStatus =
  | "NOT_REVIEWED"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED";

export type CopilotPlanReviewOutcome =
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REJECTED";

export interface HandoverCopilotReadingPlanItemDto {
  stepId: string;
  order: number;
  category: CopilotReadingCategory;
  priority: CopilotReadingPriority;
  source: {
    kind: OfficialCopilotSourceKind;
    id: string;
    version: string;
    documentVersionId: string | null;
    title: string;
    isCurrent: boolean;
    currentVersion: number | null;
  };
  reasonCode: CopilotReadingReasonCode;
  relatedTasks: ReadonlyArray<{
    taskId: string;
    key: string;
    title: string;
    status: string;
    priority: string | null;
  }>;
  relatedItemId: string | null;
  relatedItemTitle: string | null;
  navigationRef: {
    kind: "OPEN_SOURCE";
    sourceKind: OfficialCopilotSourceKind;
    sourceId: string;
    version: string;
    projectId: string;
    handoverId: string;
  };
  availability: {
    status:
      | "AVAILABLE_CURRENT"
      | "AVAILABLE_OUTDATED"
      | "PENDING_INDEX"
      | "INDEX_FAILED";
    knowledgeIndexState: string | null;
    isCurrent: boolean;
  };
  isPinnedInRevision: boolean;
  readingState: CopilotReadingState | null;
  readingUpdatedAt: string | null;
}

export interface HandoverCopilotPlanDto {
  planId: string;
  planVersion: number;
  handoverId: string;
  revisionId: string;
  revisionNumber: number;
  assignmentVersion: number;
  successorUserId: string | null;
  status: "ACTIVE" | "STALE" | "SUPERSEDED";
  isStale: boolean;
  staleReasons: readonly CopilotStaleReason[];
  generatedAt: string;
  generatedByRole: HandoverCopilotActorRole;
  configIdentity: {
    policyVersion: string;
    generationMode: "DETERMINISTIC" | "HYBRID_AI";
    modelConfig: string | null;
    sagAssistUsed: boolean;
    g09Integrated: boolean;
  };
  evidenceDeps: ReadonlyArray<{
    kind: OfficialCopilotSourceKind;
    id: string;
    version: string;
    documentVersionId: string | null;
  }>;
  items: readonly HandoverCopilotReadingPlanItemDto[];
  review: {
    isMandatory: false;
    status: CopilotPlanReviewStatus;
    reviewedByUserId: string | null;
    reviewedByName: string | null;
    reviewedAt: string | null;
    reviewNote: string | null;
    reviewedPlanVersion: number | null;
    history: ReadonlyArray<{
      reviewId: string;
      outcome: CopilotPlanReviewOutcome;
      reviewerUserId: string;
      reviewerName: string | null;
      note: string;
      planVersion: number;
      reviewedAt: string;
    }>;
  };
  degraded: boolean;
  limitations: readonly string[];
}

export interface CopilotKnowledgeGapFindingView {
  findingId: string;
  findingKey: string;
  ruleId: string;
  ruleVersion: string;
  category: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  statusClass:
    | "CONFIRMED_VIOLATION"
    | "POTENTIAL_IMPROVEMENT"
    | "INSUFFICIENT_INFORMATION"
    | "EVALUATION_UNAVAILABLE";
  lifecycleState: string;
  entityType: string;
  entityId: string;
  entityLabel: string | null;
  explanation: string;
  recommendedAction: string | null;
  triggeringFacts: ReadonlyArray<{
    code: string;
    label?: string;
    value?: string | number | boolean | null;
  }>;
  evidenceRefs: ReadonlyArray<{
    kind: string;
    id: string;
    version?: string | null;
  }>;
  detectedAt: string | null;
}

export interface HandoverCopilotGapsViewDto {
  projectId: string;
  handoverId: string;
  evaluatedAt: string | null;
  evaluationStatus:
    | "VERIFIED"
    | "PARTIAL_UNAVAILABLE"
    | "UNAVAILABLE"
    | "NEVER_RUN";
  featureEnabled: boolean;
  findings: readonly CopilotKnowledgeGapFindingView[];
  counts: {
    total: number;
    confirmedViolation: number;
    potentialImprovement: number;
    insufficientInformation: number;
    evaluationUnavailable: number;
    bySeverity: Record<"CRITICAL" | "HIGH" | "MEDIUM" | "LOW", number>;
  };
  advisoryOnly: true;
}

export type CopilotClarificationTemplateKey =
  | "GAP_01_MISSING_TASK_NOTE"
  | "GAP_02_MISSING_IMPLEMENTATION"
  | "GAP_03_MISSING_VALIDATION"
  | "GAP_04_OUTDATED_SOURCE"
  | "GAP_06_READINESS_BLOCKER"
  | "GAP_07_CONFLICTING_EVIDENCE"
  | "GAP_09_OPEN_FOLLOW_UP"
  | "GAP_GENERIC"
  | "ITEM_GAP_REMAINS"
  | "ITEM_SOURCE_DRIFT"
  | "ITEM_EVIDENCE_REQUIRED"
  | "TASK_BLOCKED"
  | "TASK_MISSING_NOTE";

export interface HandoverCopilotClarificationSuggestionDto {
  suggestionId: string;
  category:
    | "KNOWLEDGE_GAP"
    | "MISSING_IMPLEMENTATION"
    | "CONFLICTING_EVIDENCE"
    | "UNRESOLVED_BLOCKER"
    | "MISSING_VALIDATION"
    | "OUTDATED_SOURCE";
  question: string;
  rationale: string;
  templateKey?: CopilotClarificationTemplateKey;
  templateParams?: Readonly<Record<string, string>>;
  triggeringCodes: readonly string[];
  relatedTaskId: string | null;
  relatedTaskKey: string | null;
  relatedGapFindingId: string | null;
  relatedItemId: string | null;
  relatedItemTitle: string | null;
  relatedItemContentVersion: number | null;
  canSubmitAsFollowUp: boolean;
  advisoryOnlyReason:
    | null
    | "NOT_BOUND_TO_REVISION_ITEM"
    | "FOLLOW_UP_ALREADY_EXISTS"
    | "SUCCESSOR_ONLY_ACTION"
    | "HANDOVER_NOT_OPEN";
}

export interface HandoverCopilotWorkspaceDto {
  context: {
    feature: "HANDOVER_COPILOT";
    organizationId: string;
    projectId: string;
    handoverId: string;
    handoverVersion: number;
    handoverEtag: string;
    copilotRole: HandoverCopilotActorRole;
    assignmentVersion: number;
    publishedRevisionId: string | null;
    publishedRevisionNumber: number | null;
    resolvedAt: string;
  };
  capabilities: {
    canGeneratePlan: boolean;
    canReviewPlan: boolean;
    canSubmitClarification: boolean;
    canTrackReadingProgress: boolean;
    canAskAi: boolean;
    canAcceptHandover: boolean;
    canTransferTasks: boolean;
    canCompleteHandover: boolean;
  };
  overview: {
    operational: {
      provenance: "OPERATIONAL_FACT";
      handoverTitle: string;
      handoverStatus: HandoverStatus;
      targetCompletionDate: string;
      overdue: boolean;
      departing: { userId: string; displayName: string | null };
      successor: { userId: string; displayName: string | null } | null;
      coordinator: { userId: string; displayName: string | null };
      acceptance: {
        accepted: boolean;
        acceptedAt: string | null;
        revisionId: string | null;
        revisionNumber: number | null;
        assignmentVersion: number | null;
      };
      lifecycleStage: string;
      taskTransfer: {
        selectedCount: number;
        transferredCount: number;
        pendingCount: number;
        alreadyAssignedCount: number;
        conflictCount: number;
        unknownCount: number;
        liveTerminalCount: number;
      };
      completion: {
        canComplete: boolean;
        requiredPendingCount: number;
        readinessBlockers: readonly string[];
      };
    };
    publishedRevision: {
      provenance: "VERIFIED_KNOWLEDGE";
      revisionId: string;
      revisionNumber: number;
      publishedAt: string;
      publishedBy: string;
      availableItemCount: number;
      requiredItemCount: number;
      understoodItemCount: number;
      pendingItemCount: number;
      clarificationItemCount: number;
      keyDecisions: ReadonlyArray<{
        itemId: string;
        contentVersion: number;
        title: string;
        requirement: string;
        isRequired: boolean;
        contentReview: "CONTENT_APPROVED" | "GAP_REMAINS";
        acknowledgement: "PENDING" | "UNDERSTOOD" | "NEEDS_CLARIFICATION";
        sourceState: "CURRENT" | "CHANGED";
        evidenceCount: number;
      }>;
    } | null;
    tasks: ReadonlyArray<{
      provenance: "OPERATIONAL_FACT";
      taskId: string;
      key: string;
      title: string;
      liveStatus: string;
      priority: string | null;
      dueDate: string | null;
      liveAssigneeScope: string;
      transferState: string;
      safeConflictCode: string | null;
      hasNote: boolean;
      noteCount: number;
      navigationHrefKind: "OPEN_TASK";
    }>;
    availableEvidence: ReadonlyArray<{
      provenance: "VERIFIED_KNOWLEDGE";
      kind: OfficialCopilotSourceKind;
      id: string;
      version: string;
      title: string;
      isCurrent: boolean;
      currentVersion: number | null;
      knowledgeIndexState: string | null;
      isPinnedInRevision: boolean;
    }>;
    knownBlockers: ReadonlyArray<{
      provenance: "OPERATIONAL_FACT";
      source: "READINESS" | "BLOCKED_TASK" | "OPEN_FOLLOW_UP" | "KNOWLEDGE_GAP";
      code: string;
      entityId: string;
      label: string;
    }>;
  };
  readingPlan: {
    activePlan: HandoverCopilotPlanDto | null;
    staleness: {
      isStale: boolean;
      reasons: readonly CopilotStaleReason[];
      latestStalePlanMeta: {
        planId: string;
        revisionId: string;
        revisionNumber: number;
        assignmentVersion: number;
        generatedAt: string;
      } | null;
    };
    readingProgressNote: "SEPARATE_FROM_ACCEPTANCE";
  };
  knowledgeGaps: HandoverCopilotGapsViewDto;
  clarifications: {
    existingFollowUps: ReadonlyArray<{
      id: string;
      itemId: string;
      itemTitle: string | null;
      revisionId: string;
      ownerUserId: string;
      ownerName: string | null;
      dueAt: string;
      reason: string;
      status: "OPEN" | "RESOLVED";
      version: number;
      assignedToMe: boolean;
    }>;
    suggestedQuestions: readonly HandoverCopilotClarificationSuggestionDto[];
  };
  limitations: readonly string[];
  suggestedActions: ReadonlyArray<{
    kind: string;
    targetId: string;
    label: string;
    requiresUserAction: true;
  }>;
}

export interface GenerateCopilotPlanRequestDto {
  expectedRevisionId: string;
  expectedAssignmentVersion: number;
  includeProjectSearchEnrichment?: boolean;
}

export interface HandoverCopilotPlanResponseDto {
  plan: HandoverCopilotPlanDto;
  replayed: boolean;
}

export interface ReviewCopilotPlanRequestDto {
  expectedPlanVersion: number;
  expectedRevisionId: string;
  expectedAssignmentVersion: number;
  outcome: CopilotPlanReviewOutcome;
  note: string;
}

export interface UpdateReadingProgressRequestDto {
  expectedRevisionId: string;
  expectedAssignmentVersion: number;
  stepId: string;
  state: CopilotReadingState;
}

export interface HandoverCopilotReadingProgressResponseDto {
  planId: string;
  revisionId: string;
  assignmentVersion: number;
  stepId: string;
  state: CopilotReadingState;
  updatedAt: string;
  acceptanceAffected: false;
}

export interface SubmitCopilotClarificationRequestDto {
  revisionId: string;
  assignmentVersion: number;
  itemId: string;
  contentVersion: number;
  question: string;
}

export interface HandoverCopilotClarificationSubmissionDto {
  operationId: string;
  handoverId: string;
  version: number;
  status: HandoverStatus;
  revisionId: string | null;
  itemId: string;
  replayed: boolean;
  submittedVia: "HANDOVER_ITEM_NEEDS_CLARIFICATION";
}

export interface CopilotAskRequestDto {
  revisionId: string;
  assignmentVersion: number;
  question: string;
  history?: HandoverQuestionTurnDto[];
}

export interface HandoverCopilotAskResponseDto {
  requestId: string | null;
  context: {
    feature: "HANDOVER_COPILOT";
    projectId: string;
    contextType: "HANDOVER";
    contextId: string | null;
    contextRevision: string | null;
    assignmentVersion: number | null;
    resolvedAt: string;
  };
  answerStatus: "ANSWERED" | "INSUFFICIENT_EVIDENCE" | "ACTION_NOT_PERMITTED";
  answerDisposition: string;
  message: string;
  sections: ReadonlyArray<{
    text: string;
    citations: readonly CitationDto[];
    groundedInPackageContext?: boolean;
  }>;
  warnings?: readonly HandoverAiWarning[];
  coverage?: HandoverAiCoverageDto;
  reasonCode: string | null;
  suggestedActions: ReadonlyArray<{
    kind: string;
    targetId: string;
    label: string;
    requiresUserAction: true;
  }>;
  revokedBySecurityGuard: boolean;
  degraded: boolean;
}
