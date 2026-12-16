import type {
  Datn413GapStatus,
  KnowledgeGapAuthorizedAction,
  KnowledgeGapFindingDto,
  KnowledgeGapFindingLifecycleState,
  KnowledgeGapRuleCatalogEntry,
  KnowledgeGapSeverity,
  KnowledgeGapStatusClass,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

export interface KnowledgeGapTranslator {
  (key: never, values?: Record<string, string | number>): string;
  has?: (key: never) => boolean;
}

export type SemanticBadgeColor =
  | "primary"
  | "success"
  | "error"
  | "warning"
  | "info"
  | "light"
  | "dark";

export function severityBadgeColor(
  severity: KnowledgeGapSeverity,
): SemanticBadgeColor {
  switch (severity) {
    case "CRITICAL":
    case "HIGH":
      return "error";
    case "MEDIUM":
      return "warning";
    case "LOW":
    default:
      return "info";
  }
}

export function statusClassBadgeColor(
  statusClass: KnowledgeGapStatusClass,
): SemanticBadgeColor {
  switch (statusClass) {
    case "CONFIRMED_VIOLATION":
      return "error";
    case "EVALUATION_UNAVAILABLE":
      return "warning";
    case "INSUFFICIENT_INFORMATION":
      return "info";
    case "POTENTIAL_IMPROVEMENT":
    default:
      return "light";
  }
}

export function lifecycleBadgeColor(
  state: KnowledgeGapFindingLifecycleState | Datn413GapStatus,
): SemanticBadgeColor {
  switch (state) {
    case "CLEARED":
    case "RESOLVED":
      return "success";
    case "REOPENED":
      return "error";
    case "IN_PROGRESS":
      return "info";
    case "ACTIVE":
    case "OPEN":
    default:
      return "warning";
  }
}

/**
 * Builds safe navigation URLs containing ONLY opaque server-authorized IDs
 * (SHARED_AI_CONTRACT_V1 §9, never passes source text or queries in URLs).
 */
export function buildActionHref(
  projectId: string,
  action: KnowledgeGapAuthorizedAction,
): string | null {
  const encodedProject = encodeURIComponent(projectId);
  const encodedTarget = encodeURIComponent(action.targetId);

  switch (action.kind) {
    case "OPEN_TASK":
      return `/projects/${encodedProject}/work/${encodedTarget}`;
    case "OPEN_CAPTURE_EDITOR":
      return `/projects/${encodedProject}/work-notes?taskId=${encodedTarget}`;
    case "OPEN_INDEXING_DETAIL":
    case "OPEN_DOCUMENT_REVIEW": {
      if (action.targetKind === "WORK_REPORT") {
        return `/projects/${encodedProject}/work-reports?reportId=${encodedTarget}`;
      }
      const versionParam = action.version
        ? `&version=${encodeURIComponent(String(action.version))}`
        : "";
      return `/projects/${encodedProject}/documents?documentId=${encodedTarget}${versionParam}`;
    }
    case "OPEN_HANDOVER":
      return `/projects/${encodedProject}/handover/${encodedTarget}`;
    case "OPEN_HANDOVER_FOLLOWUPS":
      return `/projects/${encodedProject}/handover/${encodedTarget}?tab=followups`;
    case "OPEN_CONFLICT_RESOLUTION":
      return `/knowledge?projectId=${encodedProject}&tab=conflicts`;
    default:
      return null;
  }
}

export function formatShortTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "—";
  return new Date(parsed).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

const FACT_FIELD_LABELS: Readonly<
  Record<string, Readonly<{ en: string; vi: string }>>
> = {
  reviewStatus: { en: "Review status", vi: "Trạng thái duyệt" },
  status: { en: "Status", vi: "Trạng thái" },
  taskStatus: { en: "Task status", vi: "Trạng thái công việc" },
  handoverStatus: { en: "Handover status", vi: "Trạng thái bàn giao" },
  lifecycleStage: { en: "Lifecycle stage", vi: "Giai đoạn bàn giao" },
  lifecycleState: { en: "Lifecycle state", vi: "Trạng thái vòng đời" },
  validationStatus: { en: "Validation status", vi: "Trạng thái xác minh" },
  indexState: { en: "Knowledge index", vi: "Trạng thái chỉ mục" },
  indexStatus: { en: "Knowledge index", vi: "Trạng thái chỉ mục" },
  knowledgeStatus: { en: "Knowledge status", vi: "Trạng thái tri thức" },
  blockerCode: { en: "Blocker", vi: "Điểm chặn" },
  conflictSubtype: { en: "Conflict type", vi: "Loại xung đột" },
  confirmedNoteCount: { en: "Confirmed notes", vi: "Ghi chú đã xác nhận" },
  openFollowUpCount: { en: "Open follow-ups", vi: "Theo dõi còn mở" },
  taskId: { en: "Task", vi: "Công việc" },
  taskKey: { en: "Task", vi: "Công việc" },
  documentId: { en: "Document", vi: "Tài liệu" },
  handoverId: { en: "Handover", vi: "Bàn giao" },
  itemId: { en: "Item", vi: "Hạng mục" },
  sourceId: { en: "Source", vi: "Nguồn" },
  sourceKind: { en: "Source type", vi: "Loại nguồn" },
  priority: { en: "Priority", vi: "Độ ưu tiên" },
  version: { en: "Version", vi: "Phiên bản" },
  pinnedVersion: { en: "Pinned version", vi: "Phiên bản ghim" },
  currentVersion: { en: "Current version", vi: "Phiên bản hiện tại" },
  approvedVersion: { en: "Approved version", vi: "Phiên bản đã duyệt" },
  dueAt: { en: "Due date", vi: "Hạn chót" },
  sanitizedErrorCode: { en: "Error", vi: "Lỗi" },
};

const FACT_ENUM_LABELS: Readonly<
  Record<string, Readonly<{ en: string; vi: string }>>
> = {
  PENDING_REVIEW: { en: "Pending review", vi: "Chờ duyệt" },
  CHANGES_REQUESTED: { en: "Changes requested", vi: "Yêu cầu chỉnh sửa" },
  APPROVED: { en: "Approved", vi: "Đã duyệt" },
  REJECTED: { en: "Rejected", vi: "Từ chối" },
  ARCHIVED: { en: "Archived", vi: "Đã lưu trữ" },
  DRAFT: { en: "Draft", vi: "Bản nháp" },
  IN_PROGRESS: { en: "In progress", vi: "Đang thực hiện" },
  TODO: { en: "To do", vi: "Chưa bắt đầu" },
  OPEN: { en: "Open", vi: "Đang mở" },
  DONE: { en: "Done", vi: "Hoàn thành" },
  COMPLETED: { en: "Completed", vi: "Hoàn thành" },
  RESOLVED: { en: "Resolved", vi: "Đã giải quyết" },
  CANCELLED: { en: "Cancelled", vi: "Đã hủy" },
  BLOCKED: { en: "Blocked", vi: "Bị chặn" },
  READY: { en: "Indexed", vi: "Đã lập chỉ mục" },
  INDEXED: { en: "Indexed", vi: "Đã lập chỉ mục" },
  QUEUED: { en: "Queued", vi: "Đang chờ xử lý" },
  INDEXING: { en: "Indexing", vi: "Đang lập chỉ mục" },
  FAILED: { en: "Failed", vi: "Thất bại" },
  INDEX_FAILED: { en: "Index failed", vi: "Lập chỉ mục lỗi" },
  PAUSED: { en: "Paused", vi: "Tạm dừng" },
  REVOKED: { en: "Revoked", vi: "Đã thu hồi" },
  SUPERSEDED: { en: "Superseded", vi: "Đã thay thế" },
  UNVERIFIED: { en: "Unverified", vi: "Chưa xác minh" },
  NOT_SYNCED: { en: "Not synced", vi: "Chưa đồng bộ" },
  ACTIVE: { en: "Active", vi: "Đang mở" },
  CLEARED: { en: "Cleared", vi: "Đã khắc phục" },
  REOPENED: { en: "Reopened", vi: "Mở lại" },
  CRITICAL: { en: "Critical", vi: "Nghiêm trọng" },
  HIGH: { en: "High", vi: "Cao" },
  MEDIUM: { en: "Medium", vi: "Trung bình" },
  LOW: { en: "Low", vi: "Thấp" },
  PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR: {
    en: "Package not accepted by successor",
    vi: "Người kế nhiệm chưa chấp nhận gói bàn giao",
  },
  MISSING_SUCCESSOR: {
    en: "Missing successor",
    vi: "Chưa chỉ định người kế nhiệm",
  },
  OPEN_FOLLOW_UPS: {
    en: "Open follow-ups",
    vi: "Còn hạng mục theo dõi mở",
  },
  UNRESOLVED_CRITICAL_GAPS: {
    en: "Unresolved critical gaps",
    vi: "Còn khoảng trống nghiêm trọng",
  },
  PENDING_VALIDATION: {
    en: "Pending validation",
    vi: "Chờ xác minh",
  },
  STALE_SOURCES: {
    en: "Stale pinned sources",
    vi: "Nguồn ghim đã lỗi thời",
  },
  CONFLICT: { en: "Conflict", vi: "Xung đột" },
  UNKNOWN: { en: "Unknown", vi: "Không xác định" },
};

function humanizeSnakeOrCamel(raw: string): string {
  const spaced = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  if (!spaced) return raw;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Humanizes deterministic triggering-fact field names in EN/VI so UI cards
 * never expose raw camelCase keys.
 */
export function formatTriggerFactField(
  field: string,
  localeCode?: string,
): string {
  const trimmed = field.trim();
  const isVi = localeCode === "vi";
  const mapped = FACT_FIELD_LABELS[trimmed];
  if (mapped) {
    return isVi ? mapped.vi : mapped.en;
  }
  return humanizeSnakeOrCamel(trimmed);
}

/**
 * Humanizes deterministic triggering-fact codes / enum tokens / raw ObjectIds
 * so UI badges and tables never leak raw UPPER_SNAKE_CASE or 24-hex strings.
 */
export function formatTriggerFactValue(
  value: unknown,
  localeCode?: string,
): string {
  const isVi = localeCode === "vi";
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") {
    return value ? (isVi ? "Có" : "Yes") : isVi ? "Không" : "No";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "—";
  }
  const str = String(value).trim();
  if (!str) return "—";
  if (/^[a-f0-9]{24}$/i.test(str)) {
    return `#${str.slice(-6).toUpperCase()}`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str)) {
    return formatShortTimestamp(str);
  }
  const upper = str.toUpperCase();
  const enumMapped = FACT_ENUM_LABELS[upper];
  if (enumMapped) {
    return isVi ? enumMapped.vi : enumMapped.en;
  }
  if (/^[A-Z][A-Z0-9_]{2,}$/.test(str)) {
    return humanizeSnakeOrCamel(str);
  }
  return str;
}

