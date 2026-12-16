"use client";

import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { formatAiChatTitle } from "@/lib/page-titles";
import {
  AlertIcon,
  ArrowRightIcon,
  BranchIcon,
  CheckLineIcon,
  ChevronLeftIcon,
  CloseLineIcon,
  ChevronDownIcon,
  ComposeChatIcon,
  LockIcon,
  MindMapIcon,
  PieChartIcon,
  PlatformProjectsIcon,
  ShootingStarIcon,
  SidebarPanelIcon,
} from "@/icons";
import { ApiError, isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { sanitizeReturnUrl } from "@/lib/navigation/context-links";
import {
  streamAiChatAsk,
  streamAiChatRegenerate,
} from "@/lib/queries/ai-chat/ai-chat-stream";
import type {
  AiChatClientStreamTelemetry,
  AiChatMessage,
  AiChatMessagePage,
  AiChatRetrievalStep,
  AiChatSessionCitation,
  AiChatThread,
} from "@/lib/queries/ai-chat/ai-chat.types";
import {
  aiChatKeys,
  useAiChatMessagesInfiniteQuery,
  useAiChatThreadsQuery,
  useBranchAiChatThreadMutation,
  useCreateAiChatThreadMutation,
  useDeleteAiChatThreadMutation,
  useUpdateAiChatThreadMutation,
  useAiChatProjectSourcesQuery,
} from "@/lib/queries/ai-chat/useAiChat";
import { authKeys } from "@/lib/queries/auth/auth.keys";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useActiveOrganizationProjects } from "@/lib/queries/projects/useActiveOrganizationProjects";
import type { Project } from "@/lib/queries/projects/useProjects";
import { cn } from "@/utils";
import AiChatComposer, { AI_CHAT_MAX_QUERY_LENGTH } from "./AiChatComposer";
import AiChatProjectMenu from "./AiChatProjectMenu";
import AiChatMessageList, {
  type DisplayAiChatMessage,
  type InspectedEvidence,
} from "./AiChatMessageList";
import AiChatSidebar from "./AiChatSidebar";
import AiChatMindMapPanel from "./AiChatMindMapPanel";
import AiChatSourcesPanel from "./AiChatSourcesPanel";
import { aiMindMapKeys } from "@/lib/queries/ai-chat/useAiMindMap";
import { isPersistedMessageId } from "./answer-action-utils";
import AiChatEvidenceSheet from "./AiChatEvidenceSheet";
import AiChatSaveTaskNoteDialog from "./AiChatSaveTaskNoteDialog";
import { resolveSessionCitationPreview } from "./citation-utils";
import { useTokenUsageModalStore } from "@/components/token-usage/token-usage.store";
import KnowledgeSearchChatContextBanner from "@/components/knowledge-search/KnowledgeSearchChatContextBanner";

export const AI_CHAT_ALL_PROJECTS_ID = "all";

function isProjectOrAuthAccessError(error: unknown): error is ApiError {
  if (!isAccessOrResourceUnavailableError(error)) return false;
  if (error.status === 404 && error.code === "AI_CHAT_RESOURCE_NOT_FOUND") {
    return false;
  }
  return true;
}

function revalidateCurrentUserSession(queryClient: QueryClient): void {
  void queryClient
    .invalidateQueries({
      queryKey: authKeys.currentUser(),
      exact: true,
    })
    .catch(() => undefined);
}

export function upsertRetrievalStep(
  steps: readonly AiChatRetrievalStep[],
  incoming: AiChatRetrievalStep,
): AiChatRetrievalStep[] {
  if (!incoming.id) {
    return [...steps, incoming];
  }
  const index = steps.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [...steps, incoming];
  }
  const next = [...steps];
  const previous = next[index]!;
  next[index] = {
    ...previous,
    ...incoming,
    label: incoming.label || previous.label,
    phase: incoming.phase ?? previous.phase,
    subTools: incoming.subTools ?? previous.subTools,
    refs: incoming.refs ?? previous.refs,
    retryReason: incoming.retryReason ?? previous.retryReason,
    verificationStatus:
      incoming.verificationStatus ?? previous.verificationStatus,
    thought: incoming.thought ?? previous.thought,
    resultSummary: incoming.resultSummary ?? previous.resultSummary,
  };
  return next;
}

export function appendStepThought(
  steps: readonly AiChatRetrievalStep[],
  stepId: string,
  text: string,
): AiChatRetrievalStep[] {
  if (!text) return [...steps];
  const index = steps.findIndex((item) => item.id === stepId);
  if (index === -1) {
    return [
      ...steps,
      {
        id: stepId,
        status: "running",
        kind: "thinking",
        label: "Reasoning",
        durationMs: 0,
        thought: text.slice(0, 16000),
      },
    ];
  }
  const next = [...steps];
  const previous = next[index]!;
  const combined = `${previous.thought ?? ""}${text}`.slice(0, 16000);
  next[index] = {
    ...previous,
    thought: combined,
  };
  return next;
}

export function settleRunningSteps(
  steps: readonly AiChatRetrievalStep[],
  terminalStatus: "completed" | "failed",
): AiChatRetrievalStep[] {
  if (!steps.some((step) => step.status === "running")) {
    return [...steps];
  }
  return steps.map((step) =>
    step.status === "running" ? { ...step, status: terminalStatus } : step,
  );
}

function deriveThreadTitle(query: string): string {
  const collapsed = query.replace(/\s+/g, " ").trim();
  if (collapsed.length <= 72) return collapsed;
  return `${collapsed.slice(0, 69).trimEnd()}…`;
}

function isAbortError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  return false;
}

function readPinnedThreadsFromStorage(storageKey: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

function writePinnedThreadsToStorage(
  storageKey: string,
  ids: readonly string[],
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors.
  }
}

function readActiveThreadFromStorage(storageKey: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw && raw.trim().length > 0 ? raw : null;
  } catch {
    return null;
  }
}

function writeActiveThreadToStorage(
  storageKey: string,
  threadId: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    if (threadId) {
      window.localStorage.setItem(storageKey, threadId);
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage quota errors.
  }
}

function WorkspaceLoadingSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex h-full min-h-0 flex-1 overflow-hidden bg-white dark:bg-gpt-canvas"
    >
      <div className="hidden w-60 shrink-0 border-e border-gray-200/80 bg-gray-50/95 p-3 md:block dark:border-white/10 dark:bg-gpt-sidebar">
        <div className="h-9 animate-pulse rounded-lg bg-gray-200 dark:bg-white/10" />
        <div className="mt-4 space-y-2">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-8 animate-pulse rounded-lg bg-gray-200/70 dark:bg-white/6"
            />
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center p-6">
        <div className="mb-6 h-8 w-56 animate-pulse rounded-xl bg-gray-100 dark:bg-gpt-sidebar" />
        <div className="h-13 w-full max-w-2xl animate-pulse rounded-3xl bg-gray-100 dark:bg-gpt-composer" />
      </div>
    </div>
  );
}

type AiChatComposerHandle = Readonly<{
  setValue: (nextValue: string) => void;
  focus: () => void;
}>;

interface AiChatComposerSectionProps {
  controllerRef: RefObject<AiChatComposerHandle | null>;
  projectId: string;
  projectCode: string;
  projectName: string;
  projects: readonly Project[];
  isStreaming: boolean;
  disabled: boolean;
  validationError: string | null;
  isProjectMenuOpen: boolean;
  onProjectMenuOpenChange: (nextOpen: boolean) => void;
  onSelectProject: (project: Project) => void;
  onClearValidationError: () => void;
  onSubmitQuery: (query: string) => void;
  onStopStreaming: () => void;
  totalSourceCount: number | null;
  onOpenSources: () => void;
}

