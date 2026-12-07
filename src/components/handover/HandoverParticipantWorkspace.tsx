"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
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
  BookOpenIcon,
  CalenderIcon,
  ChatIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClipboardListIcon,
  DocsIcon,
  PencilIcon,
  ShieldCheckIcon,
} from "@/icons";
import DepartingHandoverHeader from "./DepartingHandoverHeader";
import HandoverDialogShell from "./HandoverDialogShell";
import HandoverFollowUpsPanel from "./HandoverFollowUpsPanel";
import HandoverKnowledgeChecklist from "./HandoverKnowledgeChecklist";
import {
  HandoverParticipantSectionBar,
  HandoverQuickAccessHub,
  type HandoverSectionCounts,
} from "./HandoverParticipantSectionBar";
import {
  HandoverNotesSubView,
  HandoverQaSubView,
  HandoverSourcesSubView,
  HandoverTasksSubView,
} from "./HandoverParticipantSubViews";
import HandoverQaPanel, { buildHandoverQaScopeKey } from "./HandoverQaPanel";
import HandoverSourcesCard from "./HandoverSourcesCard";
import SuccessorHandoverHeader from "./SuccessorHandoverHeader";
import {
  HANDOVER_SECTION_CHANGE_EVENT,
  dispatchHandoverNavSync,
  normalizeHandoverSection,
  readHandoverSectionFromUrl,
  writeHandoverSectionToUrl,
  type HandoverParticipantSection,
  type HandoverSectionChangeDetail,
} from "./handover-section-nav";
import { formatUtcDate } from "./handover-ui.utils";

type ParticipantTask = HandoverParticipantView["tasks"][number];

