export type KnowledgeGapRuleId =
  | "GAP-01"
  | "GAP-02"
  | "GAP-03"
  | "GAP-04"
  | "GAP-05"
  | "GAP-06"
  | "GAP-07"
  | "GAP-09";

export type KnowledgeGapCatalogRuleId =
  | KnowledgeGapRuleId
  | "GAP-08"
  | "GAP-10";

export type KnowledgeGapRuleSupportStatus =
  | "SUPPORTED"
  | "NOT_APPLICABLE"
  | "NOT_IMPLEMENTED";

export interface KnowledgeGapRuleCatalogEntry {
  readonly ruleId: KnowledgeGapCatalogRuleId;
  readonly ruleVersion: string | null;
  readonly category: string;
  readonly supportStatus: KnowledgeGapRuleSupportStatus;
  readonly rationale: string;
}

export type KnowledgeGapStatusClass =
  | "CONFIRMED_VIOLATION"
  | "POTENTIAL_IMPROVEMENT"
  | "INSUFFICIENT_INFORMATION"
  | "EVALUATION_UNAVAILABLE";

export type KnowledgeGapSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type KnowledgeGapFindingLifecycleState =
  | "ACTIVE"
  | "CLEARED"
  | "REOPENED";

export type KnowledgeGapEntityType =
  | "TASK"
  | "PROJECT_DOCUMENT"
  | "WORK_REPORT"
  | "WORK_NOTE"
  | "HANDOVER"
  | "HANDOVER_ITEM"
  | "HANDOVER_FOLLOW_UP"
  | "CONFLICT"
  | "PROJECT";

export interface KnowledgeGapTriggeringFact {
  readonly code: string;
  readonly field: string;
  readonly value: string | number | boolean | null;
  readonly expected?: string | number | boolean | null;
  readonly observedAt: string;
}

export interface KnowledgeGapEvidenceRef {
  readonly kind:
    | "TASK"
    | "PROJECT_DOCUMENT"
    | "WORK_REPORT"
    | "WORK_NOTE"
    | "HANDOVER"
    | "HANDOVER_ITEM"
    | "HANDOVER_FOLLOW_UP"
    | "CONFLICT"
    | "KNOWLEDGE_OBJECT";
  readonly id: string;
  readonly version?: number | null;
  readonly currentVersion?: number | null;
  readonly status?: string | null;
  readonly available?: boolean;
  readonly displayLabel?: string | null;
}

export type KnowledgeGapActionKind =
  | "OPEN_TASK"
  | "OPEN_CAPTURE_EDITOR"
  | "OPEN_INDEXING_DETAIL"
  | "OPEN_DOCUMENT_REVIEW"
  | "OPEN_HANDOVER"
  | "OPEN_HANDOVER_FOLLOWUPS"
  | "OPEN_CONFLICT_RESOLUTION"
  | "RETRY_INDEXING"
  | "CREATE_GAP_RECORD"
  | "CREATE_REMEDIATION_TASK";

export interface KnowledgeGapAuthorizedAction {
  readonly kind: KnowledgeGapActionKind;
  readonly labelKey: string;
  readonly targetId: string;
  readonly targetKind?: KnowledgeGapEntityType | "KNOWLEDGE_OBJECT";
  readonly version?: number | null;
  readonly handoverId?: string | null;
  readonly requiresUserAction: true;
  readonly isMutation: boolean;
}

export type Datn413GapStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export type Datn413GapReason =
  | "INSUFFICIENT_EVIDENCE"
  | "REQUIRED_KNOWLEDGE_MISSING"
  | "REQUIRED_KNOWLEDGE_OVERDUE";

export type Datn413GapSourceKind =
  | "GAP_FINDING"
  | "ASSISTANT_INSUFFICIENT_EVIDENCE"
  | "REQUIRED_KNOWLEDGE_FOLLOW_UP";

export interface Datn413GapReferenceInput {
  readonly kind:
    | "TASK"
    | "PROJECT_DOCUMENT"
    | "WORK_REPORT"
    | "WORK_NOTE"
    | "HANDOVER"
    | "KNOWLEDGE_OBJECT";
  readonly id: string;
  readonly version?: number | null;
}

export interface Datn413ProjectedReference extends Datn413GapReferenceInput {
  readonly availability: "AVAILABLE" | "UNAVAILABLE";
  readonly displayLabel?: string | null;
}

export interface Datn413GapRecordDto {
  readonly id: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly title: string;
  readonly description: string;
  readonly severity: KnowledgeGapSeverity;
  readonly status: Datn413GapStatus;
  readonly reason: Datn413GapReason;
  readonly sourceKind: Datn413GapSourceKind;
  readonly sourceFindingId: string | null;
  readonly reportedByUserId: string;
  readonly assignedToUserId: string | null;
  readonly references: readonly Datn413ProjectedReference[];
  readonly resolutionOutcome: "RESOLVED" | null;
  readonly resolutionNote: string | null;
  readonly resolvedByUserId: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionReferences: readonly Datn413ProjectedReference[];
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly permissions: {
    readonly canEditSummary: boolean;
    readonly canUpdateProgress: boolean;
    readonly canAssign: boolean;
    readonly canResolve: boolean;
  };
}

