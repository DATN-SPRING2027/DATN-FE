"use client";

import { Link } from "@/i18n/navigation";
import { useFormatter, useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import UserAvatar from "@/components/common/UserAvatar";
import type { Project } from "@/lib/queries/projects/useProjects";
import {
  ArrowUpRightIcon,
  GlobeIcon,
  LockIcon,
  PlusIcon,
} from "@/icons";
import {
  getMemberAvatarTone,
  type OverviewMemberInfo,
} from "./project-overview.utils";

const MAX_VISIBLE_AVATARS = 5;

export interface ProjectOverviewHeaderProps {
  project: Project;
  showOverviewMeta?: boolean;
  canAddMembers: boolean;
  activeMemberTotal: number | undefined;
  membersLoading: boolean;
  members: readonly OverviewMemberInfo[];
  onOpenMembers: () => void;
  onAddMember: () => void;
}

export default function ProjectOverviewHeader({
  project,
  showOverviewMeta = true,
  canAddMembers,
  activeMemberTotal,
  membersLoading,
  members,
  onOpenMembers,
  onAddMember,
}: ProjectOverviewHeaderProps) {
  const t = useTranslations("projects");
  const memberLabels = useTranslations("projectMembers");
  const format = useFormatter();

  const isPrivate = project.visibility === "PRIVATE";
  const isActive = project.status === "ACTIVE";
  const showCodeBadge =
    project.code.trim().toLowerCase() !== project.name.trim().toLowerCase();
  const visibleAvatars = members.slice(0, MAX_VISIBLE_AVATARS);
  const totalForOverflow = activeMemberTotal ?? members.length;
  const overflowCount = Math.max(0, totalForOverflow - visibleAvatars.length);
  const workHref = `/projects/${encodeURIComponent(project.id)}/work`;

  return (
    <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-base font-semibold tracking-tight text-brand-600 ring-1 ring-brand-500/15 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-400/20"
        >
          {project.code.slice(0, 2).toUpperCase()}
        </span>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="max-w-full min-w-0 text-xl font-semibold tracking-tight [overflow-wrap:anywhere] text-gray-900 sm:text-2xl dark:text-white/95">
              {project.name}
            </h1>
            {showCodeBadge && (
              <span className="inline-flex shrink-0 items-center rounded-md border border-gray-200/80 bg-gray-100 px-2 py-0.5 font-mono text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                {project.code}
              </span>
            )}
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
                isActive
                  ? "border-success-200/80 bg-success-50 text-success-700 dark:border-success-500/20 dark:bg-success-500/10 dark:text-success-400"
                  : "border-gray-200 bg-gray-100 text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${
                  isActive ? "bg-success-500" : "bg-gray-400"
                }`}
              />
              {t(isActive ? "active" : "archived")}
            </span>
          </div>

          <div
            hidden={!showOverviewMeta}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-gray-600 dark:text-gray-400"
          >
            <span className="inline-flex items-center gap-1 font-medium">
              {isPrivate ? (
                <LockIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-gray-500 dark:text-gray-400"
                />
              ) : (
                <GlobeIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-gray-500 dark:text-gray-400"
                />
              )}
              {t(project.visibility)}
            </span>

            <span
              aria-hidden="true"
              className="hidden text-gray-300 sm:inline dark:text-gray-600"
            >
              ·
            </span>

            <button
              type="button"
              onClick={onOpenMembers}
              aria-label={t("openMembersModule")}
              className="group inline-flex min-h-7 cursor-pointer items-center gap-2 rounded-lg text-start transition-colors hover:text-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:hover:text-brand-400"
            >
              <span aria-live="polite" className="inline-flex items-center gap-1">
                {activeMemberTotal !== undefined ? (
                  <>
                    <span className="font-semibold tabular-nums text-gray-800 group-hover:text-brand-600 dark:text-gray-200 dark:group-hover:text-brand-400">
                      {format.number(activeMemberTotal)}
                    </span>
                    <span>
                      {t("overviewDashboard.membersUnit", {
                        count: activeMemberTotal,
                      })}
                    </span>
                  </>
                ) : membersLoading ? (
                  <span>{memberLabels("loading")}</span>
                ) : (
                  <span>{t("memberDataUnavailable")}</span>
                )}
              </span>

              {visibleAvatars.length > 0 && (
                <span
                  aria-hidden="true"
                  className="flex items-center [&>*:not(:first-child)]:-ms-1"
                >
                  {visibleAvatars.map((member) => (
                    <UserAvatar
                      key={member.userId}
                      name={member.displayName}
                      avatarUrl={member.avatarUrl}
                      alt=""
                      className={`size-7 text-[10px] ring-2 ring-white dark:ring-gray-950 ${getMemberAvatarTone(member.userId)}`}
                    />
                  ))}
                  {overflowCount > 0 && (
                    <span className="inline-flex size-7 items-center justify-center rounded-full border border-gray-200 bg-gray-100 text-[10px] font-semibold tabular-nums text-gray-700 ring-2 ring-white dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-950">
                      +{format.number(overflowCount)}
                    </span>
                  )}
                </span>
              )}
            </button>
          </div>

          {project.description?.trim() && (
            <p className="line-clamp-1 max-w-2xl text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
              {project.description}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2.5 self-start lg:self-center">
        {canAddMembers && (
          <Button
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-lg bg-white! px-3.5! py-2! text-xs font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-gray-900!"
            ariaLabel={memberLabels("openAdd")}
            startIcon={
              <PlusIcon aria-hidden="true" className="size-3.5 shrink-0" />
            }
            onClick={onAddMember}
          >
            {memberLabels("add")}
          </Button>
        )}

        <Link
          href={workHref}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 text-xs font-medium whitespace-nowrap text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-brand-500 dark:hover:bg-brand-400"
        >
          <span>{t("overviewDashboard.openWorkBoard")}</span>
          <ArrowUpRightIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 rtl:-scale-x-100"
          />
        </Link>
      </div>
    </header>
  );
}
