"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverCapability,
  HandoverParticipantView,
  HandoverQaSourceScopeDto,
  HandoverReadinessSummaryDto,
  HandoverSummaryDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import TaskNotesPanel from "@/components/work-notes/TaskNotesPanel";
import {
  AlertIcon,
  ArrowRightIcon,
  ChatIcon,
  CheckCircleIcon,
  CheckLineIcon,
  DocsIcon,
} from "@/icons";
import HandoverDialogShell from "./HandoverDialogShell";
import HandoverFollowUpsPanel from "./HandoverFollowUpsPanel";
import HandoverKnowledgeChecklist from "./HandoverKnowledgeChecklist";
import HandoverQaPanel, { buildHandoverQaScopeKey } from "./HandoverQaPanel";
import { buildSourceWorkspaceHref, formatUtcDate } from "./handover-ui.utils";

type ParticipantTask = HandoverParticipantView["tasks"][number];

const heading = "text-base font-semibold text-gray-900 dark:text-white";
const surface =
  "min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5 dark:border-gray-800 dark:bg-gray-900";
const link =
  "break-words font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-brand-300";

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 0,
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function sortTasksForWorkspace(tasks: readonly ParticipantTask[]): ParticipantTask[] {
  return [...tasks].sort((a, b) => {
    const aClosed = a.status === "DONE" || a.status === "CANCELLED" ? 1 : 0;
    const bClosed = b.status === "DONE" || b.status === "CANCELLED" ? 1 : 0;
    if (aClosed !== bClosed) return aClosed - bClosed;

    const aBlocked = a.status === "BLOCKED" ? 0 : 1;
    const bBlocked = b.status === "BLOCKED" ? 0 : 1;
    if (aBlocked !== bBlocked) return aBlocked - bBlocked;

    const aPri = PRIORITY_RANK[(a.priority ?? "").toUpperCase()] ?? 2;
    const bPri = PRIORITY_RANK[(b.priority ?? "").toUpperCase()] ?? 2;
    if (aPri !== bPri) return aPri - bPri;

    if (a.dueDate === null && b.dueDate !== null) return 1;
    if (b.dueDate === null && a.dueDate !== null) return -1;
    return (
      (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
      a.key.localeCompare(b.key)
    );
  });
}

function TaskRows({
  projectId,
  tasks,
  openNote,
  onAskTaskPrompt,
  isSuccessor,
  showTaskAiChips,
  localeCode,
}: {
  projectId: string;
  tasks: ParticipantTask[];
  openNote: (task: ParticipantTask) => void;
  onAskTaskPrompt?: (prompt: string) => void;
  isSuccessor: boolean;
  showTaskAiChips: boolean;
  localeCode: string;
}) {
  const t = useTranslations("handover.participant");
  return (
    <ul className="divide-y divide-gray-200 dark:divide-gray-800">
      {tasks.map((task) => {
        const priUpper = (task.priority ?? "").toUpperCase();
        const isHighPriority =
          priUpper === "URGENT" ||
          priUpper === "CRITICAL" ||
          priUpper === "HIGH";
        const isBlocked = task.status === "BLOCKED";
        const isClosed = task.status === "DONE" || task.status === "CANCELLED";

        return (
          <li
            key={task.id}
            className="flex min-w-0 flex-col gap-2 py-3 first:pt-1 last:pb-0"
          >
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 basis-48 space-y-1.5 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/projects/${encodeURIComponent(projectId)}/work?taskId=${encodeURIComponent(task.id)}`}
                    className={link}
                  >
                    <span className="me-1.5 text-xs tabular-nums">
                      {task.key}
                    </span>
                    {task.title}
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge
                    color={
                      isBlocked
                        ? "error"
                        : task.status === "DONE"
                          ? "success"
                          : "light"
                    }
                    size="sm"
                  >
                    {t.has(`taskStatus.${task.status}`)
                      ? t(`taskStatus.${task.status}`)
                      : task.status}
                  </Badge>

                  {isHighPriority && (
                    <Badge
                      color={
                        priUpper === "URGENT" || priUpper === "CRITICAL"
                          ? "error"
                          : "warning"
                      }
                      size="sm"
                    >
                      {t.has(`priority.${priUpper}`)
                        ? t(`priority.${priUpper}`)
                        : priUpper}
                    </Badge>
                  )}

                  {isSuccessor && (
                    <Badge
                      color={
                        task.disposition === "DEPARTING" ? "info" : "success"
                      }
                      size="sm"
                    >
                      {task.disposition === "DEPARTING"
                        ? t("disposition.PENDING_TRANSFER")
                        : t(`disposition.${task.disposition}`)}
                    </Badge>
                  )}

                  {!isSuccessor && task.hasNote !== undefined && (
                    <Badge color={task.hasNote ? "success" : "warning"} size="sm">
                      {task.hasNote ? t("noteReadyBadge") : t("noteMissingBadge")}
                    </Badge>
                  )}

                  {isSuccessor && task.hasNote && (
                    <Badge color="light" size="sm">
                      {t("noteReadyBadge")}
                    </Badge>
                  )}

                  <span className="tabular-nums text-gray-600 dark:text-gray-400">
                    {task.dueDate
                      ? t("taskDue", {
                          date: formatUtcDate(task.dueDate, localeCode),
                        })
                      : t("noDue")}
                  </span>
                </div>
              </div>

              {task.canAddNote && (
                <Button
                  type="button"
                  size="sm"
                  variant={task.hasNote ? "outline" : "primary"}
                  onClick={() => openNote(task)}
                >
                  {t("addNote")}
                </Button>
              )}
            </div>

            {showTaskAiChips && !isClosed && onAskTaskPrompt && (
              <div className="flex flex-wrap items-center gap-1.5">
                <ChatIcon
                  className="size-3.5 shrink-0 text-brand-600 dark:text-brand-400"
                  aria-hidden="true"
                />
                {(
                  [
                    [
                      "chipProgress",
                      t("taskAiPromptProgress", {
                        key: task.key,
                        title: task.title,
                      }),
                    ],
                    [
                      "chipBlocker",
                      t("taskAiPromptBlocker", {
                        key: task.key,
                        title: task.title,
                      }),
                    ],
                    [
                      "chipDocs",
                      t("taskAiPromptDocs", {
                        key: task.key,
                        title: task.title,
                      }),
                    ],
                  ] as const
                ).map(([chipKey, prompt]) => (
                  <button
                    key={chipKey}
                    type="button"
                    onClick={() => onAskTaskPrompt(prompt)}
                    className="cursor-pointer rounded-lg border border-brand-200/80 bg-brand-50/50 px-2 py-0.5 text-xs font-medium text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-100/70 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
                  >
                    {t(chipKey)}
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function HandoverParticipantWorkspace({
  projectId,
  handover,
  view,
  qaSourceScope,
  published,
  publishedRevision = null,
  etag = "",
  capabilities = [],
  currentUserId = "",
  membersById,
  readinessSummary,
  canManage,
  busy,
  actionError,
  onAccept,
  children,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  view: HandoverParticipantView;
  qaSourceScope?: HandoverQaSourceScopeDto;
  published: boolean;
  publishedRevision?: RevisionProjectionDto | null;
  etag?: string;
  capabilities?: readonly HandoverCapability[];
  currentUserId?: string;
  membersById?: ReadonlyMap<string, ProjectMembership>;
  readinessSummary?: HandoverReadinessSummaryDto;
  canManage: boolean;
  busy: boolean;
  actionError: string | null;
  onAccept: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("handover.participant");
  const ts = useTranslations("handover.stepper");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const [noteTask, setNoteTask] = useState<ParticipantTask | null>(null);
  const [queuedPrompt, setQueuedPrompt] = useState<{
    id: number;
    text: string;
    scopeKey: string;
  } | null>(null);

  const isSuccessor = view.role === "SUCCESSOR";
  const showQaPanel =
    isSuccessor && published && handover.status !== "CANCELLED";
  const canViewFollowUps = capabilities.includes("FOLLOW_UP");
  const emptyMembersMap = useMemo(
    () => new Map<string, ProjectMembership>(),
    [],
  );
  const resolvedMembersById = membersById ?? emptyMembersMap;

  const sourceTitles: Record<string, string> = {};
  for (const src of view.sources) {
    sourceTitles[`${src.kind}:${src.id}`] = src.title;
    sourceTitles[src.id] = src.title;
  }
  const hasOnlyTaskNoteSources = qaSourceScope
    ? qaSourceScope.officialReadableCount === 0 &&
      qaSourceScope.taskNoteReadableCount > 0
    : view.sources.length > 0 &&
      view.sources.every((source) => source.kind === "TASK_NOTE");

  const tasks = useMemo(() => sortTasksForWorkspace(view.tasks), [view.tasks]);
  const nextTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status !== "DONE" && task.status !== "CANCELLED")
        .slice(0, 3),
    [tasks],
  );

  // Readiness KPI numbers (compact, zero-fluff)
  const totalTasks = readinessSummary?.selectedTaskCount ?? tasks.length;
  const notesReadyCount =
    readinessSummary?.tasksWithNotesCount ??
    tasks.filter((task) => task.hasNote).length;
  const totalItems =
    readinessSummary?.totalItemCount ??
    (publishedRevision?.items.filter((it) => it.access === "AVAILABLE")
      .length ?? 0);
  const understoodItems =
    readinessSummary?.understoodItemCount ??
    (publishedRevision?.items.filter(
      (it) => it.access === "AVAILABLE" && it.acknowledgement === "UNDERSTOOD",
    ).length ?? 0);
  const openQuestions =
    readinessSummary?.openFollowUpCount ??
    readinessSummary?.clarificationItemCount ??
    0;
  const driftedSourcesCount =
    readinessSummary?.driftedSourceCount ??
    view.sources.filter((s) => s.isCurrent === false).length;

  // Departing readiness percentage
  const departingCheckTotal = (totalTasks > 0 ? 1 : 0) + 2;
  const departingCheckDone =
    (totalTasks > 0 && notesReadyCount >= totalTasks ? 1 : 0) +
    (view.sources.length > 0 ? 1 : 0) +
    (openQuestions === 0 ? 1 : 0);
  const departingReadinessPct = Math.round(
    (departingCheckDone / departingCheckTotal) * 100,
  );

  const description = view.packageAccepted
    ? t("accepted")
    : published
      ? t("reviewSummary")
      : t("waitingForPackage");
  const listHref = `/projects/${encodeURIComponent(projectId)}/handover`;

  const handleAskTaskPrompt = (text: string) => {
    setQueuedPrompt((previous) => ({
      id: (previous?.id ?? 0) + 1,
      text,
      scopeKey: buildHandoverQaScopeKey(handover),
    }));
  };

  return (
    <div className="min-w-0 space-y-4 pb-28">
      {/* Compact Header + 3 KPI Tiles */}
      <header className={surface}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-brand-700 dark:text-brand-300">
                {t(`views.${view.role}`)}
              </p>
              <Badge
                color={
                  handover.status === "COMPLETED"
                    ? "success"
                    : handover.status === "CANCELLED"
                      ? "error"
                      : published
                        ? "info"
                        : "warning"
                }
                size="sm"
              >
                {handover.status === "COMPLETED"
                  ? t("statusCompleted")
                  : handover.status === "CANCELLED"
                    ? t("statusCancelled")
                    : published
                      ? t("statusPublished")
                      : t("statusPreparing")}
              </Badge>
            </div>
            <h1 className="text-xl font-semibold break-words text-gray-900 sm:text-2xl dark:text-white">
              {handover.title}
            </h1>
            <p className="text-sm text-gray-600 tabular-nums dark:text-gray-400">
              {t("handoverDue", {
                date: formatUtcDate(handover.targetCompletionDate, localeCode),
              })}
            </p>
          </div>
          {canManage && (
            <Link
              className={link}
              href={`${listHref}/${encodeURIComponent(handover.id)}`}
            >
              {t("manage")}
            </Link>
          )}
        </div>

        {/* 3 Compact KPI Tiles */}
        <div className="mt-3.5 grid grid-cols-3 gap-2.5 border-t border-gray-100 pt-3.5 dark:border-gray-800">
          {isSuccessor ? (
            <>
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                <p className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white">
                  {tasks.length}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t("kpiTasks")}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                <p
                  className={`text-lg font-semibold tabular-nums ${
                    totalItems > 0 && understoodItems >= totalItems
                      ? "text-success-700 dark:text-success-300"
                      : "text-gray-900 dark:text-white"
                  }`}
                >
                  {understoodItems}/{totalItems}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t("kpiUnderstood")}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                <p
                  className={`text-lg font-semibold tabular-nums ${
                    openQuestions > 0
                      ? "text-warning-700 dark:text-warning-300"
                      : "text-gray-900 dark:text-white"
                  }`}
                >
                  {openQuestions}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t("kpiOpenQuestions")}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                <p className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white">
                  {totalTasks}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t("kpiTasks")}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                <p
                  className={`text-lg font-semibold tabular-nums ${
                    totalTasks > 0 && notesReadyCount < totalTasks
                      ? "text-warning-700 dark:text-warning-300"
                      : "text-success-700 dark:text-success-300"
                  }`}
                >
                  {notesReadyCount}/{totalTasks}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t("kpiNotesReady")}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
                <p
                  className={`text-lg font-semibold tabular-nums ${
                    openQuestions > 0
                      ? "text-warning-700 dark:text-warning-300"
                      : "text-gray-900 dark:text-white"
                  }`}
                >
                  {openQuestions}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {t("kpiOpenQuestions")}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Successor 2-Step Pills */}
        {isSuccessor && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-xs font-medium dark:border-gray-800">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 ${
                published
                  ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                  : "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
              }`}
            >
              {published && (
                <CheckLineIcon className="size-3.5" aria-hidden="true" />
              )}
              <span>{ts("participantStep1")}</span>
            </span>
            <ArrowRightIcon
              className="size-3.5 shrink-0 text-gray-400 rtl:rotate-180"
              aria-hidden="true"
            />
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 ${
                view.packageAccepted
                  ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                  : published
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
              }`}
            >
              {view.packageAccepted && (
                <CheckLineIcon className="size-3.5" aria-hidden="true" />
              )}
              <span>{ts("participantStep2")}</span>
            </span>
          </div>
        )}
      </header>

      {/* Main Content Grid (2 cols for Successor B with AI, 1 col for Departing A) */}
      <div
        className={
          showQaPanel
            ? "grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
            : "min-w-0 space-y-4"
        }
      >
        <div className="min-w-0 space-y-4">
          {/* Departing A: Compact Handover Readiness Bar */}
          {!isSuccessor && (
            <section className={surface}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={heading}>{t("readinessTitle")}</h2>
                <span className="text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-300">
                  {departingReadinessPct}%
                </span>
              </div>
              <div
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                role="progressbar"
                aria-valuenow={departingReadinessPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("readinessTitle")}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    departingReadinessPct === 100
                      ? "bg-success-500"
                      : "bg-brand-500"
                  }`}
                  style={{ width: `${departingReadinessPct}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {totalTasks > 0 && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium tabular-nums ${
                      notesReadyCount >= totalTasks
                        ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                        : "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300"
                    }`}
                  >
                    {notesReadyCount >= totalTasks ? (
                      <CheckCircleIcon className="size-3.5" aria-hidden="true" />
                    ) : (
                      <AlertIcon className="size-3.5" aria-hidden="true" />
                    )}
                    {t("readinessNotesChip", {
                      done: String(notesReadyCount),
                      total: String(totalTasks),
                    })}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium tabular-nums ${
                    view.sources.length > 0
                      ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                      : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  <DocsIcon className="size-3.5" aria-hidden="true" />
                  {t("readinessSourcesChip", {
                    count: String(view.sources.length),
                  })}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium tabular-nums ${
                    openQuestions === 0
                      ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                      : "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300"
                  }`}
                >
                  {openQuestions === 0 ? (
                    <CheckCircleIcon className="size-3.5" aria-hidden="true" />
                  ) : (
                    <AlertIcon className="size-3.5" aria-hidden="true" />
                  )}
                  {t("readinessQuestionsChip", {
                    count: String(openQuestions),
                  })}
                </span>
              </div>
            </section>
          )}

          {/* Tasks Card (Takeover Plan for B / Tasks & Notes for A) */}
          <section className={surface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={heading}>
                {t(isSuccessor ? "nextTasks" : "departingTasks")}
              </h2>
              {tasks.length > 0 && (
                <span className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">
                  {tasks.length}
                </span>
              )}
            </div>
            {(isSuccessor ? nextTasks : tasks).length ? (
              <div className="mt-2">
                <TaskRows
                  projectId={projectId}
                  tasks={isSuccessor ? nextTasks : tasks}
                  openNote={setNoteTask}
                  onAskTaskPrompt={
                    showQaPanel ? handleAskTaskPrompt : undefined
                  }
                  isSuccessor={isSuccessor}
                  showTaskAiChips={showQaPanel}
                  localeCode={localeCode}
                />
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                {t(isSuccessor ? "noNextTasks" : "noDepartingTasks")}
              </p>
            )}
            {isSuccessor && tasks.length > nextTasks.length && (
              <details className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-800">
                <summary className="cursor-pointer text-sm font-medium text-gray-800 tabular-nums dark:text-gray-200">
                  {t("allReceivedTasks", { count: tasks.length })}
                </summary>
                <div className="mt-2">
                  <TaskRows
                    projectId={projectId}
                    tasks={tasks}
                    openNote={setNoteTask}
                    onAskTaskPrompt={
                      showQaPanel ? handleAskTaskPrompt : undefined
                    }
                    isSuccessor={isSuccessor}
                    showTaskAiChips={showQaPanel}
                    localeCode={localeCode}
                  />
                </div>
              </details>
            )}
          </section>

          {/* Successor B: Surfaced Knowledge Understanding Checklist */}
          {isSuccessor && published && publishedRevision && (
            <HandoverKnowledgeChecklist
              projectId={projectId}
              handover={handover}
              publishedRevision={publishedRevision}
              etag={etag}
              capabilities={capabilities}
            />
          )}

          {/* Successor B: Compact Confirm Receipt Bar */}
          {isSuccessor && (
            <section className={surface}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <h2 className={heading}>{t("receiptTitle")}</h2>
                  <p
                    role={view.packageAccepted ? "status" : undefined}
                    className="text-sm text-gray-600 dark:text-gray-400"
                  >
                    {description}
                  </p>
                </div>
                {view.canQuickAccept && (
                  <Button
                    type="button"
                    size="sm"
                    isLoading={busy}
                    onClick={onAccept}
                  >
                    {t("accept")}
                  </Button>
                )}
              </div>
              {actionError && (
                <p
                  role="alert"
                  className="mt-2 text-sm break-words text-error-700 dark:text-error-300"
                >
                  {actionError}
                </p>
              )}
            </section>
          )}

          {/* A-B Clarification & Follow-ups Section (Compact, gated by FOLLOW_UP capability) */}
          {published && canViewFollowUps && (
            <HandoverFollowUpsPanel
              projectId={projectId}
              handoverId={handover.id}
              handoverStatus={handover.status}
              capabilities={capabilities}
              currentUserId={currentUserId}
              membersById={resolvedMembersById}
              compact
              enabled={canViewFollowUps}
              titleOverride={
                isSuccessor ? t("clarificationsTitleB") : t("clarificationsTitleA")
              }
              resolveCtaOverride={!isSuccessor ? t("answerQuestionCta") : undefined}
            />
          )}
          {published && !isSuccessor && !canViewFollowUps && (
            <section className={surface}>
              <h2 className={heading}>{t("clarificationsTitleA")}</h2>
              <p className="mt-2.5 rounded-xl border border-dashed border-gray-200 px-3.5 py-3 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-400">
                {t("noQuestionsYet")}
              </p>
            </section>
          )}

          {/* Handover Sources with Version & Drift Badges */}
          <section className={surface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={heading}>{t("sources")}</h2>
              {driftedSourcesCount > 0 && (
                <Badge color="warning" size="sm">
                  {t("driftedSourcesCount", {
                    count: String(driftedSourcesCount),
                  })}
                </Badge>
              )}
            </div>
            {view.sources.length ? (
              <ul className="mt-2 divide-y divide-gray-200 text-sm dark:divide-gray-800">
                {view.sources.map((source) => {
                  const href = buildSourceWorkspaceHref(
                    projectId,
                    source.kind,
                    source.id,
                  );
                  return (
                    <li
                      key={`${source.kind}:${source.id}:${source.version}`}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5"
                    >
                      <div className="min-w-0 flex-1 basis-52">
                        {href ? (
                          <Link href={href} className={link}>
                            {source.title}
                          </Link>
                        ) : (
                          <span className="break-words">{source.title}</span>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-gray-600 dark:text-gray-400">
                          {t(`sourceKind.${source.kind}`)}
                        </span>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                          v{source.version}
                        </span>
                        {source.isCurrent === false && (
                          <Badge color="warning" size="sm">
                            {t("sourceDriftedBadge")}
                          </Badge>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                {t("noSources")}
              </p>
            )}
          </section>

          {/* Advanced / Full Published Content Accordion (Secondary) */}
          {published && (
            <details className={surface}>
              <summary className="cursor-pointer text-sm font-semibold text-gray-800 dark:text-gray-200">
                {t(isSuccessor ? "reviewOrClarify" : "publishedSummary")}
              </summary>
              <div className="mt-3">{children}</div>
            </details>
          )}
        </div>

        {/* Right Column: Sticky Cited AI Assistant for Successor B */}
        {showQaPanel && (
          <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
            <HandoverQaPanel
              projectId={projectId}
              handover={handover}
              sourceTitles={sourceTitles}
              hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
              queuedPrompt={queuedPrompt}
              compact
            />
          </div>
        )}
      </div>

      <HandoverDialogShell
        isOpen={Boolean(noteTask)}
        onClose={() => setNoteTask(null)}
        title={t("addNote")}
        description={t("noteVersionHint")}
        closeLabel={t("close")}
        size="xl"
      >
        {noteTask && (
          <TaskNotesPanel
            projectId={projectId}
            taskId={noteTask.id}
            taskKey={noteTask.key}
            canAutoApprove={canManage}
          />
        )}
      </HandoverDialogShell>
    </div>
  );
}
