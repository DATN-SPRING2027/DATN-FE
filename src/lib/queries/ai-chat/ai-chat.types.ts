export type AiChatThread = Readonly<{
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  isBranched?: boolean;
  parentThreadId?: string | null;
  parentThreadTitle?: string | null;
  branchPointMessageId?: string | null;
}>;

export type AiChatProjectSourceReadiness =
  | "READY"
  | "PROCESSING"
  | "NOT_APPROVED"
  | "NOT_INDEXED"
  | "FAILED"
  | "REVOKED"
  | "ARCHIVED"
  | "UNVERIFIED";

export type AiChatProjectDocumentSource = Readonly<{
  documentId: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  title: string;
  fileName?: string;
  type: string;
  approvalStatus: string;
  currentVersion: number;
  approvedVersion: number | null;
  readinessStatus: AiChatProjectSourceReadiness;
  updatedAt: string;
}>;

export type AiChatProjectDocumentSources = Readonly<{
  data: readonly AiChatProjectDocumentSource[];
  pagination: Readonly<{
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  }>;
  summary: Readonly<{
    totalCount: number;
    readyCount: number | null;
    verificationStatus: "VERIFIED" | "UNAVAILABLE";
    verifiedAt: string | null;
  }>;
}>;

export type AiChatCitation = Readonly<{
  number: number;
  sourceId: string;
  sourceName?: string;
  projectId?: string;
  documentId: string;
  sagDocumentId?: string;
  documentName?: string;
  versionNo?: number;
  chunkId?: string;
  heading?: string;
  sectionPath?: string;
  snippet?: string;
  label?: string;
  pageFrom?: number;
  pageTo?: number;
  mapped?: boolean;
  claimLevel?: "claim" | "run";
}>;

export type AiChatSessionCitation = Readonly<{
  ref: string;
  source: "selected_group" | "recent_continuity";
  groupId: string | null;
  turnIds: readonly string[];
  turnRange?: readonly [number, number];
  summaryExcerpt: string;
  mapped?: boolean;
  claimLevel?: "claim" | "run";
}>;

export type AiChatStepStatus = "running" | "completed" | "failed";

export type AiChatCognitivePhase =
  | "plan"
  | "drill_down"
  | "pivot_plane"
  | "replan_error";

export type AiChatRetryReason =
  | "invalid_argument"
  | "runtime_error"
  | "syntax_error"
  | "timeout";

export type AiChatRetrievalStep = Readonly<{
  id?: string;
  status?: AiChatStepStatus;
  kind: "session_context" | "tool" | "thinking" | "answer";
  label: string;
  durationMs: number;
  count?: number;
  mode?: string;
  phase?: AiChatCognitivePhase;
  subTools?: readonly string[];
  refs?: readonly string[];
  retryReason?: AiChatRetryReason;
  verificationStatus?: string;
  thought?: string;
  resultSummary?: string;
  probeKind?: string;
}>;

export type AiChatProgressPhase =
  | "searching_knowledge"
  | "selecting_evidence"
  | "generating_answer"
  | "verifying_answer"
  | "finalizing";

export type AiChatProgressEventData = Readonly<{
  phase: AiChatProgressPhase;
  label: string;
  elapsedMs: number;
}>;

export type AiChatDeltaVerificationTier =
  | "deterministic_sentence_block"
  | "post_verification_buffered"
  | "unverified_open_chat";

export type AiChatAnswerStatus = "answered" | "no_answer";

export type AiChatAnswerDisposition =
  | "answered"
  | "partial_answered"
  | "cited_abstention"
  | "pure_abstention";

export type AiChatStreamTimings = Readonly<{
  retrievalMs: number;
  firstProgressMs: number | null;
  firstRawProviderTokenMs: number | null;
  firstVerifiedAnswerMs: number | null;
  e2eMs: number;
  cancellationMs: number | null;
}>;

export type AiChatClientStreamTelemetry = Readonly<{
  startedAtMs: number;
  firstProgressMs: number | null;
  firstVerifiedAnswerMs: number | null;
  completedMs: number | null;
  cancelledMs: number | null;
}>;

export type AiChatMessage = Readonly<{
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "ok" | "failed" | "cancelled";
  answerStatus?: AiChatAnswerStatus;
  answerDisposition?: AiChatAnswerDisposition;
  noAnswerReason?: string;
  abstentionExplanation?: string;
  errorCode?: string;
  citations: readonly AiChatCitation[];
  sessionCitations: readonly AiChatSessionCitation[];
  retrievalSteps: readonly AiChatRetrievalStep[];
  revokedBySecurityGuard?: boolean;
  createdAt: string;
  replyToMessageId?: string;
  regeneratedFromMessageId?: string;
  isInherited?: boolean;
}>;