const KNOWN_EXPLANATION_CODES = new Set<string>([
  "GAP_01_HIGH_PRIORITY_HANDOVER_TASK_NO_NOTE",
  "GAP_01_HANDOVER_TASK_NO_NOTE",
  "GAP_02_REQUIRED_ITEM_GAP_REMAINS",
  "GAP_03_VALIDATION_CHANGES_REQUESTED",
  "GAP_03_VALIDATION_PENDING",
  "GAP_04_PINNED_SOURCE_REVOKED",
  "GAP_04_PINNED_SOURCE_SUPERSEDED",
  "GAP_04_SOURCE_KNOWLEDGE_REVOKED",
  "GAP_05_PENDING_REVIEW",
  "GAP_05_INDEX_FAILED",
  "GAP_05_INDEX_QUEUED",
  "GAP_05_INDEX_INDEXING",
  "GAP_05_INDEX_PAUSED",
  "GAP_05_INDEX_UNVERIFIED",
  "GAP_05_TASK_NOTE_PENDING_REVIEW",
  "GAP_05_EVALUATION_UNAVAILABLE",
  "GAP_06_HANDOVER_READINESS_BLOCKER",
  "GAP_06_EVALUATION_UNAVAILABLE",
  "GAP_07_UNRESOLVED_CONFLICT",
  "GAP_07_EVALUATION_UNAVAILABLE",
  "GAP_09_ITEM_NEEDS_CLARIFICATION",
  "GAP_09_FOLLOW_UP_OVERDUE",
  "GAP_09_FOLLOW_UP_OPEN",
]);

