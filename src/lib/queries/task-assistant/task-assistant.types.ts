export type AiProductFeature =
  | "KNOWLEDGE_SEARCH"
  | "TASK_ASSISTANT"
  | "KNOWLEDGE_GAP"
  | "KNOWLEDGE_GAP_EXPLANATION"
  | "WORK_NOTE_ASSISTANT"
  | "WORK_REPORT_ASSISTANT"
  | "HANDOVER_COPILOT";

export type AiFeatureAvailabilityDto = Readonly<{
  projectId: string;
  features: Readonly<Record<AiProductFeature, boolean>>;
}>;

export type AiProvenance =
  | "OPERATIONAL_FACT"
  | "VERIFIED_KNOWLEDGE"
  | "USER_PROVIDED"
  | "UNREVIEWED_CONTENT";

export type AiContinuumSourceKind =
  | "PROJECT_DOCUMENT"
  | "WORK_NOTE"
  | "WORK_REPORT";

export type AiEvidenceSourceType = AiContinuumSourceKind | "SAG_DOCUMENT";

export type AiContinuumSourceRef = Readonly<{
  kind: AiContinuumSourceKind;
  id: string;
  version: number | null;
  title: string | null;
  taskId: string | null;
  status: string | null;
}>;

export type AiEvidenceItem = Readonly<{
  provenance: "VERIFIED_KNOWLEDGE";
  rank: number;
  score: number;
  sourceType: AiEvidenceSourceType;
  continuumSource: AiContinuumSourceRef | null;
  sagSourceId: string | null;
  sagDocumentId: string;
  documentVersionId: string;
  versionNo: number | null;
  documentName: string | null;
  heading: string | null;
  sectionPath: string | null;
  pageFrom: number | null;
  pageTo: number | null;
  chunkId: string | null;
  searchUnitId: string | null;
  snippet: string;
  taskLinked: boolean;
}>;

export type AiOperationalRef = Readonly<{
  provenance: "OPERATIONAL_FACT";
  entity:
    | "TASK"
    | "HANDOVER"
    | "HANDOVER_REVISION"
    | "WORK_NOTE"
    | "WORK_REPORT"
    | "PROJECT"
    | "GAP_FINDING";
  entityId: string;
  field: string;
  value: string | number | boolean | null;
  observedAt: string;
}>;

export type AiUserProvidedRef = Readonly<{
  provenance: "USER_PROVIDED" | "UNREVIEWED_CONTENT";
  label: string;
  entityId: string | null;
}>;

export type AiReasonCode =
  | "AI_FEATURE_DISABLED"
  | "PROJECT_NOT_FOUND"
  | "VALIDATION_FAILED"
  | "CSRF_INVALID"
  | "KNOWLEDGE_SOURCE_AUTHORIZATION_UNAVAILABLE"
  | "AI_ENGINE_UNAVAILABLE"
  | "AI_MODEL_UNAVAILABLE"
  | "STALE_CONTEXT"
  | "ACTION_NOT_PERMITTED_FOR_AI"
  | "NO_AUTHORIZED_EVIDENCE"
  | "SOURCE_REVOKED"
  | "INSUFFICIENT_EVIDENCE";

export type AiLimitationCode =
  | "NO_AUTHORIZED_EVIDENCE"
  | "EVIDENCE_TRUNCATED"
  | "OPERATIONAL_DATA_ONLY"
  | "MODEL_UNAVAILABLE_DETERMINISTIC_ONLY"
  | "UNREVIEWED_CONTENT_EXCLUDED"
  | "HISTORICAL_VERSION_SCOPE"
  | "INFORMATION_NOT_RECORDED";

export type AiSuggestedAction = Readonly<{
  kind:
    | "OPEN_SOURCE"
    | "OPEN_TASK"
    | "OPEN_HANDOVER"
    | "OPEN_CAPTURE_EDITOR"
    | "OPEN_DOCUMENT_REVIEW"
    | "OPEN_IN_AI_CHAT"
    | "OPEN_GAP"
    | "START_EXISTING_WORKFLOW";
  targetId: string;
  label: string;
  requiresUserAction: true;
}>;

export type AiContextIdentity = Readonly<{
  feature: AiProductFeature;
  projectId: string;
  contextType: "PROJECT" | "TASK" | "HANDOVER" | "WORK_NOTE" | "WORK_REPORT";
  contextId: string | null;
  contextRevision: string | null;
  assignmentVersion: number | null;
  resolvedAt: string;
}>;

export type TaskAssistantCitationDto = Readonly<{
  number: number;
  sourceId: string;
  projectId?: string;
  documentId?: string;
  sagDocumentId?: string;
  documentName?: string;
  chunkId?: string;
  sectionPath?: string;
  versionNo?: number;
  heading?: string;
  snippet?: string;
  label?: string;
  pageFrom?: number;
  pageTo?: number;
  mapped?: boolean;
}>;

