"use client";

import { useTranslations } from "next-intl";
import {
  AlertIcon,
  BanCircleIcon,
  CheckCircleIcon,
  InfoIcon,
  RefreshIcon,
  TimeIcon,
  UploadPauseSvgIcon,
} from "@/icons";
import { cn } from "@/utils";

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

export interface KnowledgeAvailabilitySummary {
  reviewVerdict?: string | null;
  indexState: KnowledgeIndexState;
  currentVersion?: number | null;
  approvedVersion?: number | null;
  activeIndexedVersion?: number | null;
  pendingVersion?: number | null;
  progress?: number | null;
  lastAttemptAt?: string | null;
  attemptCount?: number | null;
  nextAttemptAt?: string | null;
  outboxStatus?: string | null;
  sanitizedErrorCode?: string | null;
  canRetry?: boolean;
  canRevoke?: boolean;
}

export interface KnowledgeAvailabilityBadgeProps {
  availability: KnowledgeAvailabilitySummary;
  variant?: "compact" | "detailed";
  showReviewPill?: boolean;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

const KNOWN_INDEX_STATES = new Set<KnowledgeIndexState>([
  "NOT_ELIGIBLE",
  "QUEUED",
  "INDEXING",
  "INDEXED",
  "PAUSED",
  "FAILED",
  "REVOKED",
  "UNVERIFIED",
]);

const KNOWN_REVIEW_VERDICTS = new Set<string>([
  "APPROVED",
  "PENDING_REVIEW",
  "CHANGES_REQUESTED",
  "REJECTED",
  "DRAFT",
  "CONFIRMED",
  "ARCHIVED",
  "OVERDUE",
]);

const KNOWN_ERROR_CODES = new Set<SanitizedKnowledgeErrorCode>([
  "SAG_UNAVAILABLE",
  "SAG_PARSE_FAILED",
  "SAG_EXTRACT_FAILED",
  "SAG_INDEX_FAILED",
  "SAG_TIMEOUT",
  "SAG_STORAGE_ERROR",
  "SAG_UNKNOWN_ERROR",
]);

/**
 * Safely normalizes an external index state string without ever fabricating
 * `INDEXED` for unknown or missing states.
 */
export function normalizeKnowledgeIndexState(
  raw?: string | null,
): KnowledgeIndexState {
  if (!raw) return "UNVERIFIED";
  const token = raw.trim().toUpperCase() as KnowledgeIndexState;
  return KNOWN_INDEX_STATES.has(token) ? token : "UNVERIFIED";
}

function normalizeReviewVerdict(raw?: string | null): string | null {
  if (!raw) return null;
  const token = raw.trim().toUpperCase();
  if (!token) return null;
  return KNOWN_REVIEW_VERDICTS.has(token) ? token : "UNKNOWN";
}

function normalizeErrorCode(
  raw?: string | null,
): SanitizedKnowledgeErrorCode | null {
  if (!raw) return null;
  const token = raw.trim().toUpperCase() as SanitizedKnowledgeErrorCode;
  if (!token) return null;
  return KNOWN_ERROR_CODES.has(token) ? token : "SAG_UNKNOWN_ERROR";
}

function formatUtcTimestamp(iso: string, localeCode: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const dateLocale =
    localeCode === "vi" || localeCode.startsWith("vi-") ? "vi-VN" : "en-US";
  return parsed.toLocaleString(dateLocale, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

const REVIEW_PILL_STYLES: Record<string, string> = {
  APPROVED:
    "border-success-200/90 bg-success-50/75 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300",
  CONFIRMED:
    "border-blue-light-200/90 bg-blue-light-50/75 text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/15 dark:text-blue-light-300",
  PENDING_REVIEW:
    "border-warning-200/90 bg-warning-50/75 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300",
  CHANGES_REQUESTED:
    "border-orange-200/90 bg-orange-50/75 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300",
  REJECTED:
    "border-error-200/90 bg-error-50/75 text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300",
  OVERDUE:
    "border-error-200/90 bg-error-50/75 text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300",
  DRAFT:
    "border-gray-200 bg-gray-50 text-gray-700 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-300",
  ARCHIVED:
    "border-gray-200 bg-gray-100 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400",
  UNKNOWN:
    "border-gray-200 bg-gray-50 text-gray-700 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-300",
};

const REVIEW_DOT_STYLES: Record<string, string> = {
  APPROVED: "bg-success-500 dark:bg-success-400",
  CONFIRMED: "bg-blue-light-500 dark:bg-blue-light-400",
  PENDING_REVIEW: "bg-warning-500 dark:bg-warning-400",
  CHANGES_REQUESTED: "bg-orange-500 dark:bg-orange-400",
  REJECTED: "bg-error-500 dark:bg-error-400",
  OVERDUE: "bg-error-500 dark:bg-error-400",
  DRAFT: "bg-gray-400 dark:bg-gray-500",
  ARCHIVED: "bg-gray-400 dark:bg-gray-500",
  UNKNOWN: "bg-gray-400 dark:bg-gray-500",
};

const INDEX_PILL_STYLES: Record<KnowledgeIndexState, string> = {
  INDEXED:
    "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300",
  INDEXING:
    "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300",
  QUEUED:
    "border-blue-light-200 bg-blue-light-50 text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/15 dark:text-blue-light-300",
  PAUSED:
    "border-warning-200 bg-warning-50 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300",
  FAILED:
    "border-error-200 bg-error-50 text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300",
  REVOKED:
    "border-error-300 bg-error-50/90 text-error-800 dark:border-error-500/40 dark:bg-error-500/15 dark:text-error-200",
  UNVERIFIED:
    "border-warning-200 bg-warning-50/80 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300",
  NOT_ELIGIBLE:
    "border-gray-200 bg-gray-100 text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

function renderIndexIcon(state: KnowledgeIndexState) {
  switch (state) {
    case "INDEXED":
      return (
        <CheckCircleIcon className="size-3 shrink-0" aria-hidden="true" />
      );
    case "INDEXING":
      return (
        <RefreshIcon
          className="size-3 shrink-0 animate-spin"
          aria-hidden="true"
        />
      );
    case "QUEUED":
      return <TimeIcon className="size-3 shrink-0" aria-hidden="true" />;
    case "PAUSED":
      return (
        <UploadPauseSvgIcon className="size-3 shrink-0" aria-hidden="true" />
      );
    case "FAILED":
    case "UNVERIFIED":
      return <AlertIcon className="size-3 shrink-0" aria-hidden="true" />;
    case "REVOKED":
      return <BanCircleIcon className="size-3 shrink-0" aria-hidden="true" />;
    case "NOT_ELIGIBLE":
    default:
      return <InfoIcon className="size-3 shrink-0" aria-hidden="true" />;
  }
}

export function KnowledgeAvailabilityBadge({
  availability,
  variant = "compact",
  showReviewPill = true,
  onRetry,
  isRetrying = false,
  className,
}: KnowledgeAvailabilityBadgeProps) {
  const t = useTranslations("knowledgeAvailability");
  const common = useTranslations("common");
  const localeCode = common("localeCode");

  const indexState = normalizeKnowledgeIndexState(availability.indexState);
  const reviewToken = showReviewPill
    ? normalizeReviewVerdict(availability.reviewVerdict)
    : null;
  const errorCode = normalizeErrorCode(availability.sanitizedErrorCode);

  const activeIndexedVersion =
    typeof availability.activeIndexedVersion === "number" &&
    availability.activeIndexedVersion >= 1
      ? Math.trunc(availability.activeIndexedVersion)
      : null;
  const currentVersion =
    typeof availability.currentVersion === "number" &&
    availability.currentVersion >= 1
      ? Math.trunc(availability.currentVersion)
      : null;
  const approvedVersion =
    typeof availability.approvedVersion === "number" &&
    availability.approvedVersion >= 1
      ? Math.trunc(availability.approvedVersion)
      : null;
  const explicitPendingVersion =
    typeof availability.pendingVersion === "number" &&
    availability.pendingVersion >= 1
      ? Math.trunc(availability.pendingVersion)
      : null;

  const progress =
    typeof availability.progress === "number" &&
    Number.isFinite(availability.progress)
      ? Math.max(0, Math.min(100, Math.round(availability.progress)))
      : null;

  // Determine dual-version split (e.g. "v1 Indexed · v2 Queued" or "v1 Indexed · v2 Draft")
  let versionSplitLabel: string | null = null;
  if (activeIndexedVersion !== null) {
    const newerVersion =
      explicitPendingVersion && explicitPendingVersion > activeIndexedVersion
        ? explicitPendingVersion
        : currentVersion && currentVersion > activeIndexedVersion
          ? currentVersion
          : null;

    if (newerVersion !== null) {
      let nextVersionStateLabel: string;
      if (
        approvedVersion !== null &&
        newerVersion > approvedVersion &&
        reviewToken &&
        reviewToken !== "APPROVED"
      ) {
        nextVersionStateLabel = t(`review.${reviewToken}`);
      } else if (indexState !== "INDEXED") {
        nextVersionStateLabel = t(`indexState.${indexState}`);
      } else if (reviewToken && reviewToken !== "APPROVED") {
        nextVersionStateLabel = t(`review.${reviewToken}`);
      } else {
        nextVersionStateLabel = t("indexState.QUEUED");
      }

      versionSplitLabel = t("versionSplit", {
        activeVersion: String(activeIndexedVersion),
        nextVersion: String(newerVersion),
        nextState: nextVersionStateLabel,
      });
    }
  }

  // Primary AI availability label (never fabricates INDEXED for UNVERIFIED or NOT_ELIGIBLE)
  let aiStateLabel: string;
  if (indexState === "INDEXED" && activeIndexedVersion !== null) {
    aiStateLabel = t("indexState.INDEXED_VERSION", {
      version: String(activeIndexedVersion),
    });
  } else if (
    indexState === "INDEXING" &&
    progress !== null &&
    progress > 0 &&
    progress < 100
  ) {
    aiStateLabel = t("indexState.INDEXING_PROGRESS", {
      progress: String(progress),
    });
  } else {
    aiStateLabel = t(`indexState.${indexState}`);
  }

  const showRetryButton =
    availability.canRetry === true && typeof onRetry === "function";

  if (variant === "compact") {
    return (
      <span
        data-testid="knowledge-availability-badge"
        data-index-state={indexState}
        className={cn(
          "inline-flex flex-wrap items-center gap-1.5",
          className,
        )}
      >
        {reviewToken && (
          <span
            data-testid="knowledge-review-pill"
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              REVIEW_PILL_STYLES[reviewToken] ?? REVIEW_PILL_STYLES.UNKNOWN,
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                REVIEW_DOT_STYLES[reviewToken] ?? REVIEW_DOT_STYLES.UNKNOWN,
              )}
            />
            <span>{t(`review.${reviewToken}`)}</span>
          </span>
        )}

        <span
          data-testid="knowledge-ai-pill"
          title={
            errorCode ? t(`errors.${errorCode}`) : versionSplitLabel ?? undefined
          }
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
            INDEX_PILL_STYLES[indexState],
          )}
        >
          {renderIndexIcon(indexState)}
          <span>{aiStateLabel}</span>
        </span>

        {versionSplitLabel && (
          <span
            data-testid="knowledge-version-split"
            className="inline-flex items-center rounded-md border border-gray-200/90 bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-gray-700 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-300"
          >
            {versionSplitLabel}
          </span>
        )}

        {showRetryButton && (
          <button
            type="button"
            disabled={isRetrying}
            aria-busy={isRetrying}
            onClick={onRetry}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-error-200 bg-white px-2 py-0.5 text-[11px] font-medium text-error-700 transition-colors hover:bg-error-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-error-500/40 dark:bg-gray-900 dark:text-error-300 dark:hover:bg-error-500/15"
          >
            <RefreshIcon
              className={cn("size-3 shrink-0", isRetrying && "animate-spin")}
              aria-hidden="true"
            />
            <span>{isRetrying ? t("retryingCta") : t("retryCta")}</span>
          </button>
        )}
      </span>
    );
  }