const KNOWN_REMEDIATION_CODES = new Set<string>([
  "ADD_TASK_WORK_NOTE",
  "COMPLETE_HANDOVER_ITEM_KNOWLEDGE",
  "SUBMIT_OR_REVIEW_VALIDATION_EVIDENCE",
  "RESOLVE_HANDOVER_CLARIFICATION",
  "REPLACE_REVOKED_HANDOVER_SOURCE",
  "UPDATE_SUPERSEDED_HANDOVER_SOURCE",
  "RESOLVE_HANDOVER_BLOCKER",
  "RESOLVE_HANDOVER_FOLLOW_UP",
  "RETRY_EVALUATION_WHEN_SERVICE_AVAILABLE",
  "REVIEW_PENDING_SOURCE",
  "INSPECT_OR_RETRY_FAILED_INDEXING",
  "MONITOR_OR_RESUME_INDEXING",
  "VERIFY_KNOWLEDGE_AVAILABILITY",
  "REVIEW_OR_REPLACE_REVOKED_SOURCE",
  "REVIEW_PENDING_TASK_NOTE",
  "RESOLVE_KNOWLEDGE_CONFLICT",
]);

const KNOWN_ENTITY_TYPE_LABELS = new Set<string>([
  "TASK",
  "PROJECT_DOCUMENT",
  "WORK_REPORT",
  "WORK_NOTE",
  "HANDOVER",
  "HANDOVER_ITEM",
  "HANDOVER_FOLLOW_UP",
  "CONFLICT",
  "PROJECT",
]);

