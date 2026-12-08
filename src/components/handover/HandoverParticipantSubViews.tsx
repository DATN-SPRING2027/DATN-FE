"use client";

import { useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  buildHandoverHref,
  buildWorkNotesHref,
} from "@/lib/navigation/context-links";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverCapability,
  HandoverParticipantView,
  HandoverSummaryDto,
  PostAcceptanceWorkspaceTaskItemDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import KnowledgeAvailabilityBadge from "@/components/common/KnowledgeAvailabilityBadge";
import Badge from "@/components/ui/badge/Badge";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  ChatIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  InfoIcon,
  LockIcon,
  PencilIcon,
} from "@/icons";
import HandoverFollowUpsPanel from "./HandoverFollowUpsPanel";
import HandoverKnowledgeChecklist from "./HandoverKnowledgeChecklist";
import HandoverQaPanel, {
  type HandoverQaSessionController,
  type HandoverQaSessionState,
} from "./HandoverQaPanel";
import HandoverSourcesCard from "./HandoverSourcesCard";
import HandoverTasksTable from "./HandoverTasksTable";
import { buildSourceWorkspaceHref } from "./handover-ui.utils";

type ParticipantTask = HandoverParticipantView["tasks"][number];

const cardSurface =
  "min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900";

export function HandoverTasksSubView({
  projectId,
  handover,
  isSuccessor,
  tasks,
  postAcceptanceTasks,
  membersById,
  localeCode,
  showTaskAiActions,
  onOpenNote,
  onAskTaskPrompt,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  isSuccessor: boolean;
  tasks: readonly ParticipantTask[];
  postAcceptanceTasks?: readonly PostAcceptanceWorkspaceTaskItemDto[];
  membersById: ReadonlyMap<string, ProjectMembership>;
  localeCode: string;
  showTaskAiActions: boolean;
  onOpenNote: (task: ParticipantTask) => void;
  onAskTaskPrompt?: (prompt: string) => void;
}) {
  return (
    <HandoverTasksTable
      projectId={projectId}
      handover={handover}
      isSuccessor={isSuccessor}
      tasks={tasks}
      postAcceptanceTasks={postAcceptanceTasks}
      membersById={membersById}
      localeCode={localeCode}
      showTaskAiActions={showTaskAiActions}
      onOpenNote={onOpenNote}
      onAskTaskPrompt={onAskTaskPrompt}
    />
  );
}

