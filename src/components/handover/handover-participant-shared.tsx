"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import Badge from "@/components/ui/badge/Badge";
import { ArrowRightIcon, CalenderIcon, UserCircleIcon } from "@/icons";
import { formatUtcDate, resolveMemberName } from "./handover-ui.utils";

function computeInitials(name: string): string {
  const clean = name.trim();
  if (!clean || clean === "—") return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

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

export function MiniParticipantAvatar({
  member,
  fallbackName,
  tone,
}: {
  member?: ProjectMembership;
  fallbackName: string;
  tone: "departing" | "coordinator" | "successor";
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const avatarUrl = member?.user?.avatarUrl ?? null;
  const validUrl = avatarUrl && avatarUrl !== failedUrl ? avatarUrl : null;

  if (validUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={validUrl}
        alt=""
        width={32}
        height={32}
        onError={() => setFailedUrl(validUrl)}
        className="size-8 shrink-0 rounded-full object-cover ring-1 ring-gray-200 dark:ring-gray-700"
      />
    );
  }

  const toneClass =
    tone === "coordinator"
      ? "bg-brand-50 text-brand-700 ring-brand-200/90 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
      : tone === "successor"
        ? "bg-success-50 text-success-700 ring-success-200/90 dark:bg-success-500/15 dark:text-success-300 dark:ring-success-500/30"
        : "bg-gray-100 text-gray-700 ring-gray-200/90 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-700";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tracking-tight ring-1 ${toneClass}`}
    >
      {computeInitials(fallbackName)}
    </span>
  );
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

  const departingMember = membersById.get(handover.departingUserId);
  const successorMember = handover.successorUserId
    ? membersById.get(handover.successorUserId)
    : undefined;
  const coordinatorMember = membersById.get(handover.assignedLeaderId);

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
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-gray-100 pt-4 text-xs dark:border-gray-800">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        {/* A -> B Flow */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2">
            <MiniParticipantAvatar
              member={departingMember}
              fallbackName={departingName}
              tone="departing"
            />
            <div className="min-w-0">
              <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                {t("roleDepartingLabel")}
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-white">
                <span className="truncate">{departingName}</span>
                {isCurrentUserDeparting && (
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                    {t("youTag")}
                  </span>
                )}
              </span>
            </div>
          </div>

          <ArrowRightIcon
            className="hidden size-4 shrink-0 text-gray-400 sm:inline-block rtl:rotate-180"
            aria-hidden="true"
          />

          <div className="inline-flex items-center gap-2">
            {handover.successorUserId ? (
              <MiniParticipantAvatar
                member={successorMember}
                fallbackName={successorName}
                tone="successor"
              />
            ) : (
              <span
                aria-hidden="true"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed border-gray-300 text-gray-400 dark:border-gray-600"
              >
                <UserCircleIcon className="size-4" />
              </span>
            )}
            <div className="min-w-0">
              <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                {t("roleSuccessorLabel")}
              </span>
              <span
                className={`flex items-center gap-1.5 font-semibold ${
                  handover.successorUserId
                    ? "text-gray-900 dark:text-white"
                    : "text-warning-700 dark:text-warning-300"
                }`}
              >
                <span className="truncate">{successorName}</span>
                {isCurrentUserSuccessor && (
                  <span className="rounded bg-success-50 px-1.5 py-0.5 text-[10px] font-medium text-success-700 dark:bg-success-500/15 dark:text-success-300">
                    {t("youTag")}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        <span
          aria-hidden="true"
          className="hidden h-7 w-px bg-gray-200 sm:inline-block dark:bg-gray-800"
        />

        {/* Coordinator (D) */}
        <div className="inline-flex items-center gap-2">
          <MiniParticipantAvatar
            member={coordinatorMember}
            fallbackName={coordinatorName}
            tone="coordinator"
          />
          <div className="min-w-0">
            <span className="block text-[11px] text-gray-500 dark:text-gray-400">
              {t("roleCoordinatorLabel")}
            </span>
            <span className="block truncate font-medium text-gray-800 dark:text-gray-200">
              {coordinatorName}
            </span>
          </div>
        </div>
      </div>

      {/* Target Date & Countdown */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 tabular-nums dark:text-gray-400">
        <span className="inline-flex items-center gap-1.5">
          <CalenderIcon
            className="size-3.5 shrink-0 text-gray-400 dark:text-gray-500"
            aria-hidden="true"
          />
          <span>
            {t("handoverDue", {
              date: formatUtcDate(handover.targetCompletionDate, localeCode),
            })}
          </span>
        </span>
        {dueCountdownText && (
          <Badge
            color={
              daysRemaining !== null && daysRemaining < 0
                ? "error"
                : daysRemaining !== null && daysRemaining <= 3
                  ? "warning"
                  : "light"
            }
            size="sm"
          >
            {dueCountdownText}
          </Badge>
        )}
      </div>
    </div>
  );
}