const AiChatComposerSection = memo(function AiChatComposerSection({
  controllerRef,
  projectId,
  projectCode,
  projectName,
  projects,
  isStreaming,
  disabled,
  validationError,
  isProjectMenuOpen,
  onProjectMenuOpenChange,
  onSelectProject,
  onClearValidationError,
  onSubmitQuery,
  onStopStreaming,
  totalSourceCount,
  onOpenSources,
}: AiChatComposerSectionProps) {
  const [composerValue, setComposerValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasValidationError = Boolean(validationError);

  useImperativeHandle(
    controllerRef,
    () => ({
      setValue: (nextValue: string) => {
        setComposerValue(nextValue);
      },
      focus: () => {
        textareaRef.current?.focus();
      },
    }),
    [],
  );

  const handleChange = useCallback(
    (next: string) => {
      setComposerValue(next);
      if (hasValidationError) {
        onClearValidationError();
      }
    },
    [hasValidationError, onClearValidationError],
  );

  const handleSubmit = useCallback(() => {
    onSubmitQuery(composerValue);
  }, [composerValue, onSubmitQuery]);

  return (
    <AiChatComposer
      variant="docked"
      mode="chat"
      value={composerValue}
      inputRef={textareaRef}
      projectId={projectId}
      projectCode={projectCode}
      projectName={projectName}
      projects={projects}
      isStreaming={isStreaming}
      disabled={disabled}
      validationError={validationError}
      isProjectMenuOpen={isProjectMenuOpen}
      onProjectMenuOpenChange={onProjectMenuOpenChange}
      onSelectProject={onSelectProject}
      onChange={handleChange}
      onSubmit={handleSubmit}
      onStopStreaming={onStopStreaming}
      totalSourceCount={totalSourceCount}
      onOpenSources={onOpenSources}
    />
  );
});

function AiChatWorkspaceContent() {
  const t = useTranslations("AiChat");
  const tCommon = useTranslations("common");
  const tPage = useTranslations("pageTitles");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const currentUserQuery = useCurrentUserQuery();
  const userId = currentUserQuery.data?.id ?? "";
  const organizationId = currentUserQuery.data?.organizationId ?? "";
  const isOrganizationManager = Boolean(
    currentUserQuery.data?.roles?.includes("ADMIN"),
  );

  const activeProjectsQuery = useActiveOrganizationProjects(
    organizationId,
    Boolean(organizationId),
  );
  const projects = activeProjectsQuery.projects;

  const allProjectsName = t("allProjectsName");
  const allProjectsCode = t("allProjectsCode");
  const allProjectsOption: Project | null = useMemo(() => {
    if (!isOrganizationManager || projects.length === 0) return null;
    return {
      id: AI_CHAT_ALL_PROJECTS_ID,
      organizationId,
      name: allProjectsName,
      code: allProjectsCode,
      visibility: "PUBLIC",
      status: "ACTIVE",
      createdBy: userId,
      createdAt: "",
      updatedAt: "",
    };
  }, [
    allProjectsCode,
    allProjectsName,
    isOrganizationManager,
    organizationId,
    projects.length,
    userId,
  ]);

  const selectableProjects: readonly Project[] = useMemo(
    () => (allProjectsOption ? [allProjectsOption, ...projects] : projects),
    [allProjectsOption, projects],
  );

  const urlProjectId = searchParams.get("projectId");
  const urlPrompt = searchParams.get("prompt");
  const safeReturnUrl = sanitizeReturnUrl(searchParams.get("returnUrl"), "");
  const [manualProjectId, setManualProjectId] = useState<string | null>(null);

  const selectedProject: Project | null = useMemo(() => {
    if (projects.length === 0) return null;
    if (manualProjectId) {
      const manualMatch = selectableProjects.find(
        (p) => p.id === manualProjectId,
      );
      if (manualMatch) return manualMatch;
    }
    if (urlProjectId) {
      const urlMatch = selectableProjects.find((p) => p.id === urlProjectId);
      if (urlMatch) return urlMatch;
    }
    return projects[0] ?? null;
  }, [projects, selectableProjects, manualProjectId, urlProjectId]);

  const projectId = selectedProject?.id ?? "";
  const userScopeSegment = userId || "anon";
  const pinnedStorageKey = `continuum.aiChat.pinned.${userScopeSegment}.${organizationId}.${projectId}`;
  const activeThreadStorageKey = `continuum.aiChat.activeThread.${userScopeSegment}.${organizationId}.${projectId}`;

  const [activeThreadByScope, setActiveThreadByScope] = useState<
    Record<string, string | null>
  >({});
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isEngineMenuOpen, setIsEngineMenuOpen] = useState(false);
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [isComposerProjectMenuOpen, setIsComposerProjectMenuOpen] =
    useState(false);
  const [isMindMapOpen, setIsMindMapOpen] = useState(false);
  const [isSourcesOpen, setIsSourcesOpen] = useState(false);
  const [pinnedIdsByScope, setPinnedIdsByScope] = useState<
    Record<string, readonly string[]>
  >({});

  const [validationError, setValidationError] = useState<string | null>(null);
  const [permissionBanner, setPermissionBanner] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  const [localTurnsByThread, setLocalTurnsByThread] = useState<
    Record<string, readonly DisplayAiChatMessage[]>
  >({});
  const [activityTimingsByMessageId, setActivityTimingsByMessageId] = useState<
    Record<
      string,
      Pick<DisplayAiChatMessage, "activityStartedAt" | "activityFinishedAt">
    >
  >({});
  const [answerStatusByMessageId, setAnswerStatusByMessageId] = useState<
    Record<string, "answered" | "no_answer">
  >({});
  const [answerMetaByMessageId, setAnswerMetaByMessageId] = useState<
    Record<
      string,
      Pick<
        DisplayAiChatMessage,
        | "answerDisposition"
        | "noAnswerReason"
        | "abstentionExplanation"
        | "revokedBySecurityGuard"
        | "streamTelemetry"
      >
    >
  >({});
  const [retrievalStepsByMessageId, setRetrievalStepsByMessageId] = useState<
    Record<string, readonly AiChatRetrievalStep[]>
  >({});
  const [highlightedTurnId, setHighlightedTurnId] = useState<string | null>(
    null,
  );
  const [inspectedEvidence, setInspectedEvidence] =
    useState<InspectedEvidence | null>(null);
  const [branchingMessageId, setBranchingMessageId] = useState<string | null>(
    null,
  );
  const [localBranchedThreadsByScope, setLocalBranchedThreadsByScope] =
    useState<Record<string, Record<string, AiChatThread>>>({});
  const [branchNotice, setBranchNotice] = useState<{
    branchId: string;
    parentThreadId: string | null;
    parentTitle: string | null;
  } | null>(null);
  const [taskNoteSaveTarget, setTaskNoteSaveTarget] = useState<{
    projectId: string;
    threadId: string;
    message: AiChatMessage;
    questionText: string;
  } | null>(null);
  const [taskNoteSavedNotice, setTaskNoteSavedNotice] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const deltaRafIdRef = useRef<number | null>(null);
  const branchNavEpochRef = useRef(0);
  const composerControllerRef = useRef<AiChatComposerHandle | null>(null);
  const lastAppliedUrlPromptRef = useRef<string | null>(null);
  const engineMenuRef = useRef<HTMLDivElement | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);

  // Pre-fill composer when navigated via ?prompt=... WITHOUT ever auto-sending.
  useEffect(() => {
    const trimmed = urlPrompt?.trim() ?? "";
    if (!trimmed || !projectId) return;
    if (lastAppliedUrlPromptRef.current === trimmed) return;
    const controller = composerControllerRef.current;
    if (!controller) return;
    lastAppliedUrlPromptRef.current = trimmed;
    controller.setValue(trimmed.slice(0, 2000));
  }, [urlPrompt, projectId]);

  const cancelScheduledDeltaRaf = useCallback(() => {
    if (deltaRafIdRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(deltaRafIdRef.current);
      deltaRafIdRef.current = null;
    }
  }, []);

  const pinnedThreadIds = useMemo(() => {
    if (!userId || !organizationId || !projectId) return new Set<string>();
    const override = pinnedIdsByScope[pinnedStorageKey];
    const ids = override ?? readPinnedThreadsFromStorage(pinnedStorageKey);
    return new Set(ids);
  }, [organizationId, pinnedIdsByScope, pinnedStorageKey, projectId, userId]);

  const handleTogglePinThread = useCallback(
    (threadId: string) => {
      if (!userId || !organizationId || !projectId) return;
      setPinnedIdsByScope((prev) => {
        const current =
          prev[pinnedStorageKey] ??
          readPinnedThreadsFromStorage(pinnedStorageKey);
        const exists = current.includes(threadId);
        const next = exists
          ? current.filter((id) => id !== threadId)
          : [threadId, ...current];
        writePinnedThreadsToStorage(pinnedStorageKey, next);
        return { ...prev, [pinnedStorageKey]: next };
      });
    },
    [organizationId, pinnedStorageKey, projectId, userId],
  );

  useEffect(() => {
    return () => {
      cancelScheduledDeltaRaf();
      abortControllerRef.current?.abort();
    };
  }, [cancelScheduledDeltaRaf]);

  useEffect(() => {
    if (!isProjectMenuOpen && !isEngineMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        isProjectMenuOpen &&
        projectMenuRef.current &&
        !projectMenuRef.current.contains(target)
      ) {
        setIsProjectMenuOpen(false);
      }
      if (
        isEngineMenuOpen &&
        engineMenuRef.current &&
        !engineMenuRef.current.contains(target)
      ) {
        setIsEngineMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProjectMenuOpen(false);
        setIsEngineMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isEngineMenuOpen, isProjectMenuOpen]);

  useEffect(() => {
    if (!inspectedEvidence && !isMobileSidebarOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (inspectedEvidence) {
          setInspectedEvidence(null);
        } else if (isMobileSidebarOpen) {
          setIsMobileSidebarOpen(false);
        }
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [inspectedEvidence, isMobileSidebarOpen]);

  const threadsQuery = useAiChatThreadsQuery(organizationId, projectId, {
    enabled: Boolean(organizationId && projectId),
  });
  const projectSourcesSummaryQuery = useAiChatProjectSourcesQuery(
    organizationId,
    projectId,
    1,
    25,
    { enabled: Boolean(organizationId && projectId) },
  );
  const projectSourcesAccessDenied = isAccessOrResourceUnavailableError(
    projectSourcesSummaryQuery.error,
  );
  const createThreadMutation = useCreateAiChatThreadMutation(
    organizationId,
    projectId,
  );
  const updateThreadMutation = useUpdateAiChatThreadMutation(
    organizationId,
    projectId,
  );
  const deleteThreadMutation = useDeleteAiChatThreadMutation(
    organizationId,
    projectId,
  );
  const branchThreadMutation = useBranchAiChatThreadMutation(
    organizationId,
    projectId,
  );

  useEffect(() => {
    if (!branchNotice) return;
    const timer = window.setTimeout(() => {
      setBranchNotice((prev) =>
        prev?.branchId === branchNotice.branchId ? null : prev,
      );
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [branchNotice]);

  const currentScopeBranchedThreads = useMemo(
    () => localBranchedThreadsByScope[pinnedStorageKey] ?? {},
    [localBranchedThreadsByScope, pinnedStorageKey],
  );

  const effectiveThreads: readonly AiChatThread[] = useMemo(() => {
    const serverList = threadsQuery.data ?? [];
    const serverIds = new Set(serverList.map((item) => item.id));
    const localOnly = Object.values(currentScopeBranchedThreads).filter(
      (item) => !serverIds.has(item.id),
    );
    return localOnly.length > 0 ? [...localOnly, ...serverList] : serverList;
  }, [currentScopeBranchedThreads, threadsQuery.data]);

  const setActiveThreadId = useCallback(
    (nextThreadId: string | null, targetScopeKey = activeThreadStorageKey) => {
      if (!userId || !organizationId || !projectId) return;
      writeActiveThreadToStorage(targetScopeKey, nextThreadId);
      setActiveThreadByScope((prev) => ({
        ...prev,
        [targetScopeKey]: nextThreadId,
      }));
    },
    [activeThreadStorageKey, organizationId, projectId, userId],
  );

  const activeThreadId: string | null = useMemo(() => {
    if (!userId || !organizationId || !projectId) return null;
    if (
      Object.prototype.hasOwnProperty.call(
        activeThreadByScope,
        activeThreadStorageKey,
      )
    ) {
      return activeThreadByScope[activeThreadStorageKey] ?? null;
    }
    const storedThreadId = readActiveThreadFromStorage(activeThreadStorageKey);
    if (!storedThreadId) return null;
    if (threadsQuery.isLoading || threadsQuery.data === undefined) {
      return storedThreadId;
    }
    const existsInThreads = effectiveThreads.some(
      (item) => item.id === storedThreadId,
    );
    const hasLocalTurns = Boolean(localTurnsByThread[storedThreadId]?.length);
    return existsInThreads || hasLocalTurns ? storedThreadId : null;
  }, [
    activeThreadByScope,
    activeThreadStorageKey,
    effectiveThreads,
    localTurnsByThread,
    organizationId,
    projectId,
    threadsQuery.data,
    threadsQuery.isLoading,
    userId,
  ]);

  const activeThread: AiChatThread | null = useMemo(() => {
    if (!activeThreadId) return null;
    return (
      effectiveThreads.find((item) => item.id === activeThreadId) ??
      currentScopeBranchedThreads[activeThreadId] ??
      null
    );
  }, [activeThreadId, currentScopeBranchedThreads, effectiveThreads]);

  useDocumentTitle(
    formatAiChatTitle({
      threadTitle: activeThread?.title,
      fallbackLabel: tPage("aiChat"),
      isStreaming,
    }),
  );

  const messagesQuery = useAiChatMessagesInfiniteQuery(
    organizationId,
    projectId,
    activeThreadId,
    {
      enabled: Boolean(organizationId && projectId && activeThreadId),
    },
  );

  const serverMessages: readonly DisplayAiChatMessage[] = useMemo(() => {
    const pages = messagesQuery.data?.pages ?? [];
    if (pages.length === 0) return [];
    const seen = new Set<string>();
    const ordered: DisplayAiChatMessage[] = [];
    for (const page of [...pages].reverse()) {
      for (const item of page.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          const rememberedAnswerStatus = answerStatusByMessageId[item.id];
          const rememberedMeta = answerMetaByMessageId[item.id];
          const rememberedSteps = retrievalStepsByMessageId[item.id];
          const isRevoked =
            Boolean(item.revokedBySecurityGuard) ||
            Boolean(rememberedMeta?.revokedBySecurityGuard);
          ordered.push({
            ...item,
            ...(item.retrievalSteps.length === 0 &&
            rememberedSteps &&
            rememberedSteps.length > 0
              ? { retrievalSteps: rememberedSteps }
              : {}),
            ...(rememberedAnswerStatus
              ? { answerStatus: rememberedAnswerStatus }
              : {}),
            ...(rememberedMeta
              ? {
                  ...(item.answerDisposition === undefined &&
                  rememberedMeta.answerDisposition !== undefined
                    ? { answerDisposition: rememberedMeta.answerDisposition }
                    : {}),
                  ...(item.noAnswerReason === undefined &&
                  rememberedMeta.noAnswerReason !== undefined
                    ? { noAnswerReason: rememberedMeta.noAnswerReason }
                    : {}),
                  ...(!isRevoked &&
                  item.abstentionExplanation === undefined &&
                  rememberedMeta.abstentionExplanation !== undefined
                    ? {
                        abstentionExplanation:
                          rememberedMeta.abstentionExplanation,
                      }
                    : {}),
                  ...(rememberedMeta.streamTelemetry
                    ? { streamTelemetry: rememberedMeta.streamTelemetry }
                    : {}),
                }
              : {}),
            ...(isRevoked
              ? {
                  content: "",
                  answerStatus: "no_answer" as const,
                  answerDisposition: "pure_abstention" as const,
                  abstentionExplanation: undefined,
                  citations: [],
                  sessionCitations: [],
                  revokedBySecurityGuard: true,
                }
              : {}),
            ...activityTimingsByMessageId[item.id],
          });
        }
      }
    }
    return ordered;
  }, [
    activityTimingsByMessageId,
    answerMetaByMessageId,
    answerStatusByMessageId,
    messagesQuery.data,
    retrievalStepsByMessageId,
  ]);

  const displayedMessages: readonly DisplayAiChatMessage[] = useMemo(() => {
    if (!activeThreadId) return [];
    const localTurns = localTurnsByThread[activeThreadId] ?? [];
    if (localTurns.length === 0) return serverMessages;
    const localById = new Map(localTurns.map((msg) => [msg.id, msg]));
    const serverIds = new Set(serverMessages.map((msg) => msg.id));
    const enrichedServer = serverMessages.map((msg) => {
      const localMatch = localById.get(msg.id);
      if (!localMatch) return msg;
      const isRevoked =
        Boolean(msg.revokedBySecurityGuard) ||
        Boolean(localMatch.revokedBySecurityGuard);
      return {
        ...msg,
        retrievalSteps:
          msg.retrievalSteps.length > 0
            ? msg.retrievalSteps
            : localMatch.retrievalSteps,
        answerStatus: isRevoked
          ? ("no_answer" as const)
          : (msg.answerStatus ?? localMatch.answerStatus),
        answerDisposition: isRevoked
          ? ("pure_abstention" as const)
          : (msg.answerDisposition ?? localMatch.answerDisposition),
        noAnswerReason: msg.noAnswerReason ?? localMatch.noAnswerReason,
        abstentionExplanation: isRevoked
          ? undefined
          : (msg.abstentionExplanation ?? localMatch.abstentionExplanation),
        streamTelemetry: msg.streamTelemetry ?? localMatch.streamTelemetry,
        ...(isRevoked
          ? {
              content: "",
              citations: [],
              sessionCitations: [],
              revokedBySecurityGuard: true,
            }
          : {}),
        errorCode: msg.errorCode ?? localMatch.errorCode,
        errorMessage: localMatch.errorMessage ?? msg.errorMessage,
        retryQuery: localMatch.retryQuery ?? msg.retryQuery,
      };
    });
    const unsyncedLocal = localTurns.filter((msg) => !serverIds.has(msg.id));
    return [...enrichedServer, ...unsyncedLocal];
  }, [activeThreadId, localTurnsByThread, serverMessages]);

  const displayedMessagesById = useMemo(
    () => new Map(displayedMessages.map((msg) => [msg.id, msg])),
    [displayedMessages],
  );

  const queryAccessError = useMemo(() => {
    if (isProjectOrAuthAccessError(threadsQuery.error)) {
      return threadsQuery.error;
    }
    if (isProjectOrAuthAccessError(messagesQuery.error)) {
      return messagesQuery.error;
    }
    return null;
  }, [threadsQuery.error, messagesQuery.error]);

  useEffect(() => {
    if (!queryAccessError) return;
    queryClient.removeQueries?.({ queryKey: aiMindMapKeys.all });
  }, [queryAccessError, queryClient]);

  const handleSelectProject = useCallback(
    (project: Project) => {
      branchNavEpochRef.current += 1;
      cancelScheduledDeltaRaf();
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
      setManualProjectId(project.id);
      setActiveThreadId(
        null,
        `continuum.aiChat.activeThread.${userScopeSegment}.${organizationId}.${project.id}`,
      );
      setBranchNotice(null);
      setBranchingMessageId(null);
      setAnswerMetaByMessageId({});
      setRetrievalStepsByMessageId({});
      setValidationError(null);
      setPermissionBanner(null);
      setInspectedEvidence(null);
      setIsProjectMenuOpen(false);
      setIsComposerProjectMenuOpen(false);
      setIsEngineMenuOpen(false);
      setIsSourcesOpen(false);
      setIsMindMapOpen(false);

      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set("projectId", project.id);
      router.replace(`${pathname}?${nextParams.toString()}`);
    },
    [
      cancelScheduledDeltaRaf,
      organizationId,
      pathname,
      router,
      searchParams,
      setActiveThreadId,
      userScopeSegment,
    ],
  );

  const handleStartNewChat = useCallback(() => {
    branchNavEpochRef.current += 1;
    cancelScheduledDeltaRaf();
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setActiveThreadId(null);
    setBranchNotice(null);
    setBranchingMessageId(null);
    setValidationError(null);
    setPermissionBanner(null);
    setHighlightedTurnId(null);
    setIsEngineMenuOpen(false);
    setIsProjectMenuOpen(false);
    setIsComposerProjectMenuOpen(false);
  }, [cancelScheduledDeltaRaf, setActiveThreadId]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      branchNavEpochRef.current += 1;
      cancelScheduledDeltaRaf();
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
      setActiveThreadId(threadId);
      setBranchingMessageId(null);
      setValidationError(null);
      setPermissionBanner(null);
      setHighlightedTurnId(null);
    },
    [cancelScheduledDeltaRaf, setActiveThreadId],
  );

  const handleRenameThread = useCallback(
    async (threadId: string, title: string) => {
      const updated = await updateThreadMutation.mutateAsync({
        threadId,
        title,
      });
      const resolvedTitle = updated?.title ?? title;
      setLocalBranchedThreadsByScope((prev) => {
        const scoped = prev[pinnedStorageKey];
        if (!scoped) return prev;
        const nextScoped: Record<string, AiChatThread> = {};
        for (const [id, item] of Object.entries(scoped)) {
          if (id === threadId) {
            nextScoped[id] = { ...item, title: resolvedTitle };
          } else if (item.parentThreadId === threadId) {
            nextScoped[id] = { ...item, parentThreadTitle: resolvedTitle };
          } else {
            nextScoped[id] = item;
          }
        }
        return { ...prev, [pinnedStorageKey]: nextScoped };
      });
      setBranchNotice((prev) =>
        prev?.parentThreadId === threadId
          ? { ...prev, parentTitle: resolvedTitle }
          : prev,
      );
    },
    [pinnedStorageKey, updateThreadMutation],
  );

  const handleDeleteThread = useCallback(
    async (threadId: string) => {
      await deleteThreadMutation.mutateAsync({ threadId });
      setLocalTurnsByThread((prev) => {
        const next = { ...prev };
        delete next[threadId];
        return next;
      });
      setLocalBranchedThreadsByScope((prev) => {
        const scoped = prev[pinnedStorageKey];
        if (!scoped) return prev;
        const nextScoped: Record<string, AiChatThread> = {};
        for (const [id, item] of Object.entries(scoped)) {
          if (id === threadId) continue;
          nextScoped[id] =
            item.parentThreadId === threadId
              ? { ...item, parentThreadId: null, parentThreadTitle: null }
              : item;
        }
        return { ...prev, [pinnedStorageKey]: nextScoped };
      });
      setBranchNotice((prev) =>
        prev?.branchId === threadId
          ? null
          : prev?.parentThreadId === threadId
            ? { ...prev, parentThreadId: null, parentTitle: null }
            : prev,
      );
      if (organizationId && projectId) {
        setPinnedIdsByScope((prev) => {
          const current =
            prev[pinnedStorageKey] ??
            readPinnedThreadsFromStorage(pinnedStorageKey);
          if (!current.includes(threadId)) return prev;
          const next = current.filter((id) => id !== threadId);
          writePinnedThreadsToStorage(pinnedStorageKey, next);
          return { ...prev, [pinnedStorageKey]: next };
        });
      }
      if (activeThreadId === threadId) {
        cancelScheduledDeltaRaf();
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        setIsStreaming(false);
        setActiveThreadId(null);
      }
    },
    [
      activeThreadId,
      cancelScheduledDeltaRaf,
      deleteThreadMutation,
      organizationId,
      pinnedStorageKey,
      projectId,
      setActiveThreadId,
    ],
  );

  const handleStopStreaming = useCallback(() => {
    cancelScheduledDeltaRaf();
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  }, [cancelScheduledDeltaRaf]);

  const updateLocalTurn = useCallback(
    (
      threadId: string,
      turnId: string,
      updater: (turn: DisplayAiChatMessage) => DisplayAiChatMessage,
    ) => {
      setLocalTurnsByThread((prev) => {
        const list = prev[threadId] ?? [];
        return {
          ...prev,
          [threadId]: list.map((item) =>
            item.id === turnId ? updater(item) : item,
          ),
        };
      });
    },
    [],
  );

  const reconcileAfterInterruptedStream = useCallback(
    async (
      projectId: string,
      threadId: string,
      userMessageId: string,
      assistantMessageId: string,
    ) => {
      const messagesKey = aiChatKeys.messages(
        organizationId,
        projectId,
        threadId,
      );
      await Promise.allSettled([
        queryClient.invalidateQueries({
          queryKey: aiChatKeys.threads(organizationId, projectId),
        }),
        queryClient.invalidateQueries({ queryKey: messagesKey }),
      ]);

      if (typeof queryClient.getQueryData !== "function") return;
      const refreshed = queryClient.getQueryData<{
        pages?: readonly AiChatMessagePage[];
      }>(messagesKey);
      const messages = (refreshed?.pages ?? []).flatMap((page) => page.items);
      const persistedIds = new Set(messages.map((message) => message.id));
      const persistedAssistantReply = messages.some(
        (message) =>
          message.role === "assistant" &&
          message.replyToMessageId === userMessageId,
      );

      setLocalTurnsByThread((prev) => {
        const existing = prev[threadId];
        if (!existing?.length) return prev;
        const filtered = existing.filter((turn) => {
          if (
            turn.role === "user" &&
            turn.id === userMessageId &&
            persistedIds.has(userMessageId)
          ) {
            return false;
          }
          if (
            turn.role === "assistant" &&
            turn.id === assistantMessageId &&
            persistedAssistantReply
          ) {
            return false;
          }
          return true;
        });
        return filtered.length === existing.length
          ? prev
          : { ...prev, [threadId]: filtered };
      });
    },
    [organizationId, queryClient],
  );

  const sendQuestion = useCallback(
    async (rawQuery: string) => {
      if (!selectedProject || isStreaming || createThreadMutation.isPending) {
        return;
      }
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        setValidationError(t("queryEmptyError"));
        return;
      }
      if (rawQuery.length > AI_CHAT_MAX_QUERY_LENGTH) {
        setValidationError(
          t("queryTooLongError", { max: AI_CHAT_MAX_QUERY_LENGTH }),
        );
        return;
      }

      const requestProjectId = selectedProject.id;
      const controller = new AbortController();
      cancelScheduledDeltaRaf();
      abortControllerRef.current = controller;
      setIsStreaming(true);
      setValidationError(null);
      setPermissionBanner(null);
      composerControllerRef.current?.setValue("");

      try {
        let targetThreadId = activeThreadId;
        if (!targetThreadId) {
          try {
            const created = await createThreadMutation.mutateAsync({
              title: deriveThreadTitle(trimmed),
            });
            if (
              controller.signal.aborted ||
              abortControllerRef.current !== controller
            ) {
              return;
            }
            targetThreadId = created.id;
            setActiveThreadId(created.id);
          } catch (error) {
            if (
              controller.signal.aborted ||
              abortControllerRef.current !== controller ||
              isAbortError(error)
            ) {
              return;
            }
            composerControllerRef.current?.setValue(rawQuery);
            if (isProjectOrAuthAccessError(error)) {
              if (error.status === 401) {
                revalidateCurrentUserSession(queryClient);
              }
              setPermissionBanner(
                error.status === 401
                  ? t("sessionExpiredBody")
                  : t("permissionDeniedBody"),
              );
            } else {
              setValidationError(
                error instanceof Error
                  ? error.message
                  : t("streamFailedDefault"),
              );
            }
            return;
          }
        }

        const nowIso = new Date().toISOString();
        const tempUserTurnId = `local-user-${Date.now()}`;
        const tempAssistantTurnId = `local-assistant-${Date.now()}`;

        const optimisticUserTurn: DisplayAiChatMessage = {
          id: tempUserTurnId,
          role: "user",
          content: trimmed,
          status: "ok",
          citations: [],
          sessionCitations: [],
          retrievalSteps: [],
          createdAt: nowIso,
        };
        const optimisticAssistantTurn: DisplayAiChatMessage = {
          id: tempAssistantTurnId,
          role: "assistant",
          content: "",
          status: "ok",
          citations: [],
          sessionCitations: [],
          retrievalSteps: [],
          createdAt: nowIso,
          replyToMessageId: tempUserTurnId,
          isStreaming: true,
          activityStartedAt: Date.parse(nowIso),
          retryQuery: trimmed,
        };

        const currentServerIds = new Set(serverMessages.map((msg) => msg.id));
        setLocalTurnsByThread((prev) => {
          const retained = (prev[targetThreadId] ?? []).filter(
            (turn) =>
              turn.isStreaming ||
              turn.status !== "ok" ||
              !currentServerIds.has(turn.id),
          );
          return {
            ...prev,
            [targetThreadId]: [
              ...retained,
              optimisticUserTurn,
              optimisticAssistantTurn,
            ],
          };
        });

        let activeUserTurnId = tempUserTurnId;
        let activeAssistantTurnId = tempAssistantTurnId;
        let collectedSteps: AiChatRetrievalStep[] = [];
        let pendingDeltaText = "";
        let localDeltaRafId: number | null = null;
        let latestTelemetry: AiChatClientStreamTelemetry | undefined;

        const discardPendingDelta = () => {
          if (localDeltaRafId !== null && typeof window !== "undefined") {
            window.cancelAnimationFrame(localDeltaRafId);
            if (deltaRafIdRef.current === localDeltaRafId) {
              deltaRafIdRef.current = null;
            }
            localDeltaRafId = null;
          }
          pendingDeltaText = "";
        };

        const flushPendingDelta = () => {
          if (localDeltaRafId !== null && typeof window !== "undefined") {
            window.cancelAnimationFrame(localDeltaRafId);
            if (deltaRafIdRef.current === localDeltaRafId) {
              deltaRafIdRef.current = null;
            }
            localDeltaRafId = null;
          }
          if (!pendingDeltaText) return;
          const chunk = pendingDeltaText;
          pendingDeltaText = "";
          updateLocalTurn(targetThreadId, activeAssistantTurnId, (turn) => ({
            ...turn,
            content: `${turn.content}${chunk}`,
          }));
        };

        const enqueueDelta = (text: string) => {
          if (!text) return;
          pendingDeltaText += text;
          if (localDeltaRafId !== null) return;
          if (
            typeof window === "undefined" ||
            typeof window.requestAnimationFrame !== "function"
          ) {
            flushPendingDelta();
            return;
          }
          localDeltaRafId = window.requestAnimationFrame(() => {
            if (deltaRafIdRef.current === localDeltaRafId) {
              deltaRafIdRef.current = null;
            }
            localDeltaRafId = null;
            if (
              controller.signal.aborted ||
              abortControllerRef.current !== controller
            ) {
              pendingDeltaText = "";
              return;
            }
            flushPendingDelta();
          });
          deltaRafIdRef.current = localDeltaRafId;
        };

        try {
          await streamAiChatAsk({
            projectId: requestProjectId,
            threadId: targetThreadId,
            query: trimmed,
            signal: controller.signal,
            onTelemetry: (telemetry) => {
              latestTelemetry = telemetry;
            },
            onEvent: (event) => {
              if (event.event === "started") {
                const realUserMessageId = event.data.userMessageId;
                if (realUserMessageId) {
                  updateLocalTurn(targetThreadId, activeUserTurnId, (turn) => ({
                    ...turn,
                    id: realUserMessageId,
                  }));
                  activeUserTurnId = realUserMessageId;
                  updateLocalTurn(
                    targetThreadId,
                    activeAssistantTurnId,
                    (turn) => ({
                      ...turn,
                      replyToMessageId: realUserMessageId,
                    }),
                  );
                }
                return;
              }

              if (event.event === "progress") {
                updateLocalTurn(
                  targetThreadId,
                  activeAssistantTurnId,
                  (turn) => ({
                    ...turn,
                    liveProgressPhase: event.data.phase,
                    liveProgressElapsedMs: event.data.elapsedMs,
                  }),
                );
                return;
              }

              if (event.event === "step") {
                collectedSteps = upsertRetrievalStep(
                  collectedSteps,
                  event.data,
                );
                const snapshot = collectedSteps;
                updateLocalTurn(
                  targetThreadId,
                  activeAssistantTurnId,
                  (turn) => ({
                    ...turn,
                    retrievalSteps: snapshot,
                  }),
                );
                return;
              }

              if (event.event === "thought") {
                collectedSteps = appendStepThought(
                  collectedSteps,
                  event.data.stepId,
                  event.data.text,
                );
                const snapshot = collectedSteps;
                updateLocalTurn(
                  targetThreadId,
                  activeAssistantTurnId,
                  (turn) => ({
                    ...turn,
                    retrievalSteps: snapshot,
                  }),
                );
                return;
              }

              if (event.event === "delta") {
                enqueueDelta(event.data.text);
                return;
              }

              if (event.event === "completed") {
                const isSecurityRevoked =
                  Boolean(event.data.revokedBySecurityGuard) ||
                  event.data.noAnswerReason === "source_revoked_in_flight" ||
                  event.data.noAnswerReason ===
                    "membership_revoked_in_flight" ||
                  event.data.noAnswerReason ===
                    "source_authorization_unavailable";
                if (isSecurityRevoked) {
                  discardPendingDelta();
                } else {
                  flushPendingDelta();
                }
                const finalId = event.data.messageId || activeAssistantTurnId;
                const finishedAt = Date.now();
                const resolvedSteps =
                  event.data.retrievalSteps.length > 0
                    ? event.data.retrievalSteps
                    : settleRunningSteps(
                        collectedSteps,
                        isSecurityRevoked ? "failed" : "completed",
                      );
                setActivityTimingsByMessageId((prev) => ({
                  ...prev,
                  [finalId]: {
                    activityStartedAt: Date.parse(nowIso),
                    activityFinishedAt: finishedAt,
                  },
                }));
                setAnswerStatusByMessageId((prev) => ({
                  ...prev,
                  [finalId]: isSecurityRevoked
                    ? "no_answer"
                    : event.data.answerStatus,
                }));
                setAnswerMetaByMessageId((prev) => ({
                  ...prev,
                  [finalId]: {
                    answerDisposition: isSecurityRevoked
                      ? "pure_abstention"
                      : event.data.answerDisposition,
                    noAnswerReason:
                      event.data.noAnswerReason ??
                      (isSecurityRevoked
                        ? "source_revoked_in_flight"
                        : undefined),
                    abstentionExplanation: isSecurityRevoked
                      ? undefined
                      : event.data.abstentionExplanation,
                    ...(isSecurityRevoked
                      ? { revokedBySecurityGuard: true }
                      : {}),
                    ...(latestTelemetry
                      ? { streamTelemetry: latestTelemetry }
                      : {}),
                  },
                }));
                if (resolvedSteps.length > 0) {
                  setRetrievalStepsByMessageId((prev) => ({
                    ...prev,
                    [finalId]: resolvedSteps,
                  }));
                }
                if (
                  event.data.noAnswerReason === "membership_revoked_in_flight"
                ) {
                  setPermissionBanner(t("permissionDeniedBody"));
                }
                updateLocalTurn(
                  targetThreadId,
                  activeAssistantTurnId,
                  (turn) => ({
                    ...turn,
                    id: finalId,
                    content: isSecurityRevoked
                      ? ""
                      : event.data.content || turn.content,
                    status: "ok",
                    isStreaming: false,
                    liveProgressPhase: undefined,
                    activityFinishedAt: finishedAt,
                    answerStatus: isSecurityRevoked
                      ? "no_answer"
                      : event.data.answerStatus,
                    answerDisposition: isSecurityRevoked
                      ? "pure_abstention"
                      : event.data.answerDisposition,
                    noAnswerReason:
                      event.data.noAnswerReason ??
                      (isSecurityRevoked
                        ? "source_revoked_in_flight"
                        : undefined),
                    abstentionExplanation: isSecurityRevoked
                      ? undefined
                      : event.data.abstentionExplanation,
                    ...(isSecurityRevoked
                      ? { revokedBySecurityGuard: true }
                      : {}),
                    ...(latestTelemetry
                      ? { streamTelemetry: latestTelemetry }
                      : {}),
                    ...(event.data.replyToMessageId
                      ? { replyToMessageId: event.data.replyToMessageId }
                      : {}),
                    citations: isSecurityRevoked ? [] : event.data.citations,
                    sessionCitations: isSecurityRevoked
                      ? []
                      : event.data.sessionCitations,
                    retrievalSteps:
                      resolvedSteps.length > 0
                        ? resolvedSteps
                        : settleRunningSteps(
                            turn.retrievalSteps,
                            isSecurityRevoked ? "failed" : "completed",
                          ),
                  }),
                );
                if (!isSecurityRevoked) {
                  window.dispatchEvent(
                    new CustomEvent("continuum:ai-chat-completed", {
                      detail: {
                        projectId: requestProjectId,
                        threadId: targetThreadId,
                        messageId: finalId,
                      },
                    }),
                  );
                }
                activeAssistantTurnId = finalId;
                return;
              }

              if (event.event === "failed") {
                const isSecurityRevokedFailure =
                  Boolean(event.data.revokedBySecurityGuard) ||
                  event.data.code === "SOURCE_REVOKED_IN_FLIGHT" ||
                  event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT";
                if (isSecurityRevokedFailure) {
                  discardPendingDelta();
                } else {
                  flushPendingDelta();
                }
                const failedId = event.data.messageId || activeAssistantTurnId;
                if (event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT") {
                  setPermissionBanner(t("permissionDeniedBody"));
                }
                updateLocalTurn(
                  targetThreadId,
                  activeAssistantTurnId,
                  (turn) => ({
                    ...turn,
                    id: failedId,
                    ...(isSecurityRevokedFailure
                      ? {
                          content: "",
                          citations: [],
                          sessionCitations: [],
                          answerStatus: "no_answer" as const,
                          answerDisposition: "pure_abstention" as const,
                          noAnswerReason:
                            event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT"
                              ? "membership_revoked_in_flight"
                              : "source_revoked_in_flight",
                          abstentionExplanation: undefined,
                          revokedBySecurityGuard: true,
                        }
                      : {}),
                    status: "failed",
                    isStreaming: false,
                    liveProgressPhase: undefined,
                    activityFinishedAt: Date.now(),
                    ...(latestTelemetry
                      ? { streamTelemetry: latestTelemetry }
                      : {}),
                    retrievalSteps: settleRunningSteps(
                      turn.retrievalSteps,
                      "failed",
                    ),
                    errorCode: event.data.code,
                    errorMessage:
                      event.data.message || t("streamFailedDefault"),
                  }),
                );
                activeAssistantTurnId = failedId;
              }
            },
          });
          flushPendingDelta();

          const messagesKey = aiChatKeys.messages(
            organizationId,
            requestProjectId,
            targetThreadId,
          );
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: aiChatKeys.threads(organizationId, requestProjectId),
            }),
            queryClient.invalidateQueries({
              queryKey: messagesKey,
            }),
          ]);

          if (typeof queryClient.getQueryData === "function") {
            const refreshed = queryClient.getQueryData<{
              pages?: readonly AiChatMessagePage[];
            }>(messagesKey);
            const refreshedIds = new Set<string>();
            for (const page of refreshed?.pages ?? []) {
              for (const item of page.items) {
                refreshedIds.add(item.id);
              }
            }
            if (refreshedIds.size > 0) {
              setLocalTurnsByThread((prev) => {
                const existing = prev[targetThreadId];
                if (!existing || existing.length === 0) return prev;
                const filtered = existing.filter(
                  (turn) =>
                    turn.isStreaming ||
                    turn.status !== "ok" ||
                    !refreshedIds.has(turn.id),
                );
                if (filtered.length === existing.length) return prev;
                return { ...prev, [targetThreadId]: filtered };
              });
            }
          }
        } catch (error) {
          flushPendingDelta();
          if (isAbortError(error) || controller.signal.aborted) {
            updateLocalTurn(targetThreadId, activeAssistantTurnId, (turn) => ({
              ...turn,
              status: "cancelled",
              isStreaming: false,
              liveProgressPhase: undefined,
              activityFinishedAt: Date.now(),
              ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
            }));
          } else if (isProjectOrAuthAccessError(error)) {
            if (error.status === 401) {
              revalidateCurrentUserSession(queryClient);
            }
            setPermissionBanner(
              error.status === 401
                ? t("sessionExpiredBody")
                : t("permissionDeniedBody"),
            );
            updateLocalTurn(targetThreadId, activeAssistantTurnId, (turn) => ({
              ...turn,
              status: "failed",
              isStreaming: false,
              activityFinishedAt: Date.now(),
              retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
              errorCode: error.code,
              errorMessage:
                error instanceof ApiError
                  ? error.message
                  : t("permissionDeniedBody"),
            }));
          } else {
            if (error instanceof ApiError && error.status >= 500) {
              void reconcileAfterInterruptedStream(
                requestProjectId,
                targetThreadId,
                activeUserTurnId,
                activeAssistantTurnId,
              );
            }
            updateLocalTurn(targetThreadId, activeAssistantTurnId, (turn) => ({
              ...turn,
              status: "failed",
              isStreaming: false,
              activityFinishedAt: Date.now(),
              retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
              errorCode: error instanceof ApiError ? error.code : undefined,
              errorMessage:
                error instanceof Error
                  ? error.message
                  : t("streamFailedDefault"),
            }));
          }
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsStreaming(false);
        }
      }
    },
    [
      activeThreadId,
      cancelScheduledDeltaRaf,
      createThreadMutation,
      isStreaming,
      organizationId,
      queryClient,
      reconcileAfterInterruptedStream,
      selectedProject,
      serverMessages,
      setActiveThreadId,
      t,
      updateLocalTurn,
    ],
  );

  const regenerateAnswer = useCallback(
    async (
      targetMessage: DisplayAiChatMessage,
      questionMessage?: DisplayAiChatMessage,
    ) => {
      if (
        !selectedProject ||
        !activeThreadId ||
        isStreaming ||
        !isPersistedMessageId(targetMessage.id)
      ) {
        return;
      }

      const requestProjectId = selectedProject.id;
      const targetThreadId = activeThreadId;
      const controller = new AbortController();
      cancelScheduledDeltaRaf();
      abortControllerRef.current = controller;
      setIsStreaming(true);
      setValidationError(null);
      setPermissionBanner(null);

      const nowIso = new Date().toISOString();
      const tempRegenId = `local-assistant-regen-${Date.now()}`;
      const optimisticRegenTurn: DisplayAiChatMessage = {
        id: tempRegenId,
        role: "assistant",
        content: "",
        status: "ok",
        citations: [],
        sessionCitations: [],
        retrievalSteps: [],
        createdAt: nowIso,
        ...((targetMessage.replyToMessageId ?? questionMessage?.id)
          ? {
              replyToMessageId:
                targetMessage.replyToMessageId ?? questionMessage?.id,
            }
          : {}),
        regeneratedFromMessageId: targetMessage.id,
        isStreaming: true,
        activityStartedAt: Date.parse(nowIso),
      };

      const currentServerIds = new Set(serverMessages.map((msg) => msg.id));
      setLocalTurnsByThread((prev) => {
        const retained = (prev[targetThreadId] ?? []).filter(
          (turn) =>
            turn.isStreaming ||
            turn.status !== "ok" ||
            !currentServerIds.has(turn.id),
        );
        return {
          ...prev,
          [targetThreadId]: [...retained, optimisticRegenTurn],
        };
      });

      let activeRegenTurnId = tempRegenId;
      let collectedSteps: AiChatRetrievalStep[] = [];
      let pendingDeltaText = "";
      let localDeltaRafId: number | null = null;
      let latestTelemetry: AiChatClientStreamTelemetry | undefined;

      const discardPendingDelta = () => {
        if (localDeltaRafId !== null && typeof window !== "undefined") {
          window.cancelAnimationFrame(localDeltaRafId);
          if (deltaRafIdRef.current === localDeltaRafId) {
            deltaRafIdRef.current = null;
          }
          localDeltaRafId = null;
        }
        pendingDeltaText = "";
      };

      const flushPendingDelta = () => {
        if (localDeltaRafId !== null && typeof window !== "undefined") {
          window.cancelAnimationFrame(localDeltaRafId);
          if (deltaRafIdRef.current === localDeltaRafId) {
            deltaRafIdRef.current = null;
          }
          localDeltaRafId = null;
        }
        if (!pendingDeltaText) return;
        const chunk = pendingDeltaText;
        pendingDeltaText = "";
        updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
          ...turn,
          content: `${turn.content}${chunk}`,
        }));
      };

      const enqueueDelta = (text: string) => {
        if (!text) return;
        pendingDeltaText += text;
        if (localDeltaRafId !== null) return;
        if (
          typeof window === "undefined" ||
          typeof window.requestAnimationFrame !== "function"
        ) {
          flushPendingDelta();
          return;
        }
        localDeltaRafId = window.requestAnimationFrame(() => {
          if (deltaRafIdRef.current === localDeltaRafId) {
            deltaRafIdRef.current = null;
          }
          localDeltaRafId = null;
          if (
            controller.signal.aborted ||
            abortControllerRef.current !== controller
          ) {
            pendingDeltaText = "";
            return;
          }
          flushPendingDelta();
        });
        deltaRafIdRef.current = localDeltaRafId;
      };

      try {
        await streamAiChatRegenerate({
          projectId: requestProjectId,
          threadId: targetThreadId,
          messageId: targetMessage.id,
          signal: controller.signal,
          onTelemetry: (telemetry) => {
            latestTelemetry = telemetry;
          },
          onEvent: (event) => {
            if (event.event === "started") {
              if (event.data.userMessageId) {
                updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
                  ...turn,
                  replyToMessageId: event.data.userMessageId,
                }));
              }
              return;
            }

            if (event.event === "progress") {
              updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
                ...turn,
                liveProgressPhase: event.data.phase,
                liveProgressElapsedMs: event.data.elapsedMs,
              }));
              return;
            }

            if (event.event === "step") {
              collectedSteps = upsertRetrievalStep(collectedSteps, event.data);
              const snapshot = collectedSteps;
              updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
                ...turn,
                retrievalSteps: snapshot,
              }));
              return;
            }

            if (event.event === "thought") {
              collectedSteps = appendStepThought(
                collectedSteps,
                event.data.stepId,
                event.data.text,
              );
              const snapshot = collectedSteps;
              updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
                ...turn,
                retrievalSteps: snapshot,
              }));
              return;
            }

            if (event.event === "delta") {
              enqueueDelta(event.data.text);
              return;
            }

            if (event.event === "completed") {
              const isSecurityRevoked =
                Boolean(event.data.revokedBySecurityGuard) ||
                event.data.noAnswerReason === "source_revoked_in_flight" ||
                event.data.noAnswerReason === "membership_revoked_in_flight" ||
                event.data.noAnswerReason ===
                  "source_authorization_unavailable";
              if (isSecurityRevoked) {
                discardPendingDelta();
              } else {
                flushPendingDelta();
              }
              const finalId = event.data.messageId || activeRegenTurnId;
              const finishedAt = Date.now();
              const resolvedSteps =
                event.data.retrievalSteps.length > 0
                  ? event.data.retrievalSteps
                  : settleRunningSteps(
                      collectedSteps,
                      isSecurityRevoked ? "failed" : "completed",
                    );
              setActivityTimingsByMessageId((prev) => ({
                ...prev,
                [finalId]: {
                  activityStartedAt: Date.parse(nowIso),
                  activityFinishedAt: finishedAt,
                },
              }));
              setAnswerStatusByMessageId((prev) => ({
                ...prev,
                [finalId]: isSecurityRevoked
                  ? "no_answer"
                  : event.data.answerStatus,
              }));
              setAnswerMetaByMessageId((prev) => ({
                ...prev,
                [finalId]: {
                  answerDisposition: isSecurityRevoked
                    ? "pure_abstention"
                    : event.data.answerDisposition,
                  noAnswerReason:
                    event.data.noAnswerReason ??
                    (isSecurityRevoked
                      ? "source_revoked_in_flight"
                      : undefined),
                  abstentionExplanation: isSecurityRevoked
                    ? undefined
                    : event.data.abstentionExplanation,
                  ...(isSecurityRevoked
                    ? { revokedBySecurityGuard: true }
                    : {}),
                  ...(latestTelemetry
                    ? { streamTelemetry: latestTelemetry }
                    : {}),
                },
              }));
              if (resolvedSteps.length > 0) {
                setRetrievalStepsByMessageId((prev) => ({
                  ...prev,
                  [finalId]: resolvedSteps,
                }));
              }
              if (
                event.data.noAnswerReason === "membership_revoked_in_flight"
              ) {
                setPermissionBanner(t("permissionDeniedBody"));
              }
              updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
                ...turn,
                id: finalId,
                content: isSecurityRevoked
                  ? ""
                  : event.data.content || turn.content,
                status: "ok",
                isStreaming: false,
                liveProgressPhase: undefined,
                activityFinishedAt: finishedAt,
                answerStatus: isSecurityRevoked
                  ? "no_answer"
                  : event.data.answerStatus,
                answerDisposition: isSecurityRevoked
                  ? "pure_abstention"
                  : event.data.answerDisposition,
                noAnswerReason:
                  event.data.noAnswerReason ??
                  (isSecurityRevoked ? "source_revoked_in_flight" : undefined),
                abstentionExplanation: isSecurityRevoked
                  ? undefined
                  : event.data.abstentionExplanation,
                ...(isSecurityRevoked ? { revokedBySecurityGuard: true } : {}),
                ...(latestTelemetry
                  ? { streamTelemetry: latestTelemetry }
                  : {}),
                citations: isSecurityRevoked ? [] : event.data.citations,
                sessionCitations: isSecurityRevoked
                  ? []
                  : event.data.sessionCitations,
                retrievalSteps:
                  resolvedSteps.length > 0
                    ? resolvedSteps
                    : settleRunningSteps(
                        turn.retrievalSteps,
                        isSecurityRevoked ? "failed" : "completed",
                      ),
                ...(event.data.replyToMessageId
                  ? { replyToMessageId: event.data.replyToMessageId }
                  : {}),
                ...(event.data.regeneratedFromMessageId
                  ? {
                      regeneratedFromMessageId:
                        event.data.regeneratedFromMessageId,
                    }
                  : {}),
              }));
              activeRegenTurnId = finalId;
              return;
            }

            if (event.event === "failed") {
              const isSecurityRevokedFailure =
                Boolean(event.data.revokedBySecurityGuard) ||
                event.data.code === "SOURCE_REVOKED_IN_FLIGHT" ||
                event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT";
              if (isSecurityRevokedFailure) {
                discardPendingDelta();
              } else {
                flushPendingDelta();
              }
              const failedId = event.data.messageId || activeRegenTurnId;
              if (event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT") {
                setPermissionBanner(t("permissionDeniedBody"));
              }
              updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
                ...turn,
                id: failedId,
                ...(isSecurityRevokedFailure
                  ? {
                      content: "",
                      citations: [],
                      sessionCitations: [],
                      answerStatus: "no_answer" as const,
                      answerDisposition: "pure_abstention" as const,
                      noAnswerReason:
                        event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT"
                          ? "membership_revoked_in_flight"
                          : "source_revoked_in_flight",
                      abstentionExplanation: undefined,
                      revokedBySecurityGuard: true,
                    }
                  : {}),
                status: "failed",
                isStreaming: false,
                liveProgressPhase: undefined,
                activityFinishedAt: Date.now(),
                ...(latestTelemetry
                  ? { streamTelemetry: latestTelemetry }
                  : {}),
                retrievalSteps: settleRunningSteps(
                  turn.retrievalSteps,
                  "failed",
                ),
                errorCode: event.data.code,
                errorMessage: event.data.message || t("streamFailedDefault"),
                ...(event.data.replyToMessageId
                  ? { replyToMessageId: event.data.replyToMessageId }
                  : {}),
                ...(event.data.regeneratedFromMessageId
                  ? {
                      regeneratedFromMessageId:
                        event.data.regeneratedFromMessageId,
                    }
                  : {}),
              }));
              activeRegenTurnId = failedId;
            }
          },
        });
        flushPendingDelta();

        const messagesKey = aiChatKeys.messages(
          organizationId,
          requestProjectId,
          targetThreadId,
        );
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: aiChatKeys.threads(organizationId, requestProjectId),
          }),
          queryClient.invalidateQueries({
            queryKey: messagesKey,
          }),
        ]);

        if (typeof queryClient.getQueryData === "function") {
          const refreshed = queryClient.getQueryData<{
            pages?: readonly AiChatMessagePage[];
          }>(messagesKey);
          const refreshedIds = new Set<string>();
          for (const page of refreshed?.pages ?? []) {
            for (const item of page.items) {
              refreshedIds.add(item.id);
            }
          }
          if (refreshedIds.size > 0) {
            setLocalTurnsByThread((prev) => {
              const existing = prev[targetThreadId];
              if (!existing || existing.length === 0) return prev;
              const filtered = existing.filter(
                (turn) =>
                  turn.isStreaming ||
                  turn.status !== "ok" ||
                  !refreshedIds.has(turn.id),
              );
              if (filtered.length === existing.length) return prev;
              return { ...prev, [targetThreadId]: filtered };
            });
          }
        }
      } catch (error) {
        flushPendingDelta();
        if (error instanceof ApiError && error.status === 409) {
          setLocalTurnsByThread((prev) => ({
            ...prev,
            [targetThreadId]: (prev[targetThreadId] ?? []).filter(
              (turn) => turn.id !== activeRegenTurnId,
            ),
          }));
          setValidationError(t("regenerateConflictError"));
        } else if (isAbortError(error) || controller.signal.aborted) {
          updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
            ...turn,
            status: "cancelled",
            isStreaming: false,
            liveProgressPhase: undefined,
            activityFinishedAt: Date.now(),
            ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
          }));
        } else if (isProjectOrAuthAccessError(error)) {
          if (error.status === 401) {
            revalidateCurrentUserSession(queryClient);
          }
          setPermissionBanner(
            error.status === 401
              ? t("sessionExpiredBody")
              : t("permissionDeniedBody"),
          );
          updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
            ...turn,
            status: "failed",
            isStreaming: false,
            activityFinishedAt: Date.now(),
            retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
            errorCode: error.code,
            errorMessage:
              error instanceof ApiError
                ? error.message
                : t("permissionDeniedBody"),
          }));
        } else {
          const replyToMessageId =
            targetMessage.replyToMessageId ?? questionMessage?.id;
          if (
            error instanceof ApiError &&
            error.status >= 500 &&
            replyToMessageId
          ) {
            void reconcileAfterInterruptedStream(
              requestProjectId,
              targetThreadId,
              replyToMessageId,
              activeRegenTurnId,
            );
          }
          updateLocalTurn(targetThreadId, activeRegenTurnId, (turn) => ({
            ...turn,
            status: "failed",
            isStreaming: false,
            activityFinishedAt: Date.now(),
            retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
            errorCode: error instanceof ApiError ? error.code : undefined,
            errorMessage:
              error instanceof Error ? error.message : t("streamFailedDefault"),
          }));
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsStreaming(false);
        }
      }
    },
    [
      activeThreadId,
      cancelScheduledDeltaRaf,
      isStreaming,
      organizationId,
      queryClient,
      reconcileAfterInterruptedStream,
      selectedProject,
      serverMessages,
      t,
      updateLocalTurn,
    ],
  );

  const handleBranchFromMessage = useCallback(
    async (targetMessage: DisplayAiChatMessage) => {
      if (
        !selectedProject ||
        !activeThreadId ||
        isStreaming ||
        branchThreadMutation.isPending ||
        !isPersistedMessageId(targetMessage.id)
      ) {
        return;
      }

      const requestEpoch = branchNavEpochRef.current;
      const requestScopeKey = pinnedStorageKey;
      setBranchingMessageId(targetMessage.id);
      setValidationError(null);
      setPermissionBanner(null);

      try {
        const createdBranch = await branchThreadMutation.mutateAsync({
          threadId: activeThreadId,
          messageId: targetMessage.id,
        });
        setLocalBranchedThreadsByScope((prev) => ({
          ...prev,
          [requestScopeKey]: {
            ...(prev[requestScopeKey] ?? {}),
            [createdBranch.id]: createdBranch,
          },
        }));
        if (branchNavEpochRef.current !== requestEpoch) {
          return;
        }
        setActiveThreadId(createdBranch.id);
        setHighlightedTurnId(null);
        setIsMobileSidebarOpen(false);
        setBranchNotice({
          branchId: createdBranch.id,
          parentThreadId: createdBranch.parentThreadId ?? null,
          parentTitle: createdBranch.parentThreadTitle ?? null,
        });
        if (typeof window !== "undefined") {
          window.requestAnimationFrame(() => {
            composerControllerRef.current?.focus();
          });
        }
      } catch (error) {
        if (branchNavEpochRef.current !== requestEpoch) {
          return;
        }
        if (isProjectOrAuthAccessError(error)) {
          if (error.status === 401) {
            revalidateCurrentUserSession(queryClient);
          }
          setPermissionBanner(
            error.status === 401
              ? t("sessionExpiredBody")
              : t("permissionDeniedBody"),
          );
        } else {
          setValidationError(
            error instanceof ApiError ? error.message : t("branchErrorDefault"),
          );
        }
      } finally {
        setBranchingMessageId((prev) =>
          prev === targetMessage.id ? null : prev,
        );
      }
    },
    [
      activeThreadId,
      branchThreadMutation,
      isStreaming,
      pinnedStorageKey,
      queryClient,
      selectedProject,
      setActiveThreadId,
      t,
    ],
  );

  const handleJumpToTurn = useCallback(
    (turnId: string, fallback: AiChatSessionCitation) => {
      const targetEl =
        typeof document !== "undefined"
          ? document.getElementById(`ai-chat-turn-${turnId}`)
          : null;
      if (targetEl) {
        const container = targetEl.closest<HTMLElement>(
          "[data-ai-chat-scroll-region]",
        );
        if (container) {
          container.scrollTo({
            top:
              container.scrollTop +
              targetEl.getBoundingClientRect().top -
              container.getBoundingClientRect().top -
              (container.clientHeight - targetEl.clientHeight) / 2,
            behavior: "smooth",
          });
        }
        setHighlightedTurnId(turnId);
        window.setTimeout(() => {
          setHighlightedTurnId((prev) => (prev === turnId ? null : prev));
        }, 2600);
      } else {
        setInspectedEvidence({ kind: "session", sessionCitation: fallback });
      }
    },
    [],
  );

  const handleClearValidationError = useCallback(() => {
    setValidationError(null);
  }, []);

  const handleSubmitQuery = useCallback(
    (query: string) => {
      void sendQuestion(query);
    },
    [sendQuestion],
  );

  const handleComposerProjectMenuOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        setIsProjectMenuOpen(false);
        setIsEngineMenuOpen(false);
      }
      setIsComposerProjectMenuOpen(nextOpen);
    },
    [],
  );

  const handleOpenSources = useCallback(() => {
    setIsMindMapOpen(false);
    setIsSourcesOpen(true);
    if (typeof window !== "undefined" && window.innerWidth < 1536) {
      setIsDesktopSidebarOpen(false);
    }
  }, []);

  const handleLoadOlderMessages = useCallback(() => {
    void messagesQuery.fetchNextPage();
  }, [messagesQuery]);

  const handleRetryMessages = useCallback(() => {
    void messagesQuery.refetch();
  }, [messagesQuery]);

  const handleRegenerateMessageCallback = useCallback(
    (msg: DisplayAiChatMessage, qMsg?: DisplayAiChatMessage) => {
      void regenerateAnswer(msg, qMsg);
    },
    [regenerateAnswer],
  );

  const handleBranchFromMessageCallback = useCallback(
    (msg: DisplayAiChatMessage) => {
      void handleBranchFromMessage(msg);
    },
    [handleBranchFromMessage],
  );

  const handleSaveAnswerToTaskNoteCallback = useCallback(
    (message: AiChatMessage, questionText: string, threadId: string) => {
      if (!selectedProject || selectedProject.id === AI_CHAT_ALL_PROJECTS_ID) {
        return;
      }
      setTaskNoteSaveTarget({
        projectId: selectedProject.id,
        threadId,
        message,
        questionText,
      });
    },
    [selectedProject],
  );

  const handleSelectParentThreadCallback = useCallback(
    (parentId: string) => {
      setBranchNotice(null);
      handleSelectThread(parentId);
    },
    [handleSelectThread],
  );

  const resolvedInspectedEvidence = useMemo<InspectedEvidence | null>(() => {
    if (!inspectedEvidence) return null;
    const authorizedMessages = displayedMessages.filter(
      (msg) => !msg.revokedBySecurityGuard,
    );
    if (inspectedEvidence.kind === "document") {
      const target = inspectedEvidence.citation;
      for (const msg of authorizedMessages) {
        const liveCitation = msg.citations.find(
          (cit) =>
            cit.documentId === target.documentId &&
            cit.number === target.number &&
            (cit.sourceId ?? "") === (target.sourceId ?? "") &&
            (cit.versionNo ?? null) === (target.versionNo ?? null),
        );
        if (liveCitation) {
          const liveRelated = inspectedEvidence.relatedCitations
            ?.map((rel) =>
              msg.citations.find(
                (cit) =>
                  cit.documentId === rel.documentId &&
                  cit.number === rel.number &&
                  (cit.sourceId ?? "") === (rel.sourceId ?? ""),
              ),
            )
            .filter((cit): cit is NonNullable<typeof cit> => Boolean(cit));
          return {
            ...inspectedEvidence,
            citation: liveCitation,
            ...(liveRelated ? { relatedCitations: liveRelated } : {}),
          };
        }
      }
      return null;
    }
    const targetSession = inspectedEvidence.sessionCitation;
    for (const msg of authorizedMessages) {
      const liveSession = msg.sessionCitations.find(
        (sc) =>
          sc.ref === targetSession.ref &&
          (sc.groupId ?? null) === (targetSession.groupId ?? null),
      );
      if (liveSession) {
        return { kind: "session", sessionCitation: liveSession };
      }
    }
    return null;
  }, [displayedMessages, inspectedEvidence]);

  useEffect(() => {
    if (inspectedEvidence !== null && resolvedInspectedEvidence === null) {
      setInspectedEvidence(null);
    }
  }, [inspectedEvidence, resolvedInspectedEvidence]);

  useEffect(() => {
    setInspectedEvidence(null);
    setTaskNoteSaveTarget(null);
  }, [activeThreadId, projectId]);

  useEffect(() => {
    if (!taskNoteSaveTarget) return;
    const liveMsg = displayedMessages.find(
      (msg) => msg.id === taskNoteSaveTarget.message.id,
    );
    if (!liveMsg || liveMsg.revokedBySecurityGuard) {
      setTaskNoteSaveTarget(null);
    }
  }, [displayedMessages, taskNoteSaveTarget]);

  const handleInspectEvidenceCallback = useCallback(
    (evidence: InspectedEvidence) => {
      setInspectedEvidence(evidence);
    },
    [],
  );

  // 1. Initial workspace loading
  if (
    currentUserQuery.isLoading ||
    (Boolean(organizationId) && activeProjectsQuery.isLoading)
  ) {
    return <WorkspaceLoadingSkeleton label={t("loadingWorkspace")} />;
  }

  // 2. Projects query failed
  if (activeProjectsQuery.isError && projects.length === 0) {
    return (
      <div
        data-testid="ai-chat-workspace"
        className="flex h-full min-h-0 flex-1 items-center justify-center bg-white p-6 dark:bg-gpt-canvas"
      >
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-error-200 bg-error-50 p-6 text-center dark:border-error-800/60 dark:bg-error-500/10"
        >
          <div className="mx-auto mb-3 inline-flex size-11 items-center justify-center rounded-full bg-error-100 text-error-600 dark:bg-error-500/20 dark:text-error-300">
            <AlertIcon aria-hidden="true" className="size-5" />
          </div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            {t("projectsLoadErrorTitle")}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
            {t("projectsLoadErrorBody")}
          </p>
          <button
            type="button"
            onClick={() => void activeProjectsQuery.refetch?.()}
            className="mt-4 inline-flex items-center rounded-full bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600"
          >
            {t("retryAction")}
          </button>
        </div>
      </div>
    );
  }

  // 3. Zero active projects guided empty state
  if (!selectedProject) {
    return (
      <div
        data-testid="ai-chat-workspace"
        className="flex h-full min-h-0 flex-1 items-center justify-center bg-white p-6 dark:bg-gpt-canvas"
      >
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-gray-50/80 p-8 text-center dark:border-white/10 dark:bg-gpt-sidebar">
          <div className="mx-auto mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-600 dark:text-brand-300">
            <PlatformProjectsIcon aria-hidden="true" className="size-6" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {t("emptyProjectsTitle")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
            {t("emptyProjectsDescription")}
          </p>
          <Link
            href="/projects"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-brand-600"
          >
            <span>{t("openProjectsCta")}</span>
            <ArrowRightIcon aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  const accessBannerMessage =
    permissionBanner ??
    (queryAccessError
      ? queryAccessError.status === 401
        ? t("sessionExpiredBody")
        : t("permissionDeniedBody")
      : null);

  const isHeroStage = activeThreadId === null && displayedMessages.length === 0;

  const quickPromptChips = [
    { label: t("chatChip1Label"), prompt: t("chatChip1Prompt") },
    { label: t("chatChip2Label"), prompt: t("chatChip2Prompt") },
    { label: t("chatChip3Label"), prompt: t("chatChip3Prompt") },
  ];

  return (
    <div
      data-testid="ai-chat-workspace"
      className="relative flex h-full min-h-0 flex-1 overflow-hidden bg-white text-gray-900 dark:bg-gpt-canvas dark:text-gray-100"
    >
      <AiChatSidebar
        projectId={selectedProject.id}
        projectCode={selectedProject.code}
        projectName={selectedProject.name}
        threads={effectiveThreads}
        pinnedThreadIds={pinnedThreadIds}
        activeThreadId={activeThreadId}
        isLoading={threadsQuery.isLoading}
        isError={threadsQuery.isError && !queryAccessError}
        isDesktopOpen={isDesktopSidebarOpen}
        isMobileOpen={isMobileSidebarOpen}
        isCreatingThread={createThreadMutation.isPending}
        onStartNewChat={handleStartNewChat}
        onSelectThread={handleSelectThread}
        onTogglePinThread={handleTogglePinThread}
        onRenameThread={handleRenameThread}
        onDeleteThread={handleDeleteThread}
        onRetryThreads={() => void threadsQuery.refetch()}
        onCollapseDesktop={() => setIsDesktopSidebarOpen(false)}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Right Main ChatGPT Canvas */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Floating Minimal ChatGPT Top Header Bar */}
        <header
          className={cn(
            "relative flex h-13 shrink-0 items-center justify-between gap-2 px-3 sm:px-4",
            isEngineMenuOpen || isProjectMenuOpen ? "z-30" : "z-20",
          )}
        >
          {/* Top-Left: Sidebar Toggle + Engine Popover ("Continuum SAG v") */}
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label={t("openSidebar")}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 md:hidden dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <SidebarPanelIcon aria-hidden="true" className="size-4" />
            </button>

            {!isDesktopSidebarOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen(true)}
                  aria-label={t("openSidebar")}
                  className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 md:inline-flex dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <SidebarPanelIcon aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={handleStartNewChat}
                  aria-label={t("newChat")}
                  className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 md:inline-flex dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <ComposeChatIcon aria-hidden="true" className="size-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleStartNewChat}
              aria-label={t("newChat")}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 md:hidden dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <ComposeChatIcon aria-hidden="true" className="size-4" />
            </button>

            <div ref={engineMenuRef} className="relative min-w-0">
              <button
                type="button"
                aria-label={t("engineSelectorAriaLabel")}
                aria-expanded={isEngineMenuOpen}
                onClick={() => {
                  setIsProjectMenuOpen(false);
                  setIsComposerProjectMenuOpen(false);
                  setIsEngineMenuOpen((prev) => !prev);
                }}
                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-gray-900 transition-colors hover:bg-gray-100 sm:px-2.5 dark:text-gray-100 dark:hover:bg-white/10"
              >
                <span className="truncate">{t("engineTitle")}</span>
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 opacity-70 transition-transform duration-200",
                    isEngineMenuOpen && "rotate-180",
                  )}
                />
              </button>

              {isEngineMenuOpen && (
                <div
                  role="dialog"
                  aria-label={t("engineSelectorAriaLabel")}
                  className="continuum-popover-enter absolute start-0 top-11 z-40 w-72 rounded-2xl border border-gray-200 bg-white p-2.5 shadow-theme-lg dark:border-white/10 dark:bg-gpt-popover"
                >
                  <div className="px-2 py-1 text-xs font-semibold tracking-wider text-gray-500 uppercase dark:text-gray-400">
                    {t("engineMenuHeading")}
                  </div>

                  <div className="mt-1 space-y-1">
                    <div className="flex items-start gap-2.5 rounded-xl bg-brand-50/70 p-2.5 dark:bg-brand-500/15">
                      <ShootingStarIcon
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-300"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-gray-900 dark:text-white">
                          <span>{t("engineHybridTitle")}</span>
                          <CheckLineIcon
                            aria-hidden="true"
                            className="size-3.5 text-brand-600 dark:text-brand-300"
                          />
                        </div>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          {t("engineHybridDesc")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl p-2.5">
                      <LockIcon
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-success-500 dark:text-success-400"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-gray-900 dark:text-white">
                          {selectedProject.id === AI_CHAT_ALL_PROJECTS_ID
                            ? t("allProjectsIsolationTitle")
                            : t("engineIsolationTitle")}
                        </div>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          {selectedProject.id === AI_CHAT_ALL_PROJECTS_ID
                            ? t("allProjectsIsolationDesc")
                            : t("engineIsolationDesc", {
                                project: selectedProject.name,
                                code: selectedProject.code,
                              })}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-1.5 border-t border-gray-100 pt-1.5 dark:border-white/10">
                    <Link
                      href={
                        selectedProject.id === AI_CHAT_ALL_PROJECTS_ID
                          ? "/projects"
                          : `/projects/${encodeURIComponent(
                              selectedProject.id,
                            )}/documents`
                      }
                      onClick={() => setIsEngineMenuOpen(false)}
                      className="flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-brand-600 transition-colors hover:bg-gray-100 dark:text-brand-300 dark:hover:bg-white/10"
                    >
                      <span>{t("manageDocumentsCta")}</span>
                      <ArrowRightIcon aria-hidden="true" className="size-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Top-Right: Studio Mind Map Toggle + Strict Single-Project Scope Pill */}
          {/* Top-Right: Studio Mind Map Toggle + Token Usage + Strict Single-Project Scope Pill */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              data-testid="ai-chat-token-usage-trigger"
              aria-label={t("tokenUsageButtonAria")}
              onClick={() => {
                setIsEngineMenuOpen(false);
                setIsProjectMenuOpen(false);
                setIsComposerProjectMenuOpen(false);
                useTokenUsageModalStore.getState().openModal(
                  selectedProject.id === AI_CHAT_ALL_PROJECTS_ID
                    ? { scope: "organization", projectId: null }
                    : { projectId: selectedProject.id },
                );
              }}
              className="group/tu inline-flex items-center gap-1.5 rounded-full border border-gray-200/80 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 transition-all duration-200 hover:-translate-y-0.5 hover:bg-gray-100 hover:shadow-theme-xs active:translate-y-0 active:scale-96 sm:px-3 dark:border-white/10 dark:bg-gpt-popover dark:text-gray-200 dark:hover:bg-white/10"
            >
              <PieChartIcon
                aria-hidden="true"
                className="size-3.5 shrink-0 text-brand-500 transition-transform duration-200 group-hover/tu:scale-110 dark:text-brand-400"
              />
              <span className="hidden xsm:inline">{t("tokenUsageButton")}</span>
            </button>
            {safeReturnUrl && (
              <Link
                href={safeReturnUrl}
                data-testid="ai-chat-back-context-link"
                className="inline-flex items-center gap-1 rounded-full border border-gray-200/80 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:px-3 dark:border-white/10 dark:bg-gpt-popover dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:text-brand-300"
              >
                <ChevronLeftIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 rtl:rotate-180"
                />
                <span className="hidden sm:inline">
                  {tCommon("backToContext")}
                </span>
              </Link>
            )}
            <button
              type="button"
              data-testid="ai-chat-mind-map-trigger"
              aria-label={t("mindMapButtonAria")}
              aria-pressed={isMindMapOpen}
              disabled={Boolean(queryAccessError)}
              onClick={() => {
                setIsEngineMenuOpen(false);
                setIsProjectMenuOpen(false);
                setIsComposerProjectMenuOpen(false);
                setIsMindMapOpen((prev) => {
                  const next = !prev;
                  if (next) setIsSourcesOpen(false);
                  if (
                    next &&
                    typeof window !== "undefined" &&
                    window.innerWidth < 1536
                  ) {
                    setIsDesktopSidebarOpen(false);
                  }
                  return next;
                });
              }}
              className={cn(
                "group/mm inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-theme-xs active:translate-y-0 active:scale-96 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3",
                isMindMapOpen
                  ? "border-brand-300 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-500/40 dark:bg-brand-500/20 dark:text-brand-200 dark:hover:bg-brand-500/30"
                  : "border-gray-200/80 bg-gray-50 text-gray-700 hover:bg-gray-100 dark:border-white/10 dark:bg-gpt-popover dark:text-gray-200 dark:hover:bg-white/10",
              )}
            >
              <MindMapIcon
                aria-hidden="true"
                className={cn(
                  "size-3.5 shrink-0 transition-transform duration-200 group-hover/mm:scale-110",
                  isMindMapOpen
                    ? "text-brand-600 dark:text-brand-300"
                    : "text-brand-500 dark:text-brand-400",
                )}
              />
              <span className="hidden xsm:inline">{t("mindMapButton")}</span>
            </button>
            <div
              ref={projectMenuRef}
              className="relative flex shrink-0 items-center"
            >
              <button
                type="button"
                aria-label={t("projectScopeAriaLabel")}
                aria-haspopup="listbox"
                aria-expanded={isProjectMenuOpen}
                onClick={() => {
                  setIsEngineMenuOpen(false);
                  setIsComposerProjectMenuOpen(false);
                  setIsProjectMenuOpen((prev) => !prev);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-gray-200/80 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 sm:px-3 dark:border-white/10 dark:bg-gpt-popover dark:text-gray-200 dark:hover:bg-white/10"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-success-500" />
                <span className="max-w-24 truncate sm:max-w-36 2xl:max-w-48">
                  {selectedProject.name}
                </span>
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 shrink-0 opacity-70 transition-transform duration-200",
                    isProjectMenuOpen && "rotate-180",
                  )}
                />
              </button>

              {isProjectMenuOpen && (
                <AiChatProjectMenu
                  projects={selectableProjects}
                  selectedProjectId={selectedProject.id}
                  placement="bottom"
                  testId="ai-chat-header-project-menu"
                  onSelectProject={handleSelectProject}
                />
              )}
            </div>
          </div>
        </header>

        {/* Branched in New Chat Confirmation Notice */}
        {branchNotice && (
          <div className="shrink-0 px-3 pt-2.5 sm:px-6">
            <div
              role="status"
              aria-live="polite"
              data-testid="ai-chat-branch-toast"
              className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-gray-200/90 bg-gray-50/90 px-3.5 py-2 shadow-theme-xs dark:border-white/12 dark:bg-gpt-popover"
            >
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-300">
                <BranchIcon aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-gray-900 dark:text-white">
                  {t("branchCreatedToast")}
                </p>
                {branchNotice.parentTitle && (
                  <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                    {t("branchCreatedToastFrom", {
                      title: branchNotice.parentTitle,
                    })}
                  </p>
                )}
              </div>
              {branchNotice.parentThreadId && (
                <button
                  type="button"
                  onClick={() => {
                    const parentId = branchNotice.parentThreadId;
                    setBranchNotice(null);
                    if (parentId) {
                      handleSelectThread(parentId);
                    }
                  }}
                  className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition-colors hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15"
                >
                  {t("branchBackToOriginalAction")}
                </button>
              )}
              <button
                type="button"
                aria-label={t("branchToastDismissAria")}
                onClick={() => setBranchNotice(null)}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
              >
                <CloseLineIcon aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {taskNoteSavedNotice && (
          <div className="shrink-0 px-3 pt-2.5 sm:px-6">
            <div
              role="status"
              aria-live="polite"
              className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-success-200 bg-success-50 px-3.5 py-2 text-success-800 shadow-theme-xs dark:border-success-500/25 dark:bg-success-500/10 dark:text-success-200"
            >
              <span className="min-w-0 flex-1 text-xs font-semibold">
                {t("taskNoteSavedToast")}
              </span>
              <button
                type="button"
                aria-label={t("taskNoteDismissNotice")}
                onClick={() => setTaskNoteSavedNotice(false)}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-success-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-success-600"
              >
                <CloseLineIcon aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        )}

        <KnowledgeSearchChatContextBanner
          projectId={projectId}
          onApplyPrompt={(promptText) =>
            composerControllerRef.current?.setValue(promptText.slice(0, 2000))
          }
        />

        {/* Permission Denied / Session Revoked Banner */}
        {accessBannerMessage && (
          <div
            role="alert"
            className="shrink-0 border-y border-warning-200 bg-warning-50 px-4 py-2.5 text-xs text-warning-800 sm:px-6 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-200"
          >
            <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LockIcon aria-hidden="true" className="size-4 shrink-0" />
                <div>
                  <span className="font-semibold">
                    {t("permissionDeniedTitle")}:{" "}
                  </span>
                  <span>{accessBannerMessage}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPermissionBanner(null);
                  void threadsQuery.refetch();
                  if (activeThreadId) {
                    void messagesQuery.refetch();
                  }
                }}
                className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-warning-800 ring-1 ring-warning-300 hover:bg-warning-100 dark:bg-gpt-composer dark:text-warning-200 dark:ring-warning-500/40"
              >
                {t("retryAction")}
              </button>
            </div>
          </div>
        )}

        {isHeroStage ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
            <h1 className="continuum-stagger-1 mb-7 text-center text-2xl font-medium tracking-tight text-gray-900 sm:text-3xl dark:text-white">
              {t("heroHeading")}
            </h1>
            <div className="continuum-stagger-2 flex max-w-2xl flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={Boolean(queryAccessError)}
                onClick={() => {
                  if (
                    typeof window !== "undefined" &&
                    window.innerWidth < 1536
                  ) {
                    setIsDesktopSidebarOpen(false);
                  }
                  setIsMindMapOpen(true);
                }}
                className="group/chip inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50/80 px-3.5 py-1.5 text-xs font-medium text-brand-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-100 hover:shadow-theme-xs active:translate-y-0 active:scale-96 disabled:cursor-not-allowed disabled:opacity-50 dark:border-brand-500/35 dark:bg-brand-500/15 dark:text-brand-200 dark:hover:bg-brand-500/25"
              >
                <MindMapIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{t("mindMapHeroChip")}</span>
              </button>
              {quickPromptChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={isStreaming || Boolean(queryAccessError)}
                  onClick={() => void sendQuestion(chip.prompt)}
                  className="rounded-full border border-gray-200/80 bg-gray-50/70 px-3.5 py-1.5 text-xs text-gray-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-gray-300 hover:bg-gray-100 hover:text-gray-900 hover:shadow-theme-xs active:translate-y-0 active:scale-96 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/4 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <AiChatMessageList
            organizationId={organizationId}
            projectId={selectedProject.id}
            projectName={selectedProject.name}
            threadId={activeThreadId}
            activeThread={activeThread}
            branchingMessageId={branchingMessageId}
            isThreadStreaming={isStreaming}
            mode="chat"
            messages={displayedMessages}
            isLoadingMessages={
              Boolean(activeThreadId) && messagesQuery.isLoading
            }
            isMessagesError={
              Boolean(activeThreadId) &&
              messagesQuery.isError &&
              !queryAccessError
            }
            hasOlderMessages={Boolean(messagesQuery.hasNextPage)}
            isLoadingOlder={messagesQuery.isFetchingNextPage}
            highlightedTurnId={highlightedTurnId}
            onLoadOlder={handleLoadOlderMessages}
            onRetryMessages={handleRetryMessages}
            onRetryTurn={handleSubmitQuery}
            onRegenerateMessage={handleRegenerateMessageCallback}
            onBranchFromMessage={handleBranchFromMessageCallback}
            onSaveAnswerToTaskNote={
              selectedProject.id === AI_CHAT_ALL_PROJECTS_ID
                ? undefined
                : handleSaveAnswerToTaskNoteCallback
            }
            onSelectParentThread={handleSelectParentThreadCallback}
            onInspectEvidence={handleInspectEvidenceCallback}
            onJumpToTurn={handleJumpToTurn}
          />
        )}

        <AiChatComposerSection
          controllerRef={composerControllerRef}
          projectId={selectedProject.id}
          projectCode={selectedProject.code}
          projectName={selectedProject.name}
          projects={selectableProjects}
          isStreaming={isStreaming}
          disabled={Boolean(queryAccessError)}
          validationError={validationError}
          isProjectMenuOpen={isComposerProjectMenuOpen}
          onProjectMenuOpenChange={handleComposerProjectMenuOpenChange}
          onSelectProject={handleSelectProject}
          onClearValidationError={handleClearValidationError}
          onSubmitQuery={handleSubmitQuery}
          onStopStreaming={handleStopStreaming}
          totalSourceCount={
            projectSourcesAccessDenied
              ? null
              : (projectSourcesSummaryQuery.data?.summary.totalCount ?? null)
          }
          onOpenSources={handleOpenSources}
        />
      </div>

      {isSourcesOpen && !queryAccessError && organizationId && (
        <AiChatSourcesPanel
          key={`${organizationId}:${selectedProject.id}`}
          organizationId={organizationId}
          projectId={selectedProject.id}
          projectName={selectedProject.name}
          onClose={() => setIsSourcesOpen(false)}
        />
      )}

      {isMindMapOpen && !queryAccessError && userId && organizationId && (
        <AiChatMindMapPanel
          key={`${userId}:${organizationId}:${selectedProject.id}`}
          isOpen={isMindMapOpen}
          userId={userId}
          organizationId={organizationId}
          projectId={selectedProject.id}
          projectName={selectedProject.name}
          isChatBusy={isStreaming}
          onClose={() => setIsMindMapOpen(false)}
          onInspectEvidence={handleInspectEvidenceCallback}
          onAskBranch={(prompt) => {
            if (typeof window !== "undefined" && window.innerWidth < 1280) {
              setIsMindMapOpen(false);
            }
            if (isStreaming) {
              composerControllerRef.current?.setValue(prompt);
              return;
            }
            void sendQuestion(prompt);
          }}
        />
      )}

      {/* Animated Source Evidence Sheet (FE-01: always bound to live authorized evidence) */}
      <AiChatEvidenceSheet
        evidence={resolvedInspectedEvidence}
        projectId={selectedProject.id}
        userId={userId}
        organizationId={organizationId}
        sessionPreviewText={
          resolvedInspectedEvidence?.kind === "session"
            ? resolveSessionCitationPreview(
                resolvedInspectedEvidence.sessionCitation,
                displayedMessagesById,
              )
            : undefined
        }
        onClose={() => setInspectedEvidence(null)}
      />
      {taskNoteSaveTarget && (
        <AiChatSaveTaskNoteDialog
          key={`${taskNoteSaveTarget.projectId}:${taskNoteSaveTarget.threadId}:${taskNoteSaveTarget.message.id}`}
          projectId={taskNoteSaveTarget.projectId}
          threadId={taskNoteSaveTarget.threadId}
          message={taskNoteSaveTarget.message}
          questionText={taskNoteSaveTarget.questionText}
          onClose={() => setTaskNoteSaveTarget(null)}
          onSaved={() => {
            setTaskNoteSaveTarget(null);
            setTaskNoteSavedNotice(true);
          }}
        />
      )}
    </div>
  );
}

export default function AiChatWorkspace() {
  const t = useTranslations("AiChat");
  return (
    <Suspense
      fallback={<WorkspaceLoadingSkeleton label={t("loadingWorkspace")} />}
    >
      <AiChatWorkspaceContent />
    </Suspense>
  );
}