const heading = "text-base font-semibold text-gray-900 dark:text-white";
const cardSurface =
  "min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900";

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 0,
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function sortTasksForWorkspace(
  tasks: readonly ParticipantTask[],
): ParticipantTask[] {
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

function DepartingTaskRows({
  projectId,
  tasks,
  openNote,
  localeCode,
}: {
  projectId: string;
  tasks: ParticipantTask[];
  openNote: (task: ParticipantTask) => void;
  localeCode: string;
}) {
  const t = useTranslations("handover.participant");

  return (
    <ul className="divide-y divide-gray-100 dark:divide-gray-800/80">
      {tasks.map((task) => {
        const priUpper = (task.priority ?? "").toUpperCase();
        const isHighPriority =
          priUpper === "URGENT" ||
          priUpper === "CRITICAL" ||
          priUpper === "HIGH";
        const isBlocked = task.status === "BLOCKED";
        const hasNote = task.hasNote === true;
        const missingNote = task.hasNote === false;

        return (
          <li
            key={task.id}
            className="flex min-w-0 flex-col gap-3 rounded-xl px-2 py-3.5 transition-colors first:pt-2 last:pb-1 hover:bg-gray-50/70 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-gray-800/40"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${
                  hasNote
                    ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
                    : missingNote
                      ? "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-400"
                      : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                }`}
              >
                {hasNote ? (
                  <CheckCircleIcon className="size-4" />
                ) : (
                  <AlertIcon className="size-4" />
                )}
              </span>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="min-w-0 leading-snug">
                  <span className="me-2 inline-flex align-middle rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                    {task.key}
                  </span>
                  <Link
                    href={`/projects/${encodeURIComponent(projectId)}/work?taskId=${encodeURIComponent(task.id)}`}
                    className="align-middle text-sm font-semibold break-words text-gray-900 transition-colors hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-white dark:hover:text-brand-300"
                  >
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

                  {task.hasNote !== undefined && (
                    <Badge color={hasNote ? "success" : "warning"} size="sm">
                      {hasNote ? t("noteReadyBadge") : t("noteMissingBadge")}
                    </Badge>
                  )}

                  <span className="inline-flex items-center gap-1 text-gray-500 tabular-nums dark:text-gray-400">
                    <CalenderIcon
                      className="size-3 shrink-0"
                      aria-hidden="true"
                    />
                    {task.dueDate
                      ? t("taskDue", {
                          date: formatUtcDate(task.dueDate, localeCode),
                        })
                      : t("noDue")}
                  </span>
                </div>
              </div>
            </div>

            {task.canAddNote && (
              <div className="shrink-0 ps-11 sm:ps-0">
                <Button
                  type="button"
                  size="sm"
                  variant={hasNote ? "outline" : "primary"}
                  startIcon={<PencilIcon className="size-3.5" />}
                  onClick={() => openNote(task)}
                >
                  {hasNote ? t("updateNote") : t("addNote")}
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SuccessorTaskRows({
  projectId,
  tasks,
  openNote,
  onAskTaskPrompt,
  showTaskAiChips,
  localeCode,
}: {
  projectId: string;
  tasks: ParticipantTask[];
  openNote: (task: ParticipantTask) => void;
  onAskTaskPrompt?: (prompt: string) => void;
  showTaskAiChips: boolean;
  localeCode: string;
}) {
  const t = useTranslations("handover.participant");

  return (
    <ul className="divide-y divide-gray-100 dark:divide-gray-800/80">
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
            className="flex min-w-0 flex-col gap-2.5 rounded-xl px-2 py-3.5 transition-colors first:pt-2 last:pb-1 hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
          >
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="min-w-0 leading-snug">
                  <span className="me-2 inline-flex align-middle rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                    {task.key}
                  </span>
                  <Link
                    href={`/projects/${encodeURIComponent(projectId)}/work?taskId=${encodeURIComponent(task.id)}`}
                    className="align-middle text-sm font-semibold break-words text-gray-900 transition-colors hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-white dark:hover:text-brand-300"
                  >
                    {task.title}
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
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

                  {task.hasNote && (
                    <span className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-400">
                      <CheckCircleIcon
                        className="size-3.5 shrink-0 text-success-600 dark:text-success-400"
                        aria-hidden="true"
                      />
                      <span>{t("noteReadyBadge")}</span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 text-gray-500 tabular-nums dark:text-gray-400">
                    <CalenderIcon
                      className="size-3 shrink-0"
                      aria-hidden="true"
                    />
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
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                  <ChatIcon
                    className="size-3.5 shrink-0 text-brand-500 dark:text-brand-400"
                    aria-hidden="true"
                  />
                  <span>{t("askAiQuickLabel")}</span>
                </span>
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
                    className="cursor-pointer rounded-md bg-gray-100/90 px-2 py-0.5 text-[11px] font-medium text-gray-700 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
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

  const [rawSection, setRawSection] = useState<HandoverParticipantSection>(() =>
    readHandoverSectionFromUrl(view.role, published),
  );
  const activeSection = normalizeHandoverSection(
    rawSection,
    view.role,
    published,
  );

  const selectSection = useCallback(
    (next: HandoverParticipantSection) => {
      const normalized = normalizeHandoverSection(next, view.role, published);
      setRawSection(normalized);
      writeHandoverSectionToUrl(normalized);
    },
    [view.role, published],
  );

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

  // Readiness KPI numbers (single source of truth)
  const totalTasks = readinessSummary?.selectedTaskCount ?? tasks.length;
  const notesReadyCount =
    readinessSummary?.tasksWithNotesCount ??
    tasks.filter((task) => task.hasNote).length;
  const availableChecklistItems =
    publishedRevision?.items.filter((it) => it.access === "AVAILABLE") ?? [];
  const hasChecklistSection = Boolean(
    isSuccessor && published && availableChecklistItems.length > 0,
  );
  const totalItems =
    readinessSummary?.totalItemCount ?? availableChecklistItems.length;
  const understoodItems =
    readinessSummary?.understoodItemCount ??
    availableChecklistItems.filter((it) => it.acknowledgement === "UNDERSTOOD")
      .length;
  const pendingChecklistCount = Math.max(0, totalItems - understoodItems);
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

  const visibleNotesReady = useMemo(
    () => tasks.filter((task) => task.hasNote).length,
    [tasks],
  );
  const taskNoteCount = useMemo(
    () => view.sources.filter((src) => src.kind === "TASK_NOTE").length,
    [view.sources],
  );
  const firstMissingNoteTask = useMemo(
    () => tasks.find((task) => task.canAddNote && !task.hasNote) ?? null,
    [tasks],
  );

  const sectionCounts: HandoverSectionCounts = useMemo(
    () => ({
      tasks: tasks.length,
      notes: Math.max(taskNoteCount, visibleNotesReady),
      pendingChecklist: pendingChecklistCount,
      missingNotes: Math.max(0, totalTasks - notesReadyCount),
      sources: view.sources.length,
      openQuestions,
      understoodItems,
      totalItems,
      notesReadyCount,
      totalTasks,
    }),
    [
      tasks.length,
      taskNoteCount,
      visibleNotesReady,
      pendingChecklistCount,
      totalTasks,
      notesReadyCount,
      view.sources.length,
      openQuestions,
      understoodItems,
      totalItems,
    ],
  );

  // Sync active section & counts to AppSidebar dropdown
  useEffect(() => {
    dispatchHandoverNavSync({
      projectId,
      handoverId: handover.id,
      role: view.role,
      activeSection,
      published,
      showQa: showQaPanel,
      counts: {
        tasks: sectionCounts.tasks,
        notes: sectionCounts.notes,
        pendingChecklist: sectionCounts.pendingChecklist,
        missingNotes: sectionCounts.missingNotes,
        sources: sectionCounts.sources,
        openQuestions: sectionCounts.openQuestions,
      },
    });
  }, [
    projectId,
    handover.id,
    view.role,
    activeSection,
    published,
    showQaPanel,
    sectionCounts,
  ]);

  useEffect(() => {
    return () => {
      dispatchHandoverNavSync(null);
    };
  }, []);

  // Listen for section clicks from AppSidebar dropdown
  useEffect(() => {
    const handleSidebarSectionChange = (event: Event) => {
      const detail = (event as CustomEvent<HandoverSectionChangeDetail>).detail;
      if (
        !detail ||
        detail.projectId !== projectId ||
        detail.handoverId !== handover.id
      ) {
        return;
      }
      selectSection(detail.section);
    };
    window.addEventListener(
      HANDOVER_SECTION_CHANGE_EVENT,
      handleSidebarSectionChange,
    );
    return () => {
      window.removeEventListener(
        HANDOVER_SECTION_CHANGE_EVENT,
        handleSidebarSectionChange,
      );
    };
  }, [projectId, handover.id, selectSection]);

  const description = view.packageAccepted
    ? t("accepted")
    : published
      ? t("reviewSummary")
      : t("waitingForPackage");
  const listHref = `/projects/${encodeURIComponent(projectId)}/handover`;
  const manageHref = `${listHref}/${encodeURIComponent(handover.id)}`;

  const handleAskTaskPrompt = (text: string, openQaTab = false) => {
    setQueuedPrompt((previous) => ({
      id: (previous?.id ?? 0) + 1,
      text,
      scopeKey: buildHandoverQaScopeKey(handover),
    }));
    if (openQaTab && showQaPanel) {
      selectSection("qa");
    }
  };

  const handleJumpToChecklist = () => {
    if (activeSection === "overview") {
      document
        .getElementById("handover-knowledge-checklist")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    selectSection("notes");
  };

  const handleJumpToReceipt = () => {
    if (activeSection !== "overview") {
      selectSection("overview");
      return;
    }
    document
      .getElementById("handover-receipt-card")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-w-0 space-y-5 pb-28">
      {/* Full Orientation Header ONLY on Overview (hidden on focused sub-pages to maximize workspace clarity) */}
      {activeSection === "overview" &&
        (!isSuccessor ? (
          <DepartingHandoverHeader
            handover={handover}
            view={view}
            published={published}
            membersById={resolvedMembersById}
            currentUserId={currentUserId}
            canManage={canManage}
            manageHref={manageHref}
            localeCode={localeCode}
            totalTasks={totalTasks}
            notesReadyCount={notesReadyCount}
            openQuestions={openQuestions}
            firstMissingNoteTask={firstMissingNoteTask}
            onOpenFirstMissingNote={setNoteTask}
          />
        ) : (
          <SuccessorHandoverHeader
            handover={handover}
            view={view}
            published={published}
            membersById={resolvedMembersById}
            currentUserId={currentUserId}
            canManage={canManage}
            manageHref={manageHref}
            localeCode={localeCode}
            totalItems={totalItems}
            understoodItems={understoodItems}
            openQuestions={openQuestions}
            hasChecklistSection={hasChecklistSection}
            onJumpToChecklist={handleJumpToChecklist}
            onJumpToReceipt={handleJumpToReceipt}
          />
        ))}

      {/* Synchronized Horizontal Section Bar (mirrors AppSidebar "Bàn giao ⌄" dropdown) */}
      <HandoverParticipantSectionBar
        role={view.role}
        published={published}
        activeSection={activeSection}
        counts={sectionCounts}
        onSelectSection={selectSection}
      />

      {/* Focused Sub-Page Views (Tasks Table / Notes / Sources / AI Chat) */}
      {activeSection === "tasks" ? (
        <HandoverTasksSubView
          projectId={projectId}
          handover={handover}
          isSuccessor={isSuccessor}
          tasks={tasks}
          membersById={resolvedMembersById}
          localeCode={localeCode}
          showTaskAiActions={showQaPanel}
          onOpenNote={setNoteTask}
          onAskTaskPrompt={
            showQaPanel
              ? (prompt) => handleAskTaskPrompt(prompt, true)
              : undefined
          }
        />
      ) : activeSection === "notes" && isSuccessor ? (
        <HandoverNotesSubView
          projectId={projectId}
          handover={handover}
          published={published}
          publishedRevision={publishedRevision}
          etag={etag}
          capabilities={capabilities}
          tasks={tasks}
          sources={view.sources}
        />
      ) : activeSection === "sources" ? (
        <HandoverSourcesSubView
          projectId={projectId}
          isSuccessor={isSuccessor}
          published={published}
          sources={view.sources}
          driftedSourcesCount={driftedSourcesCount}
        >
          {children}
        </HandoverSourcesSubView>
      ) : activeSection === "qa" && published ? (
        <HandoverQaSubView
          projectId={projectId}
          handover={handover}
          isSuccessor={isSuccessor}
          showQaPanel={showQaPanel}
          canViewFollowUps={canViewFollowUps}
          capabilities={capabilities}
          currentUserId={currentUserId}
          membersById={resolvedMembersById}
          sourceTitles={sourceTitles}
          sourceCount={view.sources.length}
          hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
          queuedPrompt={queuedPrompt}
          onJumpNotes={isSuccessor ? () => selectSection("notes") : undefined}
        />
      ) : !isSuccessor ? (
        /* Role A Overview: Quick-Access Strip + Balanced 8/4 Layout */
        <>
          <HandoverQuickAccessHub
            role="DEPARTING"
            published={published}
            counts={sectionCounts}
            onSelectSection={selectSection}
          />

          <div className="grid min-w-0 gap-5 lg:grid-cols-12">
            <div className="min-w-0 space-y-5 lg:col-span-8">
              {/* Primary Action Card: Unfinished Tasks & Handover Notes */}
              <section className={cardSurface}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    >
                      <ClipboardListIcon className="size-4.5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className={heading}>{t("departingTasks")}</h2>
                      <p className="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
                        {t("departingTasksSubtitle")}
                      </p>
                    </div>
                  </div>

                  {tasks.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Badge
                        color={
                          visibleNotesReady >= tasks.length
                            ? "success"
                            : "warning"
                        }
                        size="sm"
                      >
                        <span className="tabular-nums">
                          {t("tasksNotesProgress", {
                            done: String(visibleNotesReady),
                            total: String(tasks.length),
                          })}
                        </span>
                      </Badge>
                      <button
                        type="button"
                        onClick={() => selectSection("tasks")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15"
                      >
                        <span>{t("openAllTasksCta")}</span>
                        <ArrowRightIcon
                          className="size-3 rtl:rotate-180"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  )}
                </div>

                {tasks.length > 0 ? (
                  <div className="mt-4 border-t border-gray-100 pt-2 dark:border-gray-800">
                    <DepartingTaskRows
                      projectId={projectId}
                      tasks={tasks}
                      openNote={setNoteTask}
                      localeCode={localeCode}
                    />
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-400">
                    {t("noDepartingTasks")}
                  </p>
                )}
              </section>

              {/* Clarification & Follow-up Questions from Successor */}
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
                  titleOverride={t("clarificationsTitleA")}
                  resolveCtaOverride={t("answerQuestionCta")}
                />
              )}
              {published && !canViewFollowUps && (
                <section className={cardSurface}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                      >
                        <ChatIcon className="size-4" />
                      </span>
                      <h2 className={heading}>{t("clarificationsTitleA")}</h2>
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

              {/* Published Snapshot Disclosure */}
              {published && (
                <details className="group min-w-0 rounded-2xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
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
                          {t("publishedSummary")}
                        </span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">
                          {t("publishedSummarySubtitle")}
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

            {/* Right Sticky Context & Reference Rail (4 cols) */}
            <aside className="min-w-0 space-y-5 lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
              <section className={cardSurface}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                        departingReadinessPct === 100
                          ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
                          : "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
                      }`}
                    >
                      <ShieldCheckIcon className="size-4" />
                    </span>
                    <h2 className={heading}>{t("readinessTitle")}</h2>
                  </div>
                  <span
                    className={`text-xl font-bold tabular-nums ${
                      departingReadinessPct === 100
                        ? "text-success-600 dark:text-success-400"
                        : "text-brand-600 dark:text-brand-400"
                    }`}
                  >
                    {departingReadinessPct}%
                  </span>
                </div>

                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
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

                <ul className="mt-4 divide-y divide-gray-100 text-xs dark:divide-gray-800/80">
                  {totalTasks > 0 && (
                    <li className="flex items-center justify-between gap-2 py-2.5 first:pt-0">
                      <span className="inline-flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
                        {notesReadyCount >= totalTasks ? (
                          <CheckCircleIcon
                            className="size-4 shrink-0 text-success-600 dark:text-success-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertIcon
                            className="size-4 shrink-0 text-warning-600 dark:text-warning-400"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {t("readinessChecklistNotes")}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 font-semibold tabular-nums ${
                          notesReadyCount >= totalTasks
                            ? "text-success-700 dark:text-success-300"
                            : "text-warning-700 dark:text-warning-300"
                        }`}
                      >
                        {notesReadyCount}/{totalTasks}
                      </span>
                    </li>
                  )}

                  <li className="flex items-center justify-between gap-2 py-2.5 first:pt-0">
                    <span className="inline-flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
                      <DocsIcon
                        className={`size-4 shrink-0 ${
                          view.sources.length > 0
                            ? "text-success-600 dark:text-success-400"
                            : "text-gray-400 dark:text-gray-500"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {t("readinessChecklistSources")}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">
                      {t("readinessSourcesCount", {
                        count: String(view.sources.length),
                      })}
                    </span>
                  </li>

                  <li className="flex items-center justify-between gap-2 py-2.5 last:pb-0">
                    <span className="inline-flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
                      {openQuestions === 0 ? (
                        <CheckCircleIcon
                          className="size-4 shrink-0 text-success-600 dark:text-success-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertIcon
                          className="size-4 shrink-0 text-warning-600 dark:text-warning-400"
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate">
                        {t("readinessChecklistQuestions")}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${
                        openQuestions === 0
                          ? "text-success-700 dark:text-success-300"
                          : "text-warning-700 dark:text-warning-300"
                      }`}
                    >
                      {openQuestions === 0
                        ? t("readinessQuestionsNone")
                        : t("readinessQuestionsCount", {
                            count: String(openQuestions),
                          })}
                    </span>
                  </li>
                </ul>
              </section>

              <HandoverSourcesCard
                projectId={projectId}
                sources={view.sources}
                driftedSourcesCount={driftedSourcesCount}
                variant="rail"
                onOpenAllSection={() => selectSection("sources")}
              />
            </aside>
          </div>
        </>
      ) : (
        /* Role B Overview: 4-Card "What You Received" Hub + Step-by-Step Left & Sticky AI Right */
        <>
          <HandoverQuickAccessHub
            role="SUCCESSOR"
            published={published}
            counts={sectionCounts}
            onSelectSection={selectSection}
          />

          <div
            className={
              showQaPanel
                ? "grid min-w-0 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
                : "min-w-0 space-y-5"
            }
          >
            <div className="min-w-0 space-y-5">
              {/* Step 1: Knowledge Understanding Checklist */}
              {published && publishedRevision && (
                <HandoverKnowledgeChecklist
                  projectId={projectId}
                  handover={handover}
                  publishedRevision={publishedRevision}
                  etag={etag}
                  capabilities={capabilities}
                />
              )}

              {/* Step 2: Confirm Receipt Action Card */}
              <section
                id="handover-receipt-card"
                className={`min-w-0 scroll-mt-24 rounded-2xl border p-4 shadow-theme-xs sm:p-5 ${
                  view.packageAccepted
                    ? "border-success-200/90 bg-success-50/40 dark:border-success-500/30 dark:bg-success-500/10"
                    : view.canQuickAccept
                      ? "border-brand-200/90 bg-white dark:border-brand-500/30 dark:bg-gray-900"
                      : "border-gray-200/90 bg-white dark:border-gray-800 dark:bg-gray-900"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
                        view.packageAccepted
                          ? "bg-success-100 text-success-700 dark:bg-success-500/20 dark:text-success-300"
                          : "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                      }`}
                    >
                      {view.packageAccepted ? (
                        <CheckCircleIcon className="size-4.5" />
                      ) : (
                        <ShieldCheckIcon className="size-4.5" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <h2 className={heading}>{t("receiptTitle")}</h2>
                      <p
                        role={view.packageAccepted ? "status" : undefined}
                        className="text-xs leading-5 text-gray-600 dark:text-gray-400"
                      >
                        {description}
                      </p>
                    </div>
                  </div>
                  {view.canQuickAccept && (
                    <div className="shrink-0 ps-12 sm:ps-0">
                      <Button
                        type="button"
                        size="sm"
                        isLoading={busy}
                        onClick={onAccept}
                      >
                        {t("accept")}
                      </Button>
                    </div>
                  )}
                </div>
                {actionError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs break-words text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
                  >
                    {actionError}
                  </p>
                )}
              </section>

              {/* Step 3: Priority Tasks Preview with Link to Full Tasks View */}
              <section className={cardSurface}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    >
                      <ClipboardListIcon className="size-4.5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className={heading}>{t("nextTasks")}</h2>
                      <p className="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
                        {t("nextTasksSubtitle")}
                      </p>
                    </div>
                  </div>

                  {tasks.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                        {tasks.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => selectSection("tasks")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15"
                      >
                        <span>{t("openAllTasksCta")}</span>
                        <ArrowRightIcon
                          className="size-3 rtl:rotate-180"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  )}
                </div>

                {nextTasks.length ? (
                  <div className="mt-4 border-t border-gray-100 pt-2 dark:border-gray-800">
                    <SuccessorTaskRows
                      projectId={projectId}
                      tasks={nextTasks}
                      openNote={setNoteTask}
                      onAskTaskPrompt={
                        showQaPanel
                          ? (prompt) => handleAskTaskPrompt(prompt, false)
                          : undefined
                      }
                      showTaskAiChips={showQaPanel}
                      localeCode={localeCode}
                    />
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-400">
                    {t("noNextTasks")}
                  </p>
                )}

                {tasks.length > nextTasks.length && (
                  <details className="group mt-3 border-t border-gray-100 pt-3 dark:border-gray-800">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-gray-700 tabular-nums transition-colors hover:text-gray-900 dark:text-gray-300 dark:hover:text-white [&::-webkit-details-marker]:hidden">
                      <span>
                        {t("allReceivedTasks", { count: tasks.length })}
                      </span>
                      <ChevronDownIcon
                        className="size-4 text-gray-400 transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="mt-2">
                      <SuccessorTaskRows
                        projectId={projectId}
                        tasks={tasks}
                        openNote={setNoteTask}
                        onAskTaskPrompt={
                          showQaPanel
                            ? (prompt) => handleAskTaskPrompt(prompt, false)
                            : undefined
                        }
                        showTaskAiChips={showQaPanel}
                        localeCode={localeCode}
                      />
                    </div>
                  </details>
                )}
              </section>

              {/* Clarifications & Follow-ups */}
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
                  titleOverride={t("clarificationsTitleB")}
                />
              )}

              {/* Compact 2-Column File Card Grid for Sources (eliminates tall whitespace wall) */}
              <HandoverSourcesCard
                projectId={projectId}
                sources={view.sources}
                driftedSourcesCount={driftedSourcesCount}
                layout="grid"
                onOpenAllSection={() => selectSection("sources")}
              />

              {/* Styled Published Full Details & Evidence Disclosure */}
              {published && (
                <details className="group min-w-0 rounded-2xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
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
                          {t("reviewOrClarify")}
                        </span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">
                          {t("reviewOrClarifySubtitle")}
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

            {/* Right Sticky Column: Cited AI Assistant + Compact Takeover Overview */}
            {showQaPanel && (
              <aside className="min-w-0 space-y-5 xl:sticky xl:top-20 xl:self-start">
                <HandoverQaPanel
                  projectId={projectId}
                  handover={handover}
                  sourceTitles={sourceTitles}
                  hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
                  queuedPrompt={queuedPrompt}
                  compact
                />

                <section className={cardSurface}>
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                    >
                      <ShieldCheckIcon className="size-4" />
                    </span>
                    <h2 className={heading}>{t("successorSummaryTitle")}</h2>
                  </div>

                  <ul className="mt-3.5 divide-y divide-gray-100 text-xs dark:divide-gray-800/80">
                    <li className="flex items-center justify-between gap-2 py-2.5 first:pt-0">
                      <span className="inline-flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
                        <ClipboardListIcon
                          className="size-4 shrink-0 text-gray-400 dark:text-gray-500"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {t("successorSummaryTasks")}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">
                        {t("successorTasksCount", {
                          count: String(tasks.length),
                        })}
                      </span>
                    </li>

                    <li className="flex items-center justify-between gap-2 py-2.5">
                      <span className="inline-flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
                        {totalItems > 0 && understoodItems >= totalItems ? (
                          <CheckCircleIcon
                            className="size-4 shrink-0 text-success-600 dark:text-success-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <BookOpenIcon
                            className="size-4 shrink-0 text-brand-600 dark:text-brand-400"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {t("successorSummaryUnderstood")}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 font-semibold tabular-nums ${
                          totalItems > 0 && understoodItems >= totalItems
                            ? "text-success-700 dark:text-success-300"
                            : "text-gray-900 dark:text-white"
                        }`}
                      >
                        {understoodItems}/{totalItems}
                      </span>
                    </li>

                    <li className="flex items-center justify-between gap-2 py-2.5 last:pb-0">
                      <span className="inline-flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
                        {openQuestions === 0 ? (
                          <CheckCircleIcon
                            className="size-4 shrink-0 text-success-600 dark:text-success-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertIcon
                            className="size-4 shrink-0 text-warning-600 dark:text-warning-400"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {t("successorSummaryQuestions")}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 font-semibold tabular-nums ${
                          openQuestions === 0
                            ? "text-success-700 dark:text-success-300"
                            : "text-warning-700 dark:text-warning-300"
                        }`}
                      >
                        {openQuestions === 0
                          ? t("readinessQuestionsNone")
                          : t("readinessQuestionsCount", {
                              count: String(openQuestions),
                            })}
                      </span>
                    </li>
                  </ul>
                </section>
              </aside>
            )}
          </div>
        </>
      )}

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