function hasTranslationKey(t: KnowledgeGapTranslator, key: string): boolean {
  if (typeof t.has === "function") {
    return t.has(key as never);
  }
  return true;
}

function formatSourceKindLabel(
  rawKind: unknown,
  t: KnowledgeGapTranslator,
): string {
  const normalized = typeof rawKind === "string" ? rawKind.trim().toUpperCase() : "";
  const mapped = normalized === "TASK_NOTE" ? "WORK_NOTE" : normalized;
  if (KNOWN_ENTITY_TYPE_LABELS.has(mapped)) {
    const key = `entityTypes.${mapped}`;
    if (hasTranslationKey(t, key)) {
      return t(key as never);
    }
  }
  return normalized || "Source";
}

function formatPriorityLabel(
  rawPriority: unknown,
  t: KnowledgeGapTranslator,
): string {
  const normalized =
    typeof rawPriority === "string" ? rawPriority.trim().toUpperCase() : "";
  if (
    normalized === "CRITICAL" ||
    normalized === "HIGH" ||
    normalized === "MEDIUM" ||
    normalized === "LOW"
  ) {
    const key = `severity.${normalized}`;
    if (hasTranslationKey(t, key)) {
      return t(key as never);
    }
  }
  return normalized || "MEDIUM";
}

/**
 * Resolves locale-aware deterministic finding explanation from `explanationCode`
 * + `explanationParams` (V-G09-01), safely falling back to BE `finding.explanation`.
 */