  return (
    <div
      data-testid="knowledge-availability-badge"
      data-index-state={indexState}
      className={cn(
        "min-w-0 space-y-2 rounded-xl border border-gray-200/90 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-900/60",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {reviewToken && (
            <div className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {t("businessReviewLabel")}
              </span>
              <span
                data-testid="knowledge-review-pill"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                  REVIEW_PILL_STYLES[reviewToken] ?? REVIEW_PILL_STYLES.UNKNOWN,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    REVIEW_DOT_STYLES[reviewToken] ?? REVIEW_DOT_STYLES.UNKNOWN,
                  )}
                />
                <span>{t(`review.${reviewToken}`)}</span>
              </span>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {t("aiAvailabilityLabel")}
            </span>
            <span
              data-testid="knowledge-ai-pill"
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                INDEX_PILL_STYLES[indexState],
              )}
            >
              {renderIndexIcon(indexState)}
              <span>{aiStateLabel}</span>
            </span>
          </div>
        </div>

        {showRetryButton && (
          <button
            type="button"
            disabled={isRetrying}
            aria-busy={isRetrying}
            onClick={onRetry}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-2.5 py-1 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-brand-500/40 dark:bg-gray-800 dark:text-brand-300 dark:hover:bg-brand-500/15"
          >
            <RefreshIcon
              className={cn("size-3.5 shrink-0", isRetrying && "animate-spin")}
              aria-hidden="true"
            />
            <span>{isRetrying ? t("retryingCta") : t("retryCta")}</span>
          </button>
        )}
      </div>

      {(versionSplitLabel || availability.lastAttemptAt) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-600 tabular-nums dark:text-gray-400">
          {versionSplitLabel && (
            <span
              data-testid="knowledge-version-split"
              className="inline-flex items-center rounded-md border border-gray-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              {versionSplitLabel}
            </span>
          )}
          {availability.lastAttemptAt && (
            <span data-testid="knowledge-last-attempt">
              {t("lastAttemptLabel", {
                time: formatUtcTimestamp(
                  availability.lastAttemptAt,
                  localeCode,
                ),
              })}
            </span>
          )}
        </div>
      )}

      {errorCode && (
        <p
          role="status"
          data-testid="knowledge-error-message"
          className="flex items-start gap-1.5 rounded-lg border border-error-200/80 bg-error-50/70 px-2.5 py-1.5 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <AlertIcon
            className="mt-0.5 size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t(`errors.${errorCode}`)}
          </span>
        </p>
      )}
    </div>
  );
}

export default KnowledgeAvailabilityBadge;
