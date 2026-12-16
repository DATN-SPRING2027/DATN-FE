"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverCapability,
  HandoverParticipantView,
  HandoverQaSourceScopeDto,
  HandoverReadinessSummaryDto,
  HandoverSummaryDto,
  PostAcceptanceWorkspaceDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import TaskNotesPanel from "@/components/work-notes/TaskNotesPanel";
import { useProjectAiFeaturesQuery } from "@/lib/queries/handovers/useHandoverCopilot";
import HandoverCopilotWorkspace from "./copilot/HandoverCopilotWorkspace";
import DepartingHandoverHeader from "./DepartingHandoverHeader";
import HandoverDialogShell from "./HandoverDialogShell";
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
import {
  buildHandoverQaScopeKey,
  useScopedHandoverQaSession,
} from "./HandoverQaPanel";
import SuccessorHandoverHeader from "./SuccessorHandoverHeader";
import SuccessorPostAcceptanceWorkspace from "./SuccessorPostAcceptanceWorkspace";
import {
  HANDOVER_SECTION_CHANGE_EVENT,
  dispatchHandoverNavSync,
  normalizeHandoverSection,
  readHandoverSectionFromUrl,
  writeHandoverSectionToUrl,
  type HandoverParticipantSection,
  type HandoverSectionChangeDetail,
} from "./handover-section-nav";

type ParticipantTask = HandoverParticipantView["tasks"][number];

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