export type AiChatMessagePage = Readonly<{
  items: readonly AiChatMessage[];
  nextCursor: string | null;
  hasMore: boolean;
}>;

export type AiChatStartedEventData = Readonly<{
  runId: string;
  threadId: string;
  userMessageId?: string;
}>;

export type AiChatDeltaEventData = Readonly<{
  text: string;
  verified?: boolean;
  verificationTier?: AiChatDeltaVerificationTier;
}>;

export type AiChatCompletedEventData = Readonly<{
  messageId: string;
  content: string;
  answerStatus: AiChatAnswerStatus;
  answerDisposition?: AiChatAnswerDisposition;
  abstentionExplanation?: string;
  partial?: boolean;
  noAnswerReason?: string;
  degraded?: boolean;
  degradedReason?: string;
  revokedBySecurityGuard?: boolean;
  citations: readonly AiChatCitation[];
  sessionCitations: readonly AiChatSessionCitation[];
  retrievalSteps: readonly AiChatRetrievalStep[];
  timings?: AiChatStreamTimings;
  replyToMessageId?: string;
  regeneratedFromMessageId?: string;
}>;

export type AiChatFailedEventData = Readonly<{
  code: string;
  message: string;
  retryable: boolean;
  messageId?: string;
  replyToMessageId?: string;
  regeneratedFromMessageId?: string;
  revokedBySecurityGuard?: boolean;
  timings?: AiChatStreamTimings;
}>;

export type AiChatThoughtEventData = Readonly<{
  stepId: string;
  text: string;
}>;

export type AiChatStreamEvent =
  | Readonly<{ event: "started"; data: AiChatStartedEventData }>
  | Readonly<{ event: "progress"; data: AiChatProgressEventData }>
  | Readonly<{ event: "step"; data: AiChatRetrievalStep }>
  | Readonly<{ event: "thought"; data: AiChatThoughtEventData }>
  | Readonly<{ event: "delta"; data: AiChatDeltaEventData }>
  | Readonly<{ event: "completed"; data: AiChatCompletedEventData }>
  | Readonly<{ event: "failed"; data: AiChatFailedEventData }>;

export type AiAnswerRating = "LIKE" | "DISLIKE";

export type AiDislikeReasonCategory =
  | "INACCURATE"
  | "OUTDATED"
  | "IRRELEVANT_CITATION"
  | "INCOMPLETE"
  | "OTHER";

export type AiAnswerFeedbackInput =
  | Readonly<{
      rating: "LIKE";
    }>
  | Readonly<{
      rating: "DISLIKE";
      reasonCategory: AiDislikeReasonCategory;
      reasonText?: string;
    }>;

export type AiAnswerFeedback = Readonly<{
  messageId: string;
  rating: AiAnswerRating;
  reasonCategory?: AiDislikeReasonCategory;
  reasonText?: string;
  updatedAt: string;
}>;

export type AiOwnAnswerFeedback = Readonly<{
  feedback: AiAnswerFeedback | null;
}>;

export type AiAnswerShare = Readonly<{
  id: string;
  projectId: string;
  messageId: string;
  createdAt: string;
}>;

export type AiPublicAnswer = Readonly<{
  id: string;
  content: string;
  citations: readonly AiChatCitation[];
  revokedBySecurityGuard?: boolean;
}>;

export type AiSharedQuestion = Readonly<{
  content: string;
}>;

export type AiSharedAnswer = Readonly<{
  share: AiAnswerShare;
  question: AiSharedQuestion;
  answer: AiPublicAnswer;
}>;

export type AiChatMindMapStatus = "ready" | "empty" | "uninitialized";

export type AiChatMindMapGenerationMode =
  | "llm"
  | "outline_fallback"
  | "none";

export type AiChatMindMapFallbackReason =
  | "LLM_UNAVAILABLE"
  | "LLM_INVALID_OUTPUT";

export type AiChatMindMapCoverage = Readonly<{
  accessibleReadyDocumentCount: number;
  usedDocumentCount: number;
  omittedDocumentCount: number;
  pendingDocumentCount: number;
  truncatedDocumentCount: number;
  evidenceUnitCount: number;
}>;

export type AiChatMindMapNode = Readonly<{
  id: string;
  label: string;
  summary: string | null;
  citationNumbers: readonly number[];
  children: readonly AiChatMindMapNode[];
}>;

export type AiChatMindMapResponse = Readonly<{
  projectId: string;
  topic: string | null;
  status: AiChatMindMapStatus;
  generationMode: AiChatMindMapGenerationMode;
  fallbackReason: AiChatMindMapFallbackReason | null;
  scopeFingerprint: string;
  cached?: boolean;
  hasSourceUpdates?: boolean;
  coverage: AiChatMindMapCoverage;
  tree: AiChatMindMapNode | null;
  citations: readonly AiChatCitation[];
  generatedAt: string;
}>;
