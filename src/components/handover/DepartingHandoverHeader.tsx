"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverParticipantView,
  HandoverSummaryDto,
} from "@/lib/queries/handovers/handover.types";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  CheckCircleIcon,
  CheckLineIcon,
  InfoIcon,
  PencilIcon,
  ShieldCheckIcon,
  SlidersIcon,
} from "@/icons";
import { resolveMemberName } from "./handover-ui.utils";
import { ParticipantPeopleFlowStrip } from "./handover-participant-shared";

type ParticipantTask = HandoverParticipantView["tasks"][number];

export default function DepartingHandoverHeader({
  handover,
  view,
  published,
  membersById,
  currentUserId,
  canManage,
  manageHref,
  localeCode,
  totalTasks,
  notesReadyCount,
  openQuestions,
  firstMissingNoteTask,
  onOpenFirstMissingNote,
}: {
  handover: HandoverSummaryDto;
  view: HandoverParticipantView;
  published: boolean;
  membersById: ReadonlyMap<string, ProjectMembership>;
  currentUserId: string;
  canManage: boolean;
  manageHref: string;
  localeCode: string;
  totalTasks: number;
  notesReadyCount: number;
  openQuestions: number;
  firstMissingNoteTask: ParticipantTask | null;
  onOpenFirstMissingNote: (task: ParticipantTask) => void;
}) {
  const t = useTranslations("handover.participant");

  const successorName = resolveMemberName(
    handover.successorUserId,
    membersById,
    t("unassignedSuccessor"),
  );
  const coordinatorName = resolveMemberName(
    handover.assignedLeaderId,
    membersById,
    "—",
  );

  const missingNotesCount = Math.max(0, totalTasks - notesReadyCount);
  const isCompleted = handover.status === "COMPLETED";
  const isCancelled = handover.status === "CANCELLED";

  // Contextual next-step guidance banner so Role A understands status & action in 1 second
  type CalloutTone = "warning" | "success" | "info" | "neutral";
  let calloutTone: CalloutTone = "info";
  let calloutTitle = "";
  let calloutDesc = "";
  let showFirstNoteCta = false;

  if (isCancelled) {
    calloutTone = "neutral";
    calloutTitle = t("nextActionCancelledTitle");
    calloutDesc = t("nextActionCancelledDesc");
  } else if (isCompleted) {
    calloutTone = "success";
    calloutTitle = t("nextActionCompletedTitle");
    calloutDesc = t("nextActionCompletedDesc");
  } else if (missingNotesCount > 0) {
    calloutTone = "warning";
    calloutTitle = t("nextActionMissingNotesTitle", {
      count: String(missingNotesCount),
    });
    calloutDesc = t("nextActionMissingNotesDesc", {
      successor: successorName,
    });
    showFirstNoteCta = Boolean(firstMissingNoteTask);
  } else if (openQuestions > 0) {
    calloutTone = "warning";
    calloutTitle = t("nextActionQuestionsTitle", {
      count: String(openQuestions),
    });
    calloutDesc = t("nextActionQuestionsDesc", {
      successor: successorName,
    });
  } else if (published && view.packageAccepted) {
    calloutTone = "success";
    calloutTitle = t("nextActionWaitingCompleteTitle", {
      successor: successorName,
    });
    calloutDesc = t("nextActionWaitingCompleteDesc", {
      coordinator: coordinatorName,
    });
  } else if (published) {
    calloutTone = "info";
    calloutTitle = t("nextActionWaitingSuccessorTitle", {
      successor: successorName,
    });
    calloutDesc = t("nextActionWaitingSuccessorDesc");
  } else {
    calloutTone = "info";
    calloutTitle = t("nextActionWaitingPublishTitle", {
      coordinator: coordinatorName,
    });
    calloutDesc = t("nextActionWaitingPublishDesc", {
      successor: successorName,
    });
  }

  const calloutStyleMap: Record<
    CalloutTone,
    { box: string; iconWrap: string; title: string; desc: string }
  > = {
    warning: {
      box: "border-warning-200/90 bg-warning-50/70 dark:border-warning-500/30 dark:bg-warning-500/10",
      iconWrap:
        "bg-warning-100 text-warning-700 dark:bg-warning-500/20 dark:text-warning-300",
      title: "text-warning-900 dark:text-warning-200",
      desc: "text-warning-800/90 dark:text-warning-300/90",
    },
    success: {
      box: "border-success-200/90 bg-success-50/70 dark:border-success-500/30 dark:bg-success-500/10",
      iconWrap:
        "bg-success-100 text-success-700 dark:bg-success-500/20 dark:text-success-300",
      title: "text-success-900 dark:text-success-200",
      desc: "text-success-800/90 dark:text-success-300/90",
    },
    info: {
      box: "border-brand-200/80 bg-brand-50/60 dark:border-brand-500/30 dark:bg-brand-500/10",
      iconWrap:
        "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300",
      title: "text-brand-900 dark:text-brand-200",
      desc: "text-gray-700 dark:text-gray-300",
    },
    neutral: {
      box: "border-gray-200 bg-gray-50/80 dark:border-gray-800 dark:bg-gray-800/50",
      iconWrap:
        "bg-gray-200/80 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
      title: "text-gray-900 dark:text-white",
      desc: "text-gray-600 dark:text-gray-400",
    },
  };
  const calloutStyles = calloutStyleMap[calloutTone];

  // 3-Step Departing Journey Progress
  const step1Done =
    isCompleted || (missingNotesCount === 0 && (published || totalTasks > 0));
  const step2Done = isCompleted || view.packageAccepted;
  const step3Done = isCompleted;

  const activeStep: 1 | 2 | 3 = isCancelled
    ? 1
    : !published || missingNotesCount > 0
      ? 1
      : !view.packageAccepted
        ? 2
        : 3;

  const steps = [
    {
      number: 1 as const,
      title: t("departingStep1Title"),
      desc:
        totalTasks > 0
          ? t("tasksNotesProgress", {
              done: String(notesReadyCount),
              total: String(totalTasks),
            })
          : t("departingStep1Desc"),
      done: step1Done && !isCancelled,
      active: !isCancelled && !isCompleted && activeStep === 1,
    },
    {
      number: 2 as const,
      title: t("departingStep2Title"),
      desc: step2Done
        ? t("departingStep2DescDone")
        : published
          ? t("departingStep2DescActive")
          : t("departingStep2DescPending"),
      done: step2Done && !isCancelled,
      active: !isCancelled && !isCompleted && activeStep === 2,
    },
    {
      number: 3 as const,
      title: t("departingStep3Title"),
      desc: step3Done
        ? t("departingStep3DescDone")
        : t("departingStep3DescPending"),
      done: step3Done,
      active: !isCancelled && !isCompleted && activeStep === 3,
    },
  ];

  return (
    <header className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-6 dark:border-gray-800 dark:bg-gray-900">
      {/* Row 1: Identity badges + Title + Optional Manage Link */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="primary" size="sm">
              {t("views.DEPARTING")}
            </Badge>
            <Badge
              color={
                isCompleted
                  ? "success"
                  : isCancelled
                    ? "error"
                    : published
                      ? "info"
                      : "warning"
              }
              size="sm"
            >
              {isCompleted
                ? t("statusCompleted")
                : isCancelled
                  ? t("statusCancelled")
                  : published
                    ? t("statusPublished")
                    : t("statusPreparing")}
            </Badge>
            {handover.overdue && handover.status === "OPEN" && (
              <Badge color="error" size="sm">
                {t("overdueBadge")}
              </Badge>
            )}
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-gray-900 [overflow-wrap:anywhere] sm:text-2xl dark:text-white">
            {handover.title}
          </h1>
        </div>

        {canManage && (
          <Link
            href={manageHref}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-theme-xs transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700/70"
          >
            <SlidersIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("manage")}</span>
          </Link>
        )}
      </div>

      {/* Row 2: People Flow (A -> B | D) + Target Deadline */}
      <ParticipantPeopleFlowStrip
        handover={handover}
        membersById={membersById}
        currentUserId={currentUserId}
        localeCode={localeCode}
      />

      {/* Row 3: Contextual Next-Step Status Callout */}
      <div
        role="status"
        className={`mt-4 flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${calloutStyles.box}`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${calloutStyles.iconWrap}`}
          >
            {calloutTone === "warning" ? (
              <AlertIcon className="size-4" />
            ) : calloutTone === "success" ? (
              <CheckCircleIcon className="size-4" />
            ) : calloutTone === "info" ? (
              <ShieldCheckIcon className="size-4" />
            ) : (
              <InfoIcon className="size-4" />
            )}
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className={`text-sm font-semibold ${calloutStyles.title}`}>
              {calloutTitle}
            </p>
            <p className={`text-xs leading-5 ${calloutStyles.desc}`}>
              {calloutDesc}
            </p>
          </div>
        </div>

        {showFirstNoteCta && firstMissingNoteTask && (
          <div className="shrink-0">
            <Button
              type="button"
              size="sm"
              variant="primary"
              startIcon={<PencilIcon className="size-3.5" />}
              onClick={() => onOpenFirstMissingNote(firstMissingNoteTask)}
            >
              {t("nextActionOpenFirstNoteCta")}
            </Button>
          </div>
        )}
      </div>

      {/* Row 4: 3-Step Visual Journey Tracker */}
      <nav aria-label={t("departingStepperAria")} className="mt-4">
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {steps.map((step) => (
            <li
              key={step.number}
              aria-current={step.active ? "step" : undefined}
              className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                step.active
                  ? "border-brand-300 bg-brand-50/70 dark:border-brand-500/40 dark:bg-brand-500/15"
                  : step.done
                    ? "border-success-200/80 bg-success-50/40 dark:border-success-500/25 dark:bg-success-500/10"
                    : "border-gray-200/80 bg-gray-50/50 dark:border-gray-800 dark:bg-gray-800/40"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                  step.done
                    ? "bg-success-600 text-white dark:bg-success-500"
                    : step.active
                      ? "bg-brand-600 text-white dark:bg-brand-500"
                      : "bg-white text-gray-500 ring-1 ring-gray-300 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700"
                }`}
              >
                {step.done ? (
                  <CheckLineIcon className="size-3.5" />
                ) : (
                  step.number
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-xs leading-snug font-semibold ${
                    step.active
                      ? "text-brand-800 dark:text-brand-200"
                      : step.done
                        ? "text-gray-900 dark:text-white"
                        : "text-gray-700 dark:text-gray-300"
                  }`}
                >
                  {step.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-tight tabular-nums text-gray-500 dark:text-gray-400">
                  {step.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </nav>
    </header>
  );
}