export interface KnowledgeGapFindingDto {
  readonly id: string;
  readonly findingKey: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly handoverId: string | null;
  readonly ruleId: KnowledgeGapRuleId;
  readonly ruleVersion: string;
  readonly category: string;
  readonly entityType: KnowledgeGapEntityType;
  readonly entityId: string;
  readonly entityDisplayLabel: string;
  readonly statusClass: KnowledgeGapStatusClass;
  readonly severity: KnowledgeGapSeverity;
  readonly severityReasonCode: string;
  readonly lifecycleState: KnowledgeGapFindingLifecycleState;
  readonly triggeringFacts: readonly KnowledgeGapTriggeringFact[];
  readonly evidenceRefs: readonly KnowledgeGapEvidenceRef[];
  readonly explanationCode: string;
  readonly explanationParams: Readonly<
    Record<string, string | number | boolean | null>
  >;
  readonly explanation: string;
  readonly recommendedRemediationCode: string;
  readonly recommendedRemediation: string;
  readonly firstDetectedAt: string;
  readonly lastDetectedAt: string;
  readonly clearedAt: string | null;
  readonly reopenedAt: string | null;
  readonly occurrenceCount: number;
  readonly version: number;
  readonly authorizedActions: readonly KnowledgeGapAuthorizedAction[];
  readonly linkedGapRecord: {
    readonly id: string;
    readonly status: Datn413GapStatus;
    readonly version: number;
    readonly assignedToUserId: string | null;
    readonly resolvedAt: string | null;
  } | null;
}

export interface KnowledgeGapSummaryDto {
  readonly total: number;
  readonly active: number;
  readonly reopened: number;
  readonly cleared: number;
  readonly byStatusClass: Record<KnowledgeGapStatusClass, number>;
  readonly bySeverity: Record<KnowledgeGapSeverity, number>;
  readonly byRuleId: Partial<Record<KnowledgeGapRuleId, number>>;
}

export type KnowledgeGapEvaluationStatus =
  | "VERIFIED"
  | "PARTIAL_UNAVAILABLE"
  | "UNAVAILABLE"
  | "NEVER_RUN";

export interface KnowledgeGapListResponseDto {
  readonly projectId: string;
  readonly handoverId: string | null;
  readonly scopeLevel: "PROJECT" | "ENTITY_SCOPED";
  readonly evaluationStatus: KnowledgeGapEvaluationStatus;
  readonly lastEvaluatedAt: string | null;
  readonly canRunDetection: boolean;
  readonly explanationFeatureEnabled: boolean;
  readonly projectSummary: KnowledgeGapSummaryDto | null;
  readonly visibleSummary: KnowledgeGapSummaryDto;
  readonly supportedRules: readonly KnowledgeGapRuleCatalogEntry[];
  readonly findings: readonly KnowledgeGapFindingDto[];
}

export interface KnowledgeGapDetectionRunResponseDto {
  readonly runId: string;
  readonly projectId: string;
  readonly handoverId: string | null;
  readonly evaluatedAt: string;
  readonly evaluationStatus: KnowledgeGapEvaluationStatus;
  readonly stats: {
    readonly detected: number;
    readonly created: number;
    readonly updated: number;
    readonly reopened: number;
    readonly cleared: number;
    readonly unchanged: number;
  };
  readonly generationCalls: 0;
  readonly list: KnowledgeGapListResponseDto;
}

export interface KnowledgeGapExplanationResponseDto {
  readonly findingId: string;
  readonly ruleId: KnowledgeGapRuleId;
  readonly ruleVersion: string;
  readonly statusClass: KnowledgeGapStatusClass;
  readonly severity: KnowledgeGapSeverity;
  readonly deterministicExplanation: string;
  readonly continuityImpact: string;
  readonly recommendedNextStep: string;
  readonly aiExplanationAvailable: boolean;
  readonly aiExplanation: string | null;
  readonly reasonCode: string | null;
  readonly limitations: readonly string[];
  readonly modelConfig: string | null;
  readonly generatedAt: string;
}

export interface KnowledgeGapRecheckResponseDto {
  readonly finding: KnowledgeGapFindingDto;
  readonly previousState: KnowledgeGapFindingLifecycleState;
  readonly currentState: KnowledgeGapFindingLifecycleState;
  readonly conditionStillPresent: boolean;
  readonly evaluationAvailable: boolean;
  readonly checkedAt: string;
}

export type KnowledgeGapRemediationActionType =
  | "CREATE_GAP_RECORD"
  | "CREATE_REMEDIATION_TASK"
  | "RETRY_INDEXING";

export interface KnowledgeGapRemediationResponseDto {
  readonly findingId: string;
  readonly action: KnowledgeGapRemediationActionType;
  readonly outcome: "CREATED" | "TRIGGERED" | "REPLAYED";
  readonly createdGapRecord?: Datn413GapRecordDto;
  readonly createdTask?: {
    readonly id: string;
    readonly key: string;
    readonly title: string;
    readonly status: string;
  };
  readonly retryResult?: {
    readonly sourceKind: "PROJECT_DOCUMENT" | "WORK_REPORT";
    readonly sourceId: string;
    readonly indexState: string;
  };
}

export interface KnowledgeGapFilters {
  readonly handoverId?: string;
  readonly ruleId?: KnowledgeGapRuleId | "";
  readonly severity?: KnowledgeGapSeverity | "";
  readonly statusClass?: KnowledgeGapStatusClass | "";
  readonly lifecycleState?: KnowledgeGapFindingLifecycleState | "ALL";
}

export interface AiFeatureAvailabilityDto {
  readonly projectId: string;
  readonly features: Readonly<Record<string, boolean>>;
}