export function resolveLocalizedExplanation(
  finding: Pick<
    KnowledgeGapFindingDto,
    "explanationCode" | "explanationParams" | "explanation"
  >,
  t: KnowledgeGapTranslator,
  localeCode?: string,
): string {
  const code = finding.explanationCode?.trim();
  if (!code || !KNOWN_EXPLANATION_CODES.has(code)) {
    return finding.explanation;
  }
  const key = `explanations.${code}`;
  if (!hasTranslationKey(t, key)) {
    return finding.explanation;
  }
  const p = finding.explanationParams ?? {};
  const values: Record<string, string | number> = {
    taskKey: typeof p.taskKey === "string" && p.taskKey ? p.taskKey : "—",
    priority: formatPriorityLabel(p.priority, t),
    sourceKind: formatSourceKindLabel(p.sourceKind, t),
    pinnedVersion:
      typeof p.pinnedVersion === "number" || typeof p.pinnedVersion === "string"
        ? p.pinnedVersion
        : "?",
    currentVersion:
      typeof p.currentVersion === "number" || typeof p.currentVersion === "string"
        ? p.currentVersion
        : "?",
    approvedVersion:
      typeof p.approvedVersion === "number" || typeof p.approvedVersion === "string"
        ? p.approvedVersion
        : "?",
    version:
      typeof p.version === "number" || typeof p.version === "string"
        ? p.version
        : "?",
    sanitizedErrorCode:
      typeof p.sanitizedErrorCode === "string" && p.sanitizedErrorCode
        ? formatTriggerFactValue(p.sanitizedErrorCode, localeCode)
        : formatTriggerFactValue("UNKNOWN", localeCode),
    progress:
      typeof p.progress === "number" && Number.isFinite(p.progress)
        ? p.progress
        : 0,
    blockerCode:
      typeof p.blockerCode === "string" && p.blockerCode
        ? formatTriggerFactValue(p.blockerCode, localeCode)
        : formatTriggerFactValue("UNKNOWN", localeCode),
    conflictSubtype:
      typeof p.conflictSubtype === "string" && p.conflictSubtype
        ? formatTriggerFactValue(p.conflictSubtype, localeCode)
        : formatTriggerFactValue("CONFLICT", localeCode),
    status:
      typeof p.status === "string" && p.status
        ? formatTriggerFactValue(p.status, localeCode)
        : formatTriggerFactValue("OPEN", localeCode),
    dueAt:
      typeof p.dueAt === "string" && p.dueAt
        ? formatShortTimestamp(p.dueAt)
        : "—",
  };
  return t(key as never, values);
}

/**
 * Resolves locale-aware recommended remediation from `recommendedRemediationCode`
 * (V-G09-01), safely falling back to BE `finding.recommendedRemediation`.
 */
export function resolveLocalizedRemediation(
  finding: Pick<
    KnowledgeGapFindingDto,
    "recommendedRemediationCode" | "recommendedRemediation"
  >,
  t: KnowledgeGapTranslator,
): string {
  const code = finding.recommendedRemediationCode?.trim();
  if (!code || !KNOWN_REMEDIATION_CODES.has(code)) {
    return finding.recommendedRemediation;
  }
  const key = `remediations.${code}`;
  if (!hasTranslationKey(t, key)) {
    return finding.recommendedRemediation;
  }
  return t(key as never);
}

/**
 * Resolves locale-aware rule policy rationale for the Rule Policy tab (V-G09-01).
 */
export function resolveLocalizedRuleRationale(
  rule: Pick<KnowledgeGapRuleCatalogEntry, "ruleId" | "rationale">,
  t: KnowledgeGapTranslator,
): string {
  const key = `ruleRationales.${rule.ruleId}`;
  if (!hasTranslationKey(t, key)) {
    return rule.rationale;
  }
  return t(key as never);
}