export function HandoverNotesSubView({
  projectId,
  handover,
  published,
  publishedRevision,
  etag,
  capabilities,
  currentUserId,
  tasks,
  sources,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  published: boolean;
  publishedRevision: RevisionProjectionDto | null;
  etag: string;
  capabilities: readonly HandoverCapability[];
  currentUserId?: string;
  tasks: readonly ParticipantTask[];
  sources: HandoverParticipantView["sources"];
}) {
  const t = useTranslations("handover.participant");
  const tPreflight = useTranslations("handover.preflight");
  const notesReturnUrl = buildHandoverHref({
    projectId,
    handoverId: handover.id,
    section: "notes",
  });
  const taskNoteSources = useMemo(
    () => sources.filter((source) => source.kind === "TASK_NOTE"),
    [sources],
  );
  const documentedTasks = useMemo(
    () => tasks.filter((task) => task.hasNote === true),
    [tasks],
  );

  return (
    <div className="min-w-0 space-y-5">
      {/* Knowledge Understanding Checklist */}
      {published && publishedRevision && (
        <HandoverKnowledgeChecklist
          projectId={projectId}
          handover={handover}
          publishedRevision={publishedRevision}
          etag={etag}
          capabilities={capabilities}
          currentUserId={currentUserId}
        />
      )}

      {/* Task Notes Left by Departing Member */}
      <section className={cardSurface}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
            >
              <PencilIcon className="size-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                  {t("notesPageTaskNotesTitle")}
                </h2>
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                  {taskNoteSources.length || documentedTasks.length}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
                {t("notesPageTaskNotesSubtitle")}
              </p>
            </div>
          </div>
        </div>

        {taskNoteSources.length === 0 && documentedTasks.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-5 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-400">
            {t("notesPageEmpty")}
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {taskNoteSources.length > 0 && (
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {taskNoteSources.map((note) => {
                  const availabilitySummary =
                    note.knowledgeAvailability ??
                    (note.knowledgeIndexState
                      ? { indexState: note.knowledgeIndexState }
                      : null);
                  const isRevoked =
                    availabilitySummary?.indexState === "REVOKED";
                  const href = isRevoked
                    ? null
                    : buildSourceWorkspaceHref(projectId, note.kind, note.id, {
                        returnUrl: notesReturnUrl,
                      });
                  const displayTitle = isRevoked
                    ? tPreflight("revokedSourceOpaqueLabel")
                    : note.title;
                  return (
                    <li
                      key={`${note.kind}:${note.id}:${note.version}`}
                      className="group flex min-w-0 items-center gap-3 rounded-xl border border-gray-200/80 bg-gray-50/50 p-3 transition-all hover:border-success-300 hover:bg-white hover:shadow-theme-xs dark:border-gray-800 dark:bg-gray-800/35 dark:hover:border-success-500/40 dark:hover:bg-gray-800/80"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                          isRevoked
                            ? "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-300"
                            : "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                        }`}
                      >
                        {isRevoked ? (
                          <LockIcon className="size-4" />
                        ) : (
                          <PencilIcon className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        {href ? (
                          <Link
                            href={href}
                            title={displayTitle}
                            className="inline-flex max-w-full items-center gap-1 text-sm font-semibold text-gray-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300"
                          >
                            <span className="truncate">{displayTitle}</span>
                            <ArrowUpRightIcon
                              className="size-3.5 shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100"
                              aria-hidden="true"
                            />
                          </Link>
                        ) : (
                          <span
                            title={displayTitle}
                            className="block truncate text-sm font-semibold text-gray-900 dark:text-white"
                          >
                            {displayTitle}
                          </span>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                            {t("sourceKind.TASK_NOTE")} · v{note.version}
                          </span>
                          {availabilitySummary && (
                            <KnowledgeAvailabilityBadge
                              availability={availabilitySummary}
                              variant="compact"
                              showReviewPill={false}
                            />
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {documentedTasks.length > 0 && (
              <div className="space-y-2 border-t border-gray-100 pt-3.5 dark:border-gray-800">
                <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  {t("notesPageDocumentedTasksHeading")}
                </p>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {documentedTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-gray-200/80 bg-white px-3.5 py-2.5 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                            {task.key}
                          </span>
                          <Badge color="success" size="sm">
                            {t("noteReadyBadge")}
                          </Badge>
                        </div>
                        <p className="mt-1 truncate text-xs font-semibold text-gray-900 dark:text-white">
                          {task.title}
                        </p>
                      </div>
                      <Link
                        href={buildWorkNotesHref({
                          projectId,
                          taskId: task.id,
                          returnUrl: notesReturnUrl,
                        })}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                      >
                        <span>{t("openTaskNoteCta")}</span>
                        <ArrowUpRightIcon
                          className="size-3"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function HandoverSourcesSubView({
  projectId,
  handoverId,
  isSuccessor,
  published,
  sources,
  driftedSourcesCount,
  revokedSourcesCount = 0,
  children,
}: {
  projectId: string;
  handoverId?: string;
  isSuccessor: boolean;
  published: boolean;
  sources: HandoverParticipantView["sources"];
  driftedSourcesCount: number;
  revokedSourcesCount?: number;
  children: ReactNode;
}) {
  const t = useTranslations("handover.participant");
  const sourcesReturnUrl = handoverId
    ? buildHandoverHref({ projectId, handoverId, section: "sources" })
    : null;

  return (
    <div className="min-w-0 space-y-5">
      <HandoverSourcesCard
        projectId={projectId}
        sources={sources}
        driftedSourcesCount={driftedSourcesCount}
        revokedSourcesCount={revokedSourcesCount}
        returnUrl={sourcesReturnUrl}
        layout="grid"
        defaultVisibleCount={12}
      />

      {published && (
        <details
          open
          className="group min-w-0 rounded-2xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 transition-colors hover:bg-gray-50/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:p-5 dark:hover:bg-gray-800/30 [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
              >
                <BookOpenIcon className="size-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                  {t(isSuccessor ? "reviewOrClarify" : "publishedSummary")}
                </span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">
                  {t(
                    isSuccessor
                      ? "reviewOrClarifySubtitle"
                      : "publishedSummarySubtitle",
                  )}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge color="light" size="sm">
                {t("publishedSnapshotTag")}
              </Badge>
              <ChevronDownIcon
                className="size-4 text-gray-400 transition-transform duration-200 group-open:rotate-180 dark:text-gray-500"
                aria-hidden="true"
              />
            </div>
          </summary>
          <div className="border-t border-gray-100 p-4 sm:p-5 dark:border-gray-800">
            {children}
          </div>
        </details>
      )}
    </div>
  );
}

export function HandoverQaSubView({
  projectId,
  organizationId,
  handover,
  isSuccessor,
  showQaPanel,
  canViewFollowUps,
  capabilities,
  currentUserId,
  membersById,
  sourceTitles,
  sourceCount,
  hasOnlyTaskNoteSources,
  queuedPrompt,
  onConsumeQueuedPrompt,
  qaSession,
  qaSessionState,
  onQaSessionStateChange,
  onJumpNotes,
  onJumpSources,
}: {
  projectId: string;
  organizationId?: string;
  handover: HandoverSummaryDto;
  isSuccessor: boolean;
  showQaPanel: boolean;
  canViewFollowUps: boolean;
  capabilities: readonly HandoverCapability[];
  currentUserId: string;
  membersById: ReadonlyMap<string, ProjectMembership>;
  sourceTitles: Record<string, string>;
  sourceCount: number;
  hasOnlyTaskNoteSources: boolean;
  queuedPrompt: { id: number; text: string; scopeKey: string } | null;
  onConsumeQueuedPrompt?: (promptId: number) => void;
  qaSession?: HandoverQaSessionController;
  qaSessionState?: HandoverQaSessionState;
  onQaSessionStateChange?: (
    updater: (prev: HandoverQaSessionState) => HandoverQaSessionState,
  ) => void;
  onJumpNotes?: () => void;
  onJumpSources?: () => void;
}) {
  const t = useTranslations("handover.participant");

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-12">
      {showQaPanel && (
        <div className="min-w-0 lg:col-span-8">
          <HandoverQaPanel
            projectId={projectId}
            organizationId={organizationId}
            currentUserId={currentUserId}
            handover={handover}
            actorRole={isSuccessor ? "SUCCESSOR" : "DEPARTING"}
            sourceTitles={sourceTitles}
            sourceCount={sourceCount}
            hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
            queuedPrompt={queuedPrompt}
            onConsumeQueuedPrompt={onConsumeQueuedPrompt}
            session={qaSession}
            sessionState={qaSessionState}
            onSessionStateChange={onQaSessionStateChange}
            onJumpNotes={onJumpNotes}
            onJumpSources={onJumpSources}
            variant="chat"
          />
        </div>
      )}

      <div
        className={`min-w-0 space-y-5 ${
          showQaPanel ? "lg:col-span-4" : "lg:col-span-12"
        }`}
      >
        {canViewFollowUps ? (
          <HandoverFollowUpsPanel
            projectId={projectId}
            handoverId={handover.id}
            handoverStatus={handover.status}
            capabilities={capabilities}
            currentUserId={currentUserId}
            membersById={membersById}
            compact
            enabled={canViewFollowUps}
            titleOverride={
              isSuccessor ? t("clarificationsTitleB") : t("clarificationsTitleA")
            }
            resolveCtaOverride={
              isSuccessor ? undefined : t("answerQuestionCta")
            }
          />
        ) : isSuccessor ? (
          <section className={cardSurface}>
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
              >
                <CheckCircleIcon className="size-4" />
              </span>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("clarificationsTitleB")}
              </h2>
            </div>
            <p className="mt-3 rounded-xl border border-dashed border-gray-200 px-3.5 py-3 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-400">
              {t("qaFollowUpEmptyHint")}
            </p>
          </section>
        ) : (
          <section className={cardSurface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                >
                  <ChatIcon className="size-4" />
                </span>
                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                  {t("clarificationsTitleA")}
                </h2>
              </div>
              <Badge color="success" size="sm">
                {t("readinessQuestionsNone")}
              </Badge>
            </div>
            <div className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/50 px-3.5 py-3 dark:border-gray-800 dark:bg-gray-800/30">
              <p className="text-xs font-medium text-gray-700 dark:text-gray-300">
                {t("noQuestionsYet")}
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {t("questionsEmptyHint")}
              </p>
            </div>
          </section>
        )}

        {/* Helpful AI vs Clarify Tip Card */}
        <section className="rounded-2xl border border-brand-200/70 bg-brand-50/40 p-4 dark:border-brand-500/25 dark:bg-brand-500/10">
          <div className="flex items-start gap-2.5">
            <InfoIcon
              className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-400"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-brand-900 dark:text-brand-200">
                {t(isSuccessor ? "qaGuideTitle" : "qaGuideTitleDeparting")}
              </p>
              <p className="text-xs leading-5 text-gray-700 dark:text-gray-300">
                {t(isSuccessor ? "qaGuideBody" : "qaGuideBodyDeparting")}
              </p>
              {isSuccessor && onJumpNotes && (
                <button
                  type="button"
                  onClick={onJumpNotes}
                  className="mt-1 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
                >
                  <span>{t("qaGuideNotesCta")}</span>
                  <ArrowRightIcon
                    className="size-3.5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              )}
              {!isSuccessor && onJumpSources && (
                <button
                  type="button"
                  onClick={onJumpSources}
                  className="mt-1 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
                >
                  <span>{t("qaGuideSourcesCta")}</span>
                  <ArrowRightIcon
                    className="size-3.5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
