"use client";

import { useTranslations } from "next-intl";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import { formatUtcDate, resolveMemberName } from "./handover-ui.utils";

export function computeUtcDaysRemaining(isoString: string): number | null {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return null;
  const targetMs = Date.UTC(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
  );
  const now = new Date();
  const todayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
}

export function ParticipantPeopleFlowStrip({
  handover,
  membersById,
  currentUserId,
  localeCode,
}: {
  handover: HandoverSummaryDto;
  membersById: ReadonlyMap<string, ProjectMembership>;
  currentUserId: string;
  localeCode: string;
}) {
  const t = useTranslations("handover.participant");

  const departingName = resolveMemberName(
    handover.departingUserId,
    membersById,
    "—",
  );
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

  const normalizedUserId = currentUserId.toLowerCase();
  const isCurrentUserDeparting =
    Boolean(normalizedUserId) &&
    normalizedUserId === handover.departingUserId.toLowerCase();
  const isCurrentUserSuccessor =
    Boolean(normalizedUserId) &&
    Boolean(handover.successorUserId) &&
    normalizedUserId === handover.successorUserId!.toLowerCase();

  const daysRemaining = computeUtcDaysRemaining(handover.targetCompletionDate);
  const dueCountdownText =
    handover.status !== "OPEN" || daysRemaining === null
      ? null
      : daysRemaining < 0
        ? t("dueOverdueDays", { days: String(Math.abs(daysRemaining)) })
        : daysRemaining === 0
          ? t("dueToday")
          : t("dueInDays", { days: String(daysRemaining) });

  return (
    <dl className="grid grid-cols-2 divide-y divide-gray-100 border-t border-gray-100 lg:grid-cols-4 lg:divide-y-0 lg:divide-x dark:divide-gray-800/80 dark:border-gray-800/80">
      <div className="min-w-0 px-5 py-3.5 sm:px-6">
        <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-gray-400 dark:text-gray-500">
          {t("roleDepartingLabel")}
        </dt>
        <dd className="mt-1 flex min-w-0 items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-100">
          <span className="truncate">{departingName}</span>
          {isCurrentUserDeparting && (
            <span className="shrink-0 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
              {t("youTag")}
            </span>
          )}
        </dd>
      </div>

      <div className="min-w-0 px-5 py-3.5 sm:px-6">
        <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-gray-400 dark:text-gray-500">
          {t("roleSuccessorLabel")}
        </dt>
        <dd
          className={`mt-1 flex min-w-0 items-center gap-1.5 text-sm font-medium ${
            handover.successorUserId
              ? "text-gray-900 dark:text-gray-100"
              : "text-warning-700 dark:text-warning-300"
          }`}
        >
          <span className="truncate">{successorName}</span>
          {isCurrentUserSuccessor && (
            <span className="shrink-0 rounded border border-brand-200 bg-brand-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300">
              {t("youTag")}
            </span>
          )}
        </dd>
      </div>

      <div className="min-w-0 px-5 py-3.5 sm:px-6">
        <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-gray-400 dark:text-gray-500">
          {t("roleCoordinatorLabel")}
        </dt>
        <dd className="mt-1 truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {coordinatorName}
        </dd>
      </div>

      <div className="min-w-0 px-5 py-3.5 sm:px-6">
        <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-gray-400 dark:text-gray-500">
          {t("dueDateLabel")}
        </dt>
        <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-mono text-sm font-medium tabular-nums text-gray-900 dark:text-gray-100">
            {formatUtcDate(handover.targetCompletionDate, localeCode)}
          </span>
          {dueCountdownText && (
            <span
              className={`font-mono text-[11px] font-medium tabular-nums ${
                handover.overdue || (daysRemaining !== null && daysRemaining < 0)
                  ? "text-error-600 dark:text-error-400"
                  : daysRemaining !== null && daysRemaining <= 3
                    ? "text-warning-600 dark:text-warning-400"
                    : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {dueCountdownText}
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}