export default function HandoverParticipantWorkspace({
  projectId,
  organizationId = "",
  handover,
  view,
  published,
  publishedRevision,
  etag,
  capabilities,
  currentUserId,
  membersById,
  readinessSummary,
  postAcceptanceWorkspace,
  qaSourceScope,
  accessRevoked = false,
  canManage,
  busy,
  actionError,
  onAccept,
  children,
}: {
  projectId: string;
  organizationId?: string;
  handover: HandoverSummaryDto;
  view: HandoverParticipantView;
  published: boolean;
  publishedRevision: RevisionProjectionDto | null;
  etag: string;
  capabilities: HandoverCapability[];
  currentUserId: string;
  membersById?: ReadonlyMap<string, ProjectMembership>;
  readinessSummary?: HandoverReadinessSummaryDto;
  postAcceptanceWorkspace?: PostAcceptanceWorkspaceDto;
  qaSourceScope?: HandoverQaSourceScopeDto;
  accessRevoked?: boolean;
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
  const nextPromptIdRef = useRef(0);

  const isSuccessor = view.role === "SUCCESSOR";
  const aiFeaturesQuery = useProjectAiFeaturesQuery(projectId, {
    userId: currentUserId,
    organizationId,
    enabled: Boolean(projectId && !accessRevoked),
  });
  const showCopilot =
    Boolean(aiFeaturesQuery.data?.features.HANDOVER_COPILOT) && !accessRevoked;
  const showQaPanel =
    published && handover.status !== "CANCELLED" && !accessRevoked;
  const qaActorRole = isSuccessor ? "SUCCESSOR" : "DEPARTING";
  const qaScopeKey = buildHandoverQaScopeKey(handover, {
    userId: currentUserId,
    organizationId,
    projectId,
    actorRole: qaActorRole,
  });
  const qaSession = useScopedHandoverQaSession(qaScopeKey, showQaPanel);

  if (queuedPrompt && (queuedPrompt.scopeKey !== qaScopeKey || !showQaPanel)) {
    setQueuedPrompt(null);
  }
  const consumeQueuedPrompt = useCallback((promptId: number) => {
    setQueuedPrompt((prev) => (prev?.id === promptId ? null : prev));
  }, []);
  const canViewFollowUps = capabilities.includes("FOLLOW_UP");
  const emptyMembersMap = useMemo(
    () => new Map<string, ProjectMembership>(),
    [],
  );
  const resolvedMembersById = membersById ?? emptyMembersMap;

  const [rawSection, setRawSection] = useState<HandoverParticipantSection>(() =>
    readHandoverSectionFromUrl(view.role, published, true),
  );
  const activeSection = normalizeHandoverSection(
    rawSection,
    view.role,
    published,
    showCopilot,
  );

  const selectSection = useCallback(
    (next: HandoverParticipantSection) => {
      const normalized = normalizeHandoverSection(
        next,
        view.role,
        published,
        showCopilot,
      );
      setRawSection(normalized);
      writeHandoverSectionToUrl(normalized);
    },
    [view.role, published, showCopilot],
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

  // Single source of truth for KPI numbers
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
  const revokedSourcesCount =
    postAcceptanceWorkspace?.sourceHealth.revokedCount ??
    readinessSummary?.revokedSourceCount ??
    0;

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
      showCopilot,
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
    showCopilot,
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

  const listHref = `/projects/${encodeURIComponent(projectId)}/handover`;
  const manageHref = `${listHref}/${encodeURIComponent(handover.id)}`;

  const handleAskTaskPrompt = (text: string, openQaTab = false) => {
    const nextId = nextPromptIdRef.current + 1;
    nextPromptIdRef.current = nextId;
    setQueuedPrompt({
      id: nextId,
      text,
      scopeKey: qaScopeKey,
    });
    if (openQaTab && showQaPanel) {
      selectSection("qa");
    }
  };

  return (
    <div className="min-w-0 space-y-5 pb-16">
      {/* Mobile / Tablet Section Bar (hidden on xl+ where AppSidebar renders the dropdown) */}
      <HandoverParticipantSectionBar
        role={view.role}
        published={published}
        showCopilot={showCopilot}
        activeSection={activeSection}
        counts={sectionCounts}
        onSelectSection={selectSection}
      />

      {/* Focused Views */}
      {activeSection === "copilot" && showCopilot ? (
        <HandoverCopilotWorkspace
          userId={currentUserId}
          organizationId={organizationId}
          projectId={projectId}
          handover={handover}
          localeCode={localeCode}
          onJumpToAccept={() => selectSection("overview")}
          onJumpToTasks={() => selectSection("tasks")}
          onJumpToChecklist={
            isSuccessor ? () => selectSection("notes") : undefined
          }
          onJumpToFollowUps={
            published ? () => selectSection("qa") : undefined
          }
        />
      ) : activeSection === "tasks" ? (
        <HandoverTasksSubView
          projectId={projectId}
          handover={handover}
          isSuccessor={isSuccessor}
          tasks={tasks}
          postAcceptanceTasks={postAcceptanceWorkspace?.taskItems}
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
          currentUserId={currentUserId}
          tasks={tasks}
          sources={view.sources}
        />
      ) : activeSection === "sources" ? (
        <HandoverSourcesSubView
          projectId={projectId}
          handoverId={handover.id}
          isSuccessor={isSuccessor}
          published={published}
          sources={view.sources}
          driftedSourcesCount={driftedSourcesCount}
          revokedSourcesCount={revokedSourcesCount}
        >
          {children}
        </HandoverSourcesSubView>
      ) : activeSection === "qa" && published ? (
        <HandoverQaSubView
          projectId={projectId}
          organizationId={organizationId}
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
          onConsumeQueuedPrompt={consumeQueuedPrompt}
          qaSession={qaSession}
          onJumpNotes={isSuccessor ? () => selectSection("notes") : undefined}
          onJumpSources={() => selectSection("sources")}
        />
      ) : (
        /* Minimalist 2-Block Tech Overview: (1) Package Dossier & Progress + (2) Metric Entry Grid */
        <div className="min-w-0 space-y-4">
          {!isSuccessor ? (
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
              readinessPct={departingReadinessPct}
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
              postAcceptanceWorkspace={postAcceptanceWorkspace}
              busy={busy}
              actionError={actionError}
              onAccept={onAccept}
              onJumpToChecklist={() => selectSection("notes")}
            />
          )}

          {isSuccessor &&
            published &&
            (Boolean(postAcceptanceWorkspace) || view.packageAccepted) && (
              <SuccessorPostAcceptanceWorkspace
                projectId={projectId}
                handover={handover}
                workspace={postAcceptanceWorkspace}
                packageAccepted={view.packageAccepted}
                localeCode={localeCode}
                onJumpSection={selectSection}
                onAccept={onAccept}
                canQuickAccept={view.canQuickAccept}
                busy={busy}
              />
            )}

          <HandoverQuickAccessHub
            role={view.role}
            published={published}
            showCopilot={showCopilot}
            counts={sectionCounts}
            onSelectSection={selectSection}
          />
        </div>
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
          />
        )}
      </HandoverDialogShell>
    </div>
  );
}