export type TaskAssistantSuggestedQuestionId =
  | "objective"
  | "next_steps"
  | "related_docs"
  | "technical_decisions"
  | "blockers"
  | "dependencies"
  | "approved_version"
  | "missing_info"
  | "new_assignee_start"
  | "historical_decision";

export type TaskAssistantBlockerItem = Readonly<{
  source: "STATUS_BLOCKED" | "TRANSITION_REASON" | "BLOCKED_SUBTASK";
  summary: string;
  observedAt: string;
}>;

export type TaskAssistantActivityItem = Readonly<{
  id: string;
  type: "TASK_CREATED" | "TASK_STATUS_TRANSITIONED" | "TASK_UPDATED";
  actorName: string;
  occurredAt: string;
  summary: string;
}>;

export type TaskAssistantHandoverRelation = Readonly<{
  id: string;
  title: string;
  status: string;
  assignmentVersion: number;
  publishedRevisionId: string | null;
  targetCompletionDate: string;
  overdue: boolean;
}>;

export type TaskAssistantOperationalSnapshot = Readonly<{
  id: string;
  key: string;
  title: string;
  description: string | null;
  type: "TASK" | "BUG" | "STORY";
  status:
    | "TODO"
    | "IN_PROGRESS"
    | "IN_REVIEW"
    | "BLOCKED"
    | "DONE"
    | "CANCELLED";
  priority: "LOW" | "MEDIUM" | "HIGH";
  assigneeId: string | null;
  assigneeName: string | null;
  createdById: string;
  createdByName: string | null;
  dueDate: string | null;
  startDate: string | null;
  completedAt: string | null;
  labels: readonly string[];
  stepsSummary: Readonly<{ total: number; done: number }>;
  subtaskCounts: Readonly<{ total: number; done: number }>;
  parentTask: Readonly<{
    id: string;
    key: string;
    title: string;
    status: string;
  }> | null;
  subtasks: readonly Readonly<{
    id: string;
    key: string;
    title: string;
    status: string;
    priority: string;
    assigneeId: string | null;
  }>[];
  blockers: readonly TaskAssistantBlockerItem[];
  recentActivity: readonly TaskAssistantActivityItem[];
  version: number;
  updatedAt: string;
}>;

export type TaskAssistantContextDto = Readonly<{
  requestId: string | null;
  context: AiContextIdentity;
  task: TaskAssistantOperationalSnapshot;
  handoverRelations: readonly TaskAssistantHandoverRelation[];
  linkedSources: readonly AiContinuumSourceRef[];
  unreviewedNotesCount: number;
  operationalRefs: readonly AiOperationalRef[];
  suggestedQuestions: readonly TaskAssistantSuggestedQuestionId[];
}>;

export type TaskAssistantSectionTitleKey =
  | "operationalFacts"
  | "verifiedKnowledge"
  | "userProvided"
  | "unreviewedExcluded"
  | "missingInfo"
  | "actionRefused";

export type TaskAssistantAnswerSection = Readonly<{
  provenance: AiProvenance;
  titleKey: TaskAssistantSectionTitleKey;
  content: string;
  citationNumbers: readonly number[];
}>;

export type TaskAssistantCompactContextDto = Readonly<{
  taskId: string;
  taskKey: string;
  taskTitle: string;
  status: TaskAssistantOperationalSnapshot["status"];
  priority: TaskAssistantOperationalSnapshot["priority"];
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  version: number;
  updatedAt: string;
  handoverCount: number;
  linkedSourcesCount: number;
  unreviewedNotesCount: number;
}>;

export type TaskAssistantResponseDto = Readonly<{
  requestId: string | null;
  context: AiContextIdentity;
  answer: string;
  answerDisposition:
    | "answered"
    | "partial_answered"
    | "cited_abstention"
    | "pure_abstention"
    | "not_applicable";
  citations: readonly TaskAssistantCitationDto[];
  evidence: readonly AiEvidenceItem[];
  operationalRefs: readonly AiOperationalRef[];
  userProvidedRefs: readonly AiUserProvidedRef[];
  limitations: readonly AiLimitationCode[];
  suggestedActions: readonly AiSuggestedAction[];
  reasonCode: AiReasonCode | null;
  revokedBySecurityGuard: boolean;
  degraded: boolean;
  sections: readonly TaskAssistantAnswerSection[];
  taskContext: TaskAssistantCompactContextDto;
  linkedSources: readonly AiContinuumSourceRef[];
  contextRefreshed: boolean;
}>;

export type AskTaskAssistantInput = Readonly<{
  question: string;
  expectedContextRevision?: string | null;
  strictRevisionCheck?: boolean;
}>;

export type TaskAssistantTurnStatus =
  | "loading"
  | "completed"
  | "error"
  | "cancelled";

export type TaskAssistantTurn = Readonly<{
  id: string;
  question: string;
  askedAt: string;
  status: TaskAssistantTurnStatus;
  contextRevision: string | null;
  response: TaskAssistantResponseDto | null;
  errorCode: string | null;
  errorStatus: number | null;
}>;
