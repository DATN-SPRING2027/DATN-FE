"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverParticipantView,
  HandoverSummaryDto,
  PostAcceptanceWorkspaceDto,
} from "@/lib/queries/handovers/handover.types";
import Button from "@/components/ui/button/Button";
import { resolveMemberName } from "./handover-ui.utils";
import { ParticipantPeopleFlowStrip } from "./handover-participant-shared";

export default function SuccessorHandoverHeader({
  handover,
  view,
  published,
  membersById,
  currentUserId,
  canManage,
  manageHref,
  localeCode,
  totalItems,
  understoodItems,
  openQuestions,
  hasChecklistSection,
  postAcceptanceWorkspace,
  busy = false,
  actionError = null,
  onAccept,
  onJumpToChecklist,
}: {
  handover: HandoverSummaryDto;
  view: HandoverParticipantView;
  published: boolean;
  membersById: ReadonlyMap<string, ProjectMembership>;
  currentUserId: string;
  canManage: boolean;
  manageHref: string;
  localeCode: string;
  totalItems: number;
  understoodItems: number;
  openQuestions: number;
  hasChecklistSection: boolean;
  postAcceptanceWorkspace?: PostAcceptanceWorkspaceDto;
  busy?: boolean;
  actionError?: string | null;
  onAccept?: () => void;
  onJumpToChecklist?: () => void;
}) {
  const t = useTranslations("handover.participant");
  const tPost = useTranslations("handover.postAcceptance");

  const departingName = resolveMemberName(
    handover.departingUserId,
    membersById,
    "—",
  );
  const coordinatorName = resolveMemberName(
    handover.assignedLeaderId,
    membersById,
    "—",
  );

  const isCompleted = handover.status === "COMPLETED";
  const isCancelled = handover.status === "CANCELLED";
  const remainingItems = Math.max(0, totalItems - understoodItems);
  const checklistComplete = totalItems === 0 || understoodItems >= totalItems;

  // Concise 1-line status summary (replaces heavy colored callout box)
  let statusSummary = "";
  if (isCancelled) {
    statusSummary = t("successorActionCancelledTitle");
  } else if (isCompleted) {
    statusSummary = t("successorActionCompletedTitle");
  } else if (!published) {
    statusSummary = t("successorActionWaitingPublishTitle", {
      coordinator: coordinatorName,
    });
  } else if (view.packageAccepted) {
    if (
      postAcceptanceWorkspace?.lifecycleStage === "TRANSFER_ATTENTION_REQUIRED"
    ) {
      statusSummary = tPost("headerSummaryTransferAttention");
    } else if (
      postAcceptanceWorkspace?.lifecycleStage === "ACCEPTED_PENDING_TRANSFER"
    ) {
      statusSummary = tPost("headerSummaryAcceptedPendingTransfer");
    } else if (
      postAcceptanceWorkspace?.lifecycleStage === "IN_PROGRESS_FOLLOW_UPS"
    ) {
      statusSummary = tPost("headerSummaryFollowUpsInProgress");
    } else if (
      postAcceptanceWorkspace?.lifecycleStage === "READY_TO_COMPLETE"
    ) {
      statusSummary = tPost("headerSummaryReadyToComplete");
    } else {
      statusSummary = t("successorActionAcceptedTitle");
    }
  } else if (remainingItems > 0) {
    statusSummary = t("successorActionReviewTitle", {
      count: String(remainingItems),
    });
  } else if (view.canQuickAccept) {
    statusSummary = t("successorActionReadyAcceptTitle");
  } else if (openQuestions > 0) {
    statusSummary = t("successorActionWaitingClarifyTitle", {
      count: String(openQuestions),
    });
  } else {
    statusSummary = t("successorActionWaitingPublishDesc", {
      departing: departingName,
    });
  }

  // Accurate 3-Step Journey Tracker for Role B
  const step1Done =
    !isCancelled &&
    (isCompleted ||
      view.packageAccepted ||
      (published && checklistComplete && totalItems > 0));
  const step2Done = !isCancelled && (isCompleted || view.packageAccepted);
  const step3Done = isCompleted;

  const activeStep: 1 | 2 | 3 = isCancelled
    ? 1
    : !published || !checklistComplete
      ? 1
      : !view.packageAccepted
        ? 2
        : 3;

  const steps = [
    {
      number: 1 as const,
      title: t("successorStep1Title"),
      desc:
        totalItems > 0
          ? t("successorStep1Progress", {
              done: String(understoodItems),
              total: String(totalItems),
            })
          : published
            ? t("successorStep1Ready")
            : t("successorStep1Pending"),
      done: step1Done,
      active: !isCancelled && !isCompleted && activeStep === 1,
    },
    {
      number: 2 as const,
      title: t("successorStep2Title"),
      desc: step2Done
        ? t("successorStep2DescDone")
        : published && checklistComplete
          ? t("successorStep2DescReady")
          : t("successorStep2DescPending"),
      done: step2Done,
      active: !isCancelled && !isCompleted && activeStep === 2,
    },
    {
      number: 3 as const,
      title: t("successorStep3Title"),
      desc: step3Done
        ? t("successorStep3DescDone")
        : postAcceptanceWorkspace?.lifecycleStage ===
            "TRANSFER_ATTENTION_REQUIRED"
          ? tPost("lifecycleStage.TRANSFER_ATTENTION_REQUIRED")
          : postAcceptanceWorkspace?.lifecycleStage ===
              "ACCEPTED_PENDING_TRANSFER"
            ? tPost("lifecycleStage.ACCEPTED_PENDING_TRANSFER")
            : postAcceptanceWorkspace?.lifecycleStage === "READY_TO_COMPLETE"
              ? tPost("lifecycleStage.READY_TO_COMPLETE")
              : t("successorStep3DescPending"),
      done: step3Done,
      active: !isCancelled && !isCompleted && activeStep === 3,
    },
  ];

  const topAccentClass = isCompleted
    ? "from-success-500 via-success-400/70 to-transparent"
    : isCancelled
      ? "from-error-500 via-error-400/60 to-transparent"
      : !published || remainingItems > 0 || openQuestions > 0
        ? "from-warning-500 via-warning-400/60 to-transparent"
        : "from-brand-500 via-brand-400/70 to-transparent";

  const statusDotClass = isCompleted
    ? "bg-success-500"
    : isCancelled
      ? "bg-error-500"
      : published
        ? "bg-brand-500"
        : "bg-warning-500";

  const statusPillClass = isCompleted
    ? "border-success-200/90 bg-success-50/70 text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
    : isCancelled
      ? "border-error-200/90 bg-error-50/70 text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
      : published
        ? "border-brand-200/90 bg-brand-50/70 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
        : "border-warning-200/90 bg-warning-50/70 text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300";

  const statusLabel = isCompleted
    ? t("statusCompleted")
    : isCancelled
      ? t("statusCancelled")
      : published
        ? t("statusPublished")
        : t("statusPreparing");

  const showReviewCta =
    !isCompleted &&
    !isCancelled &&
    published &&
    !view.packageAccepted &&
    remainingItems > 0 &&
    hasChecklistSection &&
    Boolean(onJumpToChecklist);

  const showAcceptCta =
    !isCompleted && !isCancelled && view.canQuickAccept && Boolean(onAccept);

  return (
    <header className="relative min-w-0 overflow-hidden rounded-xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      {/* Precision 2px top status accent hairline */}
      <div
        aria-hidden="true"
        className={`h-[2px] w-full bg-gradient-to-r ${topAccentClass}`}
      />

      {/* Row 1: Technical Identity + Single Action Slot */}
      <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-gray-500 dark:text-gray-400">
              {t("views.SUCCESSOR")}
            </span>
            <span
              aria-hidden="true"
              className="font-mono text-xs text-gray-300 dark:text-gray-700"
            >
              /
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusPillClass}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${statusDotClass}`}
              />
              <span>{statusLabel}</span>
            </span>
            {handover.overdue && handover.status === "OPEN" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-error-200 bg-error-50 px-2.5 py-0.5 text-[11px] font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-error-500"
                />
                <span>{t("overdueBadge")}</span>
              </span>
            )}
          </div>

          <h1 className="mt-2.5 text-xl font-semibold tracking-tight text-gray-950 [overflow-wrap:anywhere] sm:text-2xl dark:text-white">
            {handover.title}
          </h1>

          <p
            role="status"
            className="mt-1.5 text-sm text-gray-500 dark:text-gray-400"
          >
            {statusSummary}
          </p>
        </div>

        {(showReviewCta || showAcceptCta || canManage) && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {showReviewCta && onJumpToChecklist && (
              <Button
                type="button"
                size="sm"
                variant={showAcceptCta ? "outline" : "primary"}
                onClick={onJumpToChecklist}
              >
                {t("successorJumpChecklistCta")}
              </Button>
            )}
            {showAcceptCta && onAccept && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                isLoading={busy}
                onClick={onAccept}
              >
                {t("accept")}
              </Button>
            )}
            {canManage && (
              <Link
                href={manageHref}
                className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700/70"
              >
                {t("manage")}
              </Link>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <div className="px-5 pb-4 sm:px-6">
          <p
            role="alert"
            className="rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs break-words text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
          >
            {actionError}
          </p>
        </div>
      )}

      {/* Row 2: 4-Column Hairline Metadata Strip */}
      <ParticipantPeopleFlowStrip
        handover={handover}
        membersById={membersById}
        currentUserId={currentUserId}
        localeCode={localeCode}
      />

      {/* Row 3: Sleek Numbered 3-Step Tech Rail */}
      <nav
        aria-label={t("successorStepperAria")}
        className="border-t border-gray-100 bg-gray-50/50 px-5 py-4 sm:px-6 dark:border-gray-800/80 dark:bg-gray-950/35"
      >
        <ol className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {steps.map((step) => (
            <li
              key={step.number}
              aria-current={step.active ? "step" : undefined}
              className="min-w-0"
            >
              <div
                aria-hidden="true"
                className={`h-[2px] w-full rounded-full transition-colors ${
                  step.done
                    ? "bg-success-500"
                    : step.active
                      ? "bg-brand-500"
                      : "bg-gray-200 dark:bg-gray-800"
                }`}
              />
              <div className="mt-2.5 flex items-baseline gap-2">
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                    step.done
                      ? "text-success-600 dark:text-success-400"
                      : step.active
                        ? "text-brand-600 dark:text-brand-400"
                        : "text-gray-400 dark:text-gray-500"
                  }`}
                >
                  0{step.number}
                </span>
                <span
                  className={`truncate text-xs font-semibold ${
                    step.done || step.active
                      ? "text-gray-900 dark:text-gray-100"
                      : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  {step.title.replace(/^\d+\.\s*/, "")}
                </span>
              </div>
              <p className="mt-0.5 ps-6 truncate font-mono text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                {step.desc}
              </p>
            </li>
          ))}
        </ol>
      </nav>
    </header>
  );
}
