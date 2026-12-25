"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Link } from "@/i18n/navigation";
import { ApiError, isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { sanitizeReturnUrl } from "@/lib/navigation/context-links";
import { formatProjectSectionTitle } from "@/lib/page-titles";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useProjectQuery } from "@/lib/queries/projects/useProjects";
import {
  useAddProjectMember,
  useProjectMemberCandidatesQuery,
  useProjectMembersQuery,
  type ProjectMembership,
} from "@/lib/queries/projects/useProjectMembers";
import { useProjectLeadersQuery } from "@/lib/queries/projects/useProjectLeaders";
import {
  useAutoBundleHandoverMutation,
  useCancelHandoverMutation,
  useCompleteHandoverMutation,
  useDepartingMemberPreviewQuery,
  useHandoverDetailQuery,
  usePreflightAutoBundleMutation,
  useQuickAcceptHandoverMutation,
  useQuickTransferHandoverTasksMutation,
  useSetHandoverCoordinatorMutation,
  useSetHandoverSuccessorMutation,
  useUpdateHandoverMetadataMutation,
} from "@/lib/queries/handovers/useHandovers";
import { useProjectAiFeaturesQuery } from "@/lib/queries/handovers/useHandoverCopilot";
import { formatHandoverEtag } from "@/lib/queries/handovers/handover.service";
import type { AutoBundlePreflightDto } from "@/lib/queries/handovers/handover.types";
import Button from "@/components/ui/button/Button";
import Badge from "@/components/ui/badge/Badge";
import {
  BackgroundRefreshError,
  UpdatingStatus,
} from "@/components/ui/loading/AsyncStatus";
import {
  AlertIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CalenderIcon,
  ChatIcon,
  CheckCircleIcon,
  CheckLineIcon,
  ChevronLeftIcon,
  CloseLineIcon,
  DocsIcon,
  GroupIcon,
  HandShakeIcon,
  HorizontaLDots,
  LockIcon,
  PencilIcon,
  ShootingStarIcon,
  SlidersIcon,
  TaskIcon,
  UserCircleIcon,
} from "@/icons";
import HandoverDialogShell from "./HandoverDialogShell";
import HandoverDatePicker from "./HandoverDatePicker";
import HandoverMemberSelect, {
  type HandoverMemberOption,
} from "./HandoverMemberSelect";
import HandoverDraftEditor from "./HandoverDraftEditor";
import HandoverPublishedView from "./HandoverPublishedView";
import HandoverParticipantWorkspace from "./HandoverParticipantWorkspace";
import HandoverTaskTransfersPanel from "./HandoverTaskTransfersPanel";
import HandoverQaPanel, {
  buildHandoverQaScopeKey,
  useScopedHandoverQaSession,
} from "./HandoverQaPanel";
import HandoverQaDrawer from "./HandoverQaDrawer";
import HandoverStepProgressBar from "./HandoverStepProgressBar";
import HandoverFollowUpsPanel from "./HandoverFollowUpsPanel";
import HandoverPreflightPanel from "./HandoverPreflightPanel";
import HandoverCopilotWorkspace from "./copilot/HandoverCopilotWorkspace";
import ConfirmActionModal from "@/components/common/ConfirmActionModal";
import {
  buildHandoverReturnUrl,
  buildOrganizationSuccessorOptions,
  countTransferableHandoverTasks,
  ensureProjectMemberBeforeHandover,
  extractHandoverErrorMessage,
  extractPreflightFromApiError,
  formatHandoverTaskStatus,
  formatMemberOptionLabel,
  formatUtcDate,
  resolveMemberName,
  statusBadgeColor,
} from "./handover-ui.utils";

type DetailTab = "published" | "copilot" | "draft" | "tasks" | "qa" | "followups";

const VALID_DETAIL_TABS = new Set<DetailTab>([
  "published",
  "copilot",
  "draft",
  "tasks",
  "qa",
  "followups",
]);

const SECTION_TO_DETAIL_TAB: Record<string, DetailTab> = {
  published: "published",
  copilot: "copilot",
  sources: "published",
  overview: "published",
  draft: "draft",
  notes: "draft",
  tasks: "tasks",
  qa: "qa",
  followups: "followups",
};

function normalizeDetailTabParam(raw: string | null | undefined): DetailTab | null {
  const cleaned = raw?.trim().toLowerCase();
  if (!cleaned) return null;
  if (VALID_DETAIL_TABS.has(cleaned as DetailTab)) {
    return cleaned as DetailTab;
  }
  return SECTION_TO_DETAIL_TAB[cleaned] ?? null;
}

function readInitialDetailTabFromUrl(
  initialTabProp?: string,
  initialSectionProp?: string,
): DetailTab | null {
  const fromTabProp = normalizeDetailTabParam(initialTabProp);
  if (fromTabProp) return fromTabProp;
  const fromSectionProp = normalizeDetailTabParam(initialSectionProp);
  if (fromSectionProp) return fromSectionProp;
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return (
    normalizeDetailTabParam(params.get("tab")) ??
    normalizeDetailTabParam(params.get("section"))
  );
}

function readSafeReturnUrlFromUrl(returnUrlProp?: string): string {
  const propSafe = sanitizeReturnUrl(returnUrlProp, "");
  if (propSafe) return propSafe;
  if (typeof window === "undefined") return "";
  return sanitizeReturnUrl(
    new URLSearchParams(window.location.search).get("returnUrl"),
    "",
  );
}

function computeInitials(name: string): string {
  const clean = name.trim();
  if (!clean || clean === "—") return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function computeUtcDaysRemaining(isoString: string): number | null {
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

function ParticipantAvatar({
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
        width={36}
        height={36}
        onError={() => setFailedUrl(validUrl)}
        className="size-9 shrink-0 rounded-full object-cover ring-1 ring-gray-200 dark:ring-gray-700"
      />
    );
  }

  const toneClass =
    member?.status === "INACTIVE"
      ? "bg-warning-50 text-warning-700 ring-warning-200/90 dark:bg-warning-500/15 dark:text-warning-300 dark:ring-warning-500/30"
      : tone === "coordinator"
        ? "bg-brand-50 text-brand-700 ring-brand-200/90 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
        : tone === "successor"
          ? "bg-success-50 text-success-700 ring-success-200/90 dark:bg-success-500/15 dark:text-success-300 dark:ring-success-500/30"
          : "bg-gray-100 text-gray-700 ring-gray-200/90 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-700";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold tracking-tight ring-1 ${toneClass}`}
    >
      {computeInitials(fallbackName)}
    </span>
  );
}

export default function HandoverDetailWorkspace({
  projectId,
  handoverId,
  preferParticipant = false,
  initialTab,
  initialSection,
  returnUrl,
}: {
  projectId: string;
  handoverId: string;
  preferParticipant?: boolean;
  initialTab?: string;
  initialSection?: string;
  returnUrl?: string;
}) {
  const t = useTranslations("handover");
  const tCopilot = useTranslations("handoverCopilot");
  const t5 = useTranslations("handover.fiveStep");
  const ts = useTranslations("handover.stepper");
  const tPreflight = useTranslations("handover.preflight");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const currentUser = useCurrentUserQuery();
  const organizationId = currentUser.data?.organizationId ?? "";
  const currentUserId = currentUser.data?.id ?? "";
  const isOrgManager = Boolean(currentUser.data?.roles?.includes("ADMIN"));

  const initialTabFromUrl = useMemo(
    () => readInitialDetailTabFromUrl(initialTab, initialSection),
    [initialTab, initialSection],
  );
  const safeReturnUrl = useMemo(
    () => readSafeReturnUrlFromUrl(returnUrl),
    [returnUrl],
  );
  const [isAdvancedMode, setIsAdvancedMode] = useState(
    () => initialTabFromUrl !== null,
  );
  const [selectedStep, setSelectedStep] = useState<1 | 2 | 3 | 4 | null>(null);
  const [isQaDrawerOpen, setIsQaDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab | null>(
    () => initialTabFromUrl,
  );
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // G01 Step 1 Preflight Confirmation Modal States
  const [isPreflightModalOpen, setIsPreflightModalOpen] = useState(false);
  const [preflightResult, setPreflightResult] =
    useState<AutoBundlePreflightDto | null>(null);
  const [preflightError, setPreflightError] = useState<string | null>(null);
  const [preflightIsStale, setPreflightIsStale] = useState(false);
  const [acknowledgedPreflightHash, setAcknowledgedPreflightHash] = useState<
    string | null
  >(null);
  const preflightRequestSeqRef = useRef(0);

  // Quick Action Feedback & Confirmation Modal States
  const [quickActionError, setQuickActionError] = useState<string | null>(null);
  const [quickActionSuccess, setQuickActionSuccess] = useState<string | null>(
    null,
  );
  const [confirmHandoverAction, setConfirmHandoverAction] = useState<
    "accept" | "transfer" | null
  >(null);
  const [confirmHandoverError, setConfirmHandoverError] = useState<
    string | null
  >(null);

  // Lifecycle Modals
  const [modalMode, setModalMode] = useState<
    "metadata" | "successor" | "coordinator" | "complete" | "cancel" | null
  >(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [nextSuccessorId, setNextSuccessorId] = useState("");
  const [successorReason, setSuccessorReason] = useState("");
  const [nextCoordinatorId, setNextCoordinatorId] = useState("");
  const [coordinatorReason, setCoordinatorReason] = useState("");
  const [fallbackVersion, setFallbackVersion] = useState("1");
  const [completeNote, setCompleteNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [safeReceiptBanner, setSafeReceiptBanner] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && moreMenuRef.current?.contains(target)) return;
      setMoreMenuOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreMenuOpen]);

  const detailQuery = useHandoverDetailQuery(projectId, handoverId);
  const projectQuery = useProjectQuery(organizationId, projectId);
  const membersQuery = useProjectMembersQuery(
    organizationId,
    projectId,
    {
      page: 1,
      pageSize: 100,
    },
    { allPages: true },
  );
  const canInspectLeaders =
    isOrgManager ||
    Boolean(detailQuery.data?.detail.capabilities.includes("MANAGE")) ||
    modalMode === "coordinator";
  const leadersQuery = useProjectLeadersQuery(organizationId, projectId, {
    enabled: canInspectLeaders,
  });
  const candidatesQuery = useProjectMemberCandidatesQuery(
    organizationId,
    projectId,
    undefined,
    { enabled: modalMode === "successor" },
  );
  const addProjectMemberMutation = useAddProjectMember(
    organizationId,
    projectId,
  );

  const updateMetaMutation = useUpdateHandoverMetadataMutation(
    projectId,
    handoverId,
  );
  const setSuccessorMutation = useSetHandoverSuccessorMutation(
    projectId,
    handoverId,
  );
  const setCoordinatorMutation = useSetHandoverCoordinatorMutation(
    projectId,
    handoverId,
  );
  const completeMutation = useCompleteHandoverMutation(projectId, handoverId);
  const cancelMutation = useCancelHandoverMutation(projectId, handoverId);
  const autoBundleMutation = useAutoBundleHandoverMutation(
    projectId,
    handoverId,
  );
  const preflightAutoBundleMutation = usePreflightAutoBundleMutation(
    projectId,
    handoverId,
  );
  const quickAcceptMutation = useQuickAcceptHandoverMutation(
    projectId,
    handoverId,
  );
  const quickTransferMutation = useQuickTransferHandoverTasksMutation(
    projectId,
    handoverId,
  );

  const members = useMemo(
    () => membersQuery.data?.data ?? [],
    [membersQuery.data],
  );
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === "ACTIVE"),
    [members],
  );
  const membersById = useMemo(() => {
    const map = new Map<string, ProjectMembership>();
    for (const m of members) map.set(m.userId, m);
    for (const leader of leadersQuery.data ?? []) {
      if (!map.has(leader.userId)) {
        map.set(leader.userId, {
          id: `leader-${leader.userId}`,
          organizationId,
          projectId,
          userId: leader.userId,
          status: leader.status,
          joinedAt: "",
          user: {
            id: leader.userId,
            fullName: leader.fullName,
            email: leader.email,
            avatarUrl: leader.avatarUrl,
          },
        });
      }
    }
    return map;
  }, [leadersQuery.data, members, organizationId, projectId]);

  const verifiedLeadersMap = useMemo(() => {
    const map = new Map<string, HandoverMemberOption>();
    for (const leader of leadersQuery.data ?? []) {
      if (leader.status !== "ACTIVE") continue;
      map.set(leader.userId, {
        userId: leader.userId,
        fullName:
          leader.fullName.trim() ||
          leader.email.trim() ||
          `User ${leader.userId.slice(0, 6)}`,
        email: leader.email.trim() || undefined,
        avatarUrl: leader.avatarUrl,
        status: "ACTIVE",
        roleCode: "TEAM_LEADER",
        isCurrentUser: Boolean(
          currentUserId && leader.userId === currentUserId,
        ),
      });
    }
    for (const member of activeMembers) {
      const rawRole =
        (member as { role?: unknown; roleCode?: unknown }).role ??
        (member as { roleCode?: unknown }).roleCode;
      const role = typeof rawRole === "string" ? rawRole.toUpperCase() : "";
      if (
        (role === "TEAM_LEADER" || role === "LEADER") &&
        !map.has(member.userId)
      ) {
        map.set(member.userId, {
          userId: member.userId,
          fullName: formatMemberOptionLabel(member),
          email: member.user?.email?.trim() || undefined,
          avatarUrl: member.user?.avatarUrl ?? null,
          status: member.status,
          roleCode: "TEAM_LEADER",
          isCurrentUser: Boolean(
            currentUserId && member.userId === currentUserId,
          ),
        });
      }
    }
    return map;
  }, [activeMembers, currentUserId, leadersQuery.data]);

  const coordinatorSelectOptions = useMemo<readonly HandoverMemberOption[]>(
    () =>
      Array.from(verifiedLeadersMap.values()).sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      ),
    [verifiedLeadersMap],
  );

  const encodedProjectId = encodeURIComponent(projectId);
  const listHref = `/projects/${encodedProjectId}/handover`;
  const projectName =
    projectQuery.data?.name ??
    t("projectFallback", { id: projectId.slice(0, 8) });

  const isAccessDenied =
    detailQuery.error instanceof ApiError &&
    [401, 403, 404].includes(detailQuery.error.status);

  const tPage = useTranslations("pageTitles");
  const detailResource = detailQuery.data;
  const handover = detailResource?.detail.handover;
  const projectAccessLost =
    isAccessOrResourceUnavailableError(currentUser.error) ||
    isAccessOrResourceUnavailableError(projectQuery.error);
  const accessRevoked = isAccessDenied || projectAccessLost;
  useDocumentTitle(
    formatProjectSectionTitle(
      !projectAccessLost ? projectQuery.data?.name : null,
      !accessRevoked && handover?.title
        ? handover.title
        : tPage("projectHandoverDetail"),
    ),
  );
  const publishedRevision = detailResource?.detail.publishedRevision ?? null;
  const capabilities = useMemo(
    () => detailResource?.detail.capabilities ?? [],
    [detailResource?.detail.capabilities],
  );
  const etag = detailResource?.etag ?? "";

  const canManage =
    capabilities.includes("MANAGE") && handover?.status === "OPEN";
  const canTransfer =
    capabilities.includes("TRANSFER") && handover?.status === "OPEN";
  const canReceive =
    capabilities.includes("RECEIVE") && handover?.status === "OPEN";
  const participantView = detailResource?.detail.participantView;
  const useParticipantView = Boolean(participantView && (!canManage || preferParticipant));

  // Gate live departing-member preview strictly to pre-publish state so post-publish views stay pinned to immutable snapshot
  const departingPreviewQuery = useDepartingMemberPreviewQuery(
    projectId,
    handover?.departingUserId,
    {
      enabled:
        canManage &&
        !useParticipantView &&
        !publishedRevision &&
        /^[a-f0-9]{24}$/i.test(projectId),
    },
  );
  const legacyPreviewSources = departingPreviewQuery.data?.sources ?? [];

  const {
    options: successorOptions,
    activeProjectUserIds: successorActiveProjectIds,
  } = useMemo(
    () =>
      buildOrganizationSuccessorOptions({
        activeProjectMembers: activeMembers,
        orgCandidates: candidatesQuery.data,
        departingUserId: handover?.departingUserId ?? "",
        currentUserId,
      }),
    [
      activeMembers,
      candidatesQuery.data,
      currentUserId,
      handover?.departingUserId,
    ],
  );

  const selectedNextSuccessor = useMemo(
    () => successorOptions.find((opt) => opt.userId === nextSuccessorId) ?? null,
    [nextSuccessorId, successorOptions],
  );

  const isSavingSuccessor =
    addProjectMemberMutation.isPending || setSuccessorMutation.isPending;

  const isCoordinatorRecoveryOnly = useMemo(() => {
    if (!isOrgManager || !handover) return false;
    if (capabilities.some((cap) => cap !== "READ")) {
      return false;
    }
    if (
      currentUserId &&
      ((activeMembers.some((member) => member.userId === currentUserId) &&
        (currentUserId === handover.departingUserId ||
          currentUserId === handover.successorUserId)) ||
        verifiedLeadersMap.has(currentUserId))
    ) {
      return false;
    }
    return true;
  }, [
    activeMembers,
    capabilities,
    currentUserId,
    handover,
    isOrgManager,
    verifiedLeadersMap,
  ]);

  const aiFeaturesQuery = useProjectAiFeaturesQuery(projectId, {
    userId: currentUserId,
    organizationId,
    enabled: Boolean(projectId && !accessRevoked),
  });
  const canUseCopilot =
    Boolean(aiFeaturesQuery.data?.features.HANDOVER_COPILOT) &&
    !accessRevoked &&
    !isCoordinatorRecoveryOnly &&
    Boolean(handover);

  const resolvedTab: DetailTab = useMemo(() => {
    if (isCoordinatorRecoveryOnly) return "published";
    if (activeTab === "copilot" && !canUseCopilot) {
      if (!publishedRevision && capabilities.includes("MANAGE")) {
        return "draft";
      }
      return "published";
    }
    if (activeTab) return activeTab;
    if (!publishedRevision && capabilities.includes("MANAGE")) {
      return "draft";
    }
    return "published";
  }, [
    activeTab,
    canUseCopilot,
    publishedRevision,
    capabilities,
    isCoordinatorRecoveryOnly,
  ]);

  const hasCoordinatorQaAccess =
    Boolean(handover) &&
    Boolean(publishedRevision) &&
    handover!.status !== "CANCELLED" &&
    !isAccessDenied &&
    !projectAccessLost &&
    !isCoordinatorRecoveryOnly &&
    (detailResource?.detail.qaSourceScope !== undefined ||
      capabilities.includes("MANAGE") ||
      capabilities.includes("RECEIVE") ||
      Boolean(participantView) ||
      (Boolean(currentUserId) &&
        (currentUserId === handover!.departingUserId ||
          currentUserId === handover!.successorUserId)));

  const coordinatorQaScopeKey = handover
    ? buildHandoverQaScopeKey(handover, {
        userId: currentUserId,
        organizationId,
        projectId,
        actorRole: "COORDINATOR",
      })
    : null;

  const coordinatorQaSession = useScopedHandoverQaSession(
    coordinatorQaScopeKey,
    hasCoordinatorQaAccess && !useParticipantView,
  );

  if (isQaDrawerOpen && (!hasCoordinatorQaAccess || useParticipantView)) {
    setIsQaDrawerOpen(false);
  }

  const viewerRolePill = useMemo(() => {
    if (!handover) return null;
    if (currentUserId && currentUserId === handover.assignedLeaderId) {
      return {
        label: t("detail.roleYouCoordinator"),
        color: "primary" as const,
      };
    }
    if (currentUserId && currentUserId === handover.successorUserId) {
      return {
        label: t("detail.roleYouSuccessor"),
        color: "success" as const,
      };
    }
    if (currentUserId && currentUserId === handover.departingUserId) {
      return {
        label: t("detail.roleYouDeparting"),
        color: "info" as const,
      };
    }
    if (capabilities.includes("MANAGE")) {
      return {
        label: t("detail.roleManagerAccess"),
        color: "primary" as const,
      };
    }
    if (isOrgManager) {
      return {
        label: t("detail.roleOrgAdminAccess"),
        color: "warning" as const,
      };
    }
    return {
      label: t("detail.roleReadOnly"),
      color: "light" as const,
    };
  }, [capabilities, currentUserId, handover, isOrgManager, t]);

  const isAutoBundling = autoBundleMutation.isPending;
  const isRunningPreflight = preflightAutoBundleMutation.isPending;
  const isQuickTransferring = quickTransferMutation.isPending;
  const isQuickAccepting = quickAcceptMutation.isPending;

  const handoverSuccessorName = useMemo(() => {
    if (!handover) return t("status.unassignedSuccessor");
    const resolved = resolveMemberName(
      handover.successorUserId,
      membersById,
      "",
    );
    if (resolved) return resolved;
    if (
      handover.successorUserId &&
      currentUserId &&
      handover.successorUserId === currentUserId
    ) {
      const selfName =
        currentUser.data?.name?.trim() || currentUser.data?.email?.trim();
      if (selfName) return selfName;
    }
    return t("status.unassignedSuccessor");
  }, [
    currentUser.data?.email,
    currentUser.data?.name,
    currentUserId,
    handover,
    membersById,
    t,
  ]);

  const handoverTaskCount =
    countTransferableHandoverTasks(
      detailResource?.detail.postAcceptanceWorkspace,
    ) ??
    detailResource?.detail.taskTransfer?.selectedCount ??
    handover?.progress?.selectedTaskCount ??
    detailResource?.detail.readinessSummary?.selectedTaskCount ??
    participantView?.tasks.length ??
    0;

  const openConfirmReceiptModal = () => {
    if (!handover || isQuickAccepting) return;
    setConfirmHandoverError(null);
    setQuickActionError(null);
    setConfirmHandoverAction("accept");
  };

  const openConfirmTransferModal = () => {
    if (!handover || isQuickTransferring) return;
    setConfirmHandoverError(null);
    setQuickActionError(null);
    setConfirmHandoverAction("transfer");
  };

  const closeConfirmHandoverModal = () => {
    if (isQuickAccepting || isQuickTransferring) return;
    setConfirmHandoverError(null);
    setConfirmHandoverAction(null);
  };

  const preflightWarningsAck = Boolean(
    preflightResult?.preflightHash &&
      !isRunningPreflight &&
      acknowledgedPreflightHash === preflightResult.preflightHash,
  );

  const handlePreflightWarningsAckChange = (checked: boolean) => {
    if (isRunningPreflight || !preflightResult?.preflightHash) {
      setAcknowledgedPreflightHash(null);
      return;
    }
    setAcknowledgedPreflightHash(
      checked ? preflightResult.preflightHash : null,
    );
  };

  const runPreflightCheck = async () => {
    const seq = (preflightRequestSeqRef.current += 1);
    setPreflightError(null);
    setPreflightIsStale(false);
    setAcknowledgedPreflightHash(null);
    try {
      const next = await preflightAutoBundleMutation.mutateAsync({ input: {} });
      if (seq !== preflightRequestSeqRef.current) return;
      setPreflightResult(next);
      setAcknowledgedPreflightHash(null);
    } catch (err) {
      if (seq !== preflightRequestSeqRef.current) return;
      setPreflightResult(null);
      setAcknowledgedPreflightHash(null);
      setPreflightError(
        extractHandoverErrorMessage(err, tPreflight("errorFallback")),
      );
    }
  };

  const handleOpenAutoBundlePreflight = () => {
    if (!handover) return;
    setQuickActionError(null);
    setQuickActionSuccess(null);
    setPreflightResult(null);
    setAcknowledgedPreflightHash(null);
    setIsPreflightModalOpen(true);
    void runPreflightCheck();
  };

  const handleConfirmAutoBundlePublish = async () => {
    if (!handover || !preflightResult || isRunningPreflight) return;
    if (preflightResult.hardBlockers.length > 0) return;
    if (preflightResult.warnings.length > 0 && !preflightWarningsAck) return;

    setPreflightError(null);
    setPreflightIsStale(false);
    setQuickActionError(null);
    setQuickActionSuccess(null);
    try {
      await autoBundleMutation.mutateAsync({
        etag: etag || formatHandoverEtag(handover.id, handover.version),
        input: {
          expectedPreflightHash: preflightResult.preflightHash,
          ...(preflightResult.warnings.length > 0
            ? { acknowledgeWarnings: true }
            : {}),
        },
      });
      setIsPreflightModalOpen(false);
      setPreflightResult(null);
      setAcknowledgedPreflightHash(null);
      setQuickActionSuccess(t5("autoBundleSuccessBanner"));
      setActiveTab("published");
      setSelectedStep(2);
    } catch (err) {
      const errorCode =
        err instanceof ApiError
          ? err.code
          : (err as { code?: string })?.code;
      const errorStatus =
        err instanceof ApiError
          ? err.status
          : (err as { status?: number })?.status;
      const freshPreflight = extractPreflightFromApiError(err);

      if (
        errorStatus === 409 &&
        (errorCode === "PREFLIGHT_STALE" ||
          errorCode === "PREFLIGHT_WARNINGS_UNACKNOWLEDGED")
      ) {
        if (freshPreflight) {
          setPreflightResult(freshPreflight);
          setAcknowledgedPreflightHash(null);
        } else {
          await runPreflightCheck();
        }
        setPreflightIsStale(errorCode === "PREFLIGHT_STALE");
        setPreflightError(
          extractHandoverErrorMessage(err, t("detail.autoBundleErrorFallback")),
        );
        return;
      }

      if (freshPreflight) {
        setPreflightResult(freshPreflight);
        setAcknowledgedPreflightHash(null);
      }
      setPreflightError(
        extractHandoverErrorMessage(err, t("detail.autoBundleErrorFallback")),
      );
    }
  };

  const handleQuickTransferNow = async (successorDisplayName: string) => {
    if (!handover) return;
    setQuickActionError(null);
    setQuickActionSuccess(null);
    setConfirmHandoverError(null);
    try {
      const res = await quickTransferMutation.mutateAsync({
        etag: etag || formatHandoverEtag(handover.id, handover.version),
        input: {},
      });
      const committedCount = res.data.tasks.filter(
        (task) => task.state === "CONFIRMED",
      ).length;
      const alreadyAssigned = res.data.tasks.filter(
        (task) => task.disposition === "ALREADY_ASSIGNED",
      ).length;
      setConfirmHandoverAction(null);
      setConfirmHandoverError(null);
      if (res.data.state === "CONFIRMED") {
        setQuickActionSuccess(
          res.data.tasks.length === 0
            ? t5("noPinnedTasks")
            : t5("quickTransferVerified", {
                count: committedCount - alreadyAssigned,
                already: alreadyAssigned,
                successor: successorDisplayName,
              }),
        );
        setSelectedStep(4);
      } else {
        setQuickActionError(
          t5("quickTransferIncomplete", {
            count: res.data.tasks.length - committedCount,
          }),
        );
      }
    } catch (err) {
      setConfirmHandoverError(
        extractHandoverErrorMessage(err, t("detail.quickTransferErrorFallback")),
      );
    }
  };

  const handleQuickAcceptNow = async () => {
    if (!handover) return;
    setQuickActionError(null);
    setQuickActionSuccess(null);
    setConfirmHandoverError(null);
    try {
      await quickAcceptMutation.mutateAsync({
        etag: etag || formatHandoverEtag(handover.id, handover.version),
        input: {},
      });
      setConfirmHandoverAction(null);
      setConfirmHandoverError(null);
      setQuickActionSuccess(t5("quickAcceptSuccessBanner"));
      setSelectedStep(3);
    } catch (err) {
      setConfirmHandoverError(
        extractHandoverErrorMessage(err, t("detail.quickAcceptErrorFallback")),
      );
    }
  };

  const openMetadataModal = () => {
    if (!handover) return;
    setEditTitle(handover.title);
    setEditDate(handover.targetCompletionDate.slice(0, 10));
    setModalError(null);
    setMoreMenuOpen(false);
    setModalMode("metadata");
  };

  const openSuccessorModal = () => {
    if (!handover) return;
    setNextSuccessorId(handover.successorUserId ?? "");
    setSuccessorReason("");
    setModalError(null);
    setMoreMenuOpen(false);
    setModalMode("successor");
  };

  const openCoordinatorModal = () => {
    const currentLeaderId = handover?.assignedLeaderId ?? "";
    const preselectedLeaderId =
      currentLeaderId &&
      (coordinatorSelectOptions.length === 0 ||
        coordinatorSelectOptions.some((opt) => opt.userId === currentLeaderId))
        ? currentLeaderId
        : "";
    setNextCoordinatorId(preselectedLeaderId);
    if (handover?.version) {
      setFallbackVersion(String(handover.version));
    }
    setCoordinatorReason("");
    setModalError(null);
    setMoreMenuOpen(false);
    setModalMode("coordinator");
  };

  const openCompleteModal = () => {
    setCompleteNote(t("detail.completeNoteDefault"));
    setModalError(null);
    setMoreMenuOpen(false);
    setModalMode("complete");
  };

  const openCancelModal = () => {
    setCancelReason("");
    setModalError(null);
    setMoreMenuOpen(false);
    setModalMode("cancel");
  };

  const modalTitle =
    modalMode === "metadata"
      ? t("detail.metadataModalTitle")
      : modalMode === "successor"
        ? t("detail.successorModalTitle")
        : modalMode === "coordinator"
          ? t("detail.coordinatorModalTitle")
          : modalMode === "complete"
            ? t("detail.completeModalTitle")
            : modalMode === "cancel"
              ? t("detail.cancelModalTitle")
              : "";

  const modalDesc =
    modalMode === "successor"
      ? t("detail.successorModalDesc")
      : modalMode === "coordinator"
        ? t("detail.coordinatorModalDesc")
        : modalMode === "complete"
          ? t("detail.completeModalDesc")
          : modalMode === "cancel"
            ? t("detail.cancelModalDesc")
            : undefined;

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 pb-24">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
        <nav
          aria-label={t("breadcrumb")}
          className="flex min-w-0 flex-wrap items-center gap-1.5"
        >
          <Link
            href="/projects"
            className="font-medium hover:text-gray-900 dark:hover:text-gray-200"
          >
            {t("projectsBreadcrumb")}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/projects/${encodedProjectId}/overview`}
            className="max-w-[180px] truncate font-medium hover:text-gray-900 dark:hover:text-gray-200"
          >
            {projectName}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={listHref}
            className="font-medium hover:text-gray-900 dark:hover:text-gray-200"
          >
            {t("title")}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="max-w-[240px] truncate font-semibold text-gray-900 dark:text-white">
            {!accessRevoked && handover?.title
              ? handover.title
              : handoverId.slice(0, 8)}
          </span>
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          {safeReturnUrl && (
            <Link
              href={safeReturnUrl}
              data-testid="handover-back-context-link"
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 shadow-theme-xs transition-colors hover:border-brand-300 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:text-brand-300"
            >
              <ChevronLeftIcon
                className="size-3.5 rtl:rotate-180"
                aria-hidden="true"
              />
              <span>{common("backToContext")}</span>
            </Link>
          )}
          <Link
            href={listHref}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
          >
            <ChevronLeftIcon
              className="size-3.5 rtl:rotate-180"
              aria-hidden="true"
            />
            <span>{t("backToList")}</span>
          </Link>
        </div>
      </div>

      {safeReceiptBanner && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
        >
          <CheckCircleIcon className="size-4 shrink-0" />
          <span>{safeReceiptBanner}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {detailQuery.isPending && (
        <div role="status" aria-live="polite" className="space-y-4">
          <span className="sr-only">{t("loadingDetail")}</span>
          <div className="h-44 animate-pulse rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900" />
          <div className="h-72 animate-pulse rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900" />
        </div>
      )}

      {/* Permission Denied / Org Manager Safe Coordinator Recovery */}
      {((!detailQuery.isPending && detailQuery.isError && isAccessDenied) ||
        projectAccessLost) && (
        <section
          role="alert"
          className="rounded-2xl border border-warning-200 bg-warning-50/70 p-6 sm:p-8 dark:border-warning-500/30 dark:bg-warning-500/10"
        >
          <div className="flex items-start gap-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-100 text-warning-700 dark:bg-warning-500/20 dark:text-warning-300">
              <LockIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
                {t("permissionDeniedTitle")}
              </h1>
              <p className="text-sm leading-6 text-gray-700 dark:text-gray-300">
                {t("permissionDeniedBody")}
              </p>
              {isOrgManager && (
                <div className="pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={openCoordinatorModal}
                  >
                    {t("appointCoordinatorCta")}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Server Error */}
      {!detailQuery.isPending &&
        detailQuery.isError &&
        !accessRevoked &&
        !detailResource && (
          <section
            role="alert"
            className="rounded-2xl border border-error-200 bg-error-50/70 p-6 dark:border-error-500/30 dark:bg-error-500/10"
          >
            <div className="flex items-start gap-3">
              <AlertIcon
                className="mt-0.5 size-5 text-error-600 dark:text-error-400"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <h1 className="text-base font-semibold text-gray-900 dark:text-white">
                  {t("loadErrorTitle")}
                </h1>
                <p className="text-sm text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
                  {extractHandoverErrorMessage(
                    detailQuery.error,
                    t("loadErrorBody"),
                  )}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void detailQuery.refetch()}
                >
                  {t("retry")}
                </Button>
              </div>
            </div>
          </section>
        )}

      {/* Main Loaded Workspace */}
      {useParticipantView && participantView && handover && !accessRevoked && (
        <>
          {detailQuery.isError && (
            <BackgroundRefreshError retryLabel={t("retry")} onRetry={() => void detailQuery.refetch()}>
              {t("participant.refreshError")}
            </BackgroundRefreshError>
          )}
          <HandoverParticipantWorkspace projectId={projectId} organizationId={organizationId} handover={handover}
            view={participantView} qaSourceScope={detailResource?.detail.qaSourceScope}
            published={Boolean(publishedRevision)} publishedRevision={publishedRevision}
            etag={etag} capabilities={capabilities} currentUserId={currentUserId}
            membersById={membersById} readinessSummary={detailResource?.detail.readinessSummary}
            postAcceptanceWorkspace={detailResource?.detail.postAcceptanceWorkspace}
            accessRevoked={accessRevoked}
            canManage={canManage}
            busy={isQuickAccepting} actionError={quickActionError} onAccept={openConfirmReceiptModal}>
            <HandoverPublishedView projectId={projectId} handover={handover} publishedRevision={publishedRevision}
              etag={etag} capabilities={capabilities.filter((capability) => capability === "READ" || capability === "RECEIVE")}
              currentUserId={currentUserId} members={members} hidePackageAcceptance hideParticipantReceiveForms
              returnUrl={buildHandoverReturnUrl(projectId, handover.id, { section: "sources" })} />
          </HandoverParticipantWorkspace>
        </>
      )}
      {!useParticipantView && detailResource &&
        handover &&
        !accessRevoked &&
        (() => {
          const departingMember = membersById.get(handover.departingUserId);
          const coordinatorMember = membersById.get(handover.assignedLeaderId);
          const successorMember = handover.successorUserId
            ? membersById.get(handover.successorUserId)
            : undefined;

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
          const successorName = resolveMemberName(
            handover.successorUserId,
            membersById,
            t("status.unassignedSuccessor"),
          );

          const daysRemaining = computeUtcDaysRemaining(
            handover.targetCompletionDate,
          );
          const dueBadgeText =
            handover.status !== "OPEN" || daysRemaining === null
              ? null
              : daysRemaining < 0
                ? t("detail.dueOverdueDays", {
                    days: String(Math.abs(daysRemaining)),
                  })
                : daysRemaining === 0
                  ? t("detail.dueToday")
                  : t("detail.dueInDays", { days: String(daysRemaining) });

          const transferScope = detailResource.detail.taskTransfer;
          const hasExplicitTaskTransferScope =
            transferScope !== undefined || handover.progress !== undefined;
          const transferCount =
            transferScope?.selectedCount ??
            handover.progress?.selectedTaskCount ??
            0;
          const transferVerifiedCount =
            transferScope?.verifiedCount ??
            handover.progress?.verifiedTaskCount ??
            0;
          // Tasks finished or cancelled before transfer keep their assignee.
          const closedBeforeTransferCount =
            detailResource.detail.postAcceptanceWorkspace?.taskItems.filter(
              (task) => task.transferState === "SKIPPED",
            ).length ?? 0;
          const movedTaskCount = Math.max(
            0,
            transferCount - closedBeforeTransferCount,
          );
          const hasBlockingTransfer = (transferScope?.blockingCount ?? 0) > 0;
          const transferComplete = Boolean(
            hasExplicitTaskTransferScope &&
              transferCount > 0 &&
              transferVerifiedCount >= transferCount &&
              !hasBlockingTransfer,
          );

          const pinnedParticipantTasks = participantView?.tasks ?? [];
          const sourceTitleMap: Record<string, string> = {};
          for (const s of participantView?.sources ?? []) {
            sourceTitleMap[`${s.kind}:${s.id}`] = s.title;
            sourceTitleMap[s.id] = s.title;
          }

          const qaSourceScope = detailResource.detail.qaSourceScope;
          const publishedSources = (publishedRevision?.items ?? []).flatMap(
            (item) => (item.access === "AVAILABLE" ? item.sources : []),
          );
          const uniquePublishedSourceKeys = new Set(
            publishedSources.map((src) => `${src.kind}:${src.id}:${src.version}`),
          );
          const publishedSourceCount = qaSourceScope
            ? qaSourceScope.officialReadableCount +
              qaSourceScope.taskNoteReadableCount
            : uniquePublishedSourceKeys.size;
          const fallbackQaSources =
            publishedSources.length > 0 ? publishedSources : legacyPreviewSources;
          const hasOnlyTaskNoteSources =
            Boolean(publishedRevision) &&
            (qaSourceScope !== undefined
              ? qaSourceScope.officialReadableCount === 0 &&
                qaSourceScope.taskNoteReadableCount > 0
              : participantView
                ? participantView.sources.length > 0 &&
                  participantView.sources.every(
                    (src) => src.kind === "TASK_NOTE",
                  )
                : fallbackQaSources.length > 0 &&
                  fallbackQaSources.every((src) => src.kind === "TASK_NOTE") &&
                  publishedRevision!.items.every(
                    (item) => item.access === "AVAILABLE",
                  ) &&
                  !departingPreviewQuery.isPending &&
                  legacyPreviewSources.every((src) => src.kind === "TASK_NOTE"));

          const hasQaRoleAccess =
            !isCoordinatorRecoveryOnly &&
            (qaSourceScope !== undefined ||
              capabilities.includes("MANAGE") ||
              capabilities.includes("RECEIVE") ||
              Boolean(participantView) ||
              (Boolean(currentUserId) &&
                (currentUserId === handover.departingUserId ||
                  currentUserId === handover.successorUserId)));

          const canUseQa =
            Boolean(publishedRevision) &&
            handover.status !== "CANCELLED" &&
            hasQaRoleAccess;

          const packageAcceptedBySuccessor =
            handover.status === "COMPLETED" ||
            Boolean(handover.progress?.packageAccepted) ||
            Boolean(participantView?.packageAccepted) ||
            capabilities.includes("TRANSFER") ||
            detailResource.detail.canComplete;

          const step1Done =
            Boolean(publishedRevision) || handover.status === "COMPLETED";
          const step2Done = packageAcceptedBySuccessor;
          const step3NoTasks =
            hasExplicitTaskTransferScope &&
            transferCount === 0 &&
            !hasBlockingTransfer;
          const step3Done =
            handover.status === "COMPLETED" ||
            (step2Done &&
              !hasBlockingTransfer &&
              (detailResource.detail.canComplete ||
                transferComplete ||
                step3NoTasks));
          const step4Done = handover.status === "COMPLETED";

          const defaultStep: 1 | 2 | 3 | 4 =
            handover.status === "COMPLETED" || handover.status === "CANCELLED"
              ? 4
              : !step1Done
                ? 1
                : !step2Done
                  ? 2
                  : !step3Done
                    ? 3
                    : 4;
          const effectiveStep = selectedStep ?? defaultStep;

          const stepperItems = [
            {
              step: 1 as const,
              title: ts("step1Title"),
              subtitle: ts("step1Short"),
              done: step1Done,
            },
            {
              step: 2 as const,
              title: ts("step2Title"),
              subtitle: ts("step2Short"),
              done: step2Done,
            },
            {
              step: 3 as const,
              title: ts("step3Title"),
              subtitle: ts("step3Short"),
              done: step3Done,
              locked: !step2Done && handover.status === "OPEN",
            },
            {
              step: 4 as const,
              title: ts("step4Title"),
              subtitle: ts("step4Short"),
              done: step4Done,
            },
          ];

          const showAdvancedGovernance =
            isAdvancedMode || isCoordinatorRecoveryOnly;

          const openAdvancedTab = (tab: DetailTab) => {
            setActiveTab(tab);
            setIsAdvancedMode(true);
          };

          return (
            <>
              {detailQuery.isError && (
                <BackgroundRefreshError
                  retryLabel={t("retry")}
                  onRetry={() => void detailQuery.refetch()}
                >
                  {t("loadErrorBody")}
                </BackgroundRefreshError>
              )}

              {/* Compact Minimalist Header Card */}
              <header className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        color={statusBadgeColor(handover.status)}
                        size="sm"
                      >
                        {t(`status.${handover.status}`)}
                      </Badge>
                      {handover.overdue && handover.status === "OPEN" && (
                        <Badge color="error" size="sm">
                          {t("status.overdueBadge")}
                        </Badge>
                      )}
                      {viewerRolePill && (
                        <Badge color={viewerRolePill.color} size="sm">
                          {viewerRolePill.label}
                        </Badge>
                      )}
                      {showAdvancedGovernance && (
                        <>
                          <Badge
                            color={publishedRevision ? "success" : "light"}
                            size="sm"
                          >
                            {publishedRevision
                              ? t("status.publishedRev", {
                                  number: String(publishedRevision.number),
                                })
                              : t("status.unpublishedDraft", {
                                  version: String(handover.draftVersion),
                                })}
                          </Badge>
                          <span className="text-xs text-gray-600 tabular-nums dark:text-gray-400">
                            {t("detail.compactVersionMeta", {
                              version: String(handover.version),
                              epoch: String(handover.assignmentVersion),
                            })}
                          </span>
                        </>
                      )}
                      {detailQuery.isFetching && !detailQuery.isPending && (
                        <UpdatingStatus>{t("refreshing")}</UpdatingStatus>
                      )}
                    </div>

                    <h1 className="text-lg font-semibold tracking-tight text-gray-900 [overflow-wrap:anywhere] sm:text-xl dark:text-white">
                      {handover.title}
                    </h1>
                  </div>

                  {/* Clean Action Toolbar */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canUseQa && (
                      <Button
                        type="button"
                        variant={isQaDrawerOpen ? "primary" : "outline"}
                        size="sm"
                        className="min-h-9 !px-3 !py-2 !text-xs"
                        startIcon={<ChatIcon className="size-3.5" />}
                        onClick={() => setIsQaDrawerOpen(true)}
                      >
                        {ts("askAiDrawerCta")}
                      </Button>
                    )}

                    {!isCoordinatorRecoveryOnly && (
                      <Button
                        type="button"
                        variant={isAdvancedMode ? "primary" : "outline"}
                        size="sm"
                        className="min-h-9 !px-3 !py-2 !text-xs"
                        startIcon={<SlidersIcon className="size-3.5" />}
                        onClick={() => setIsAdvancedMode((prev) => !prev)}
                      >
                        {isAdvancedMode
                          ? ts("advancedModeOn")
                          : ts("advancedModeOff")}
                      </Button>
                    )}

                    {!canManage &&
                      isOrgManager &&
                      handover.status === "OPEN" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-9 !px-3 !py-2 !text-xs"
                          onClick={openCoordinatorModal}
                        >
                          {t("detail.changeCoordinatorCta")}
                        </Button>
                      )}

                    {canManage && handover.status === "OPEN" && (
                      <div ref={moreMenuRef} className="relative">
                        <button
                          type="button"
                          aria-label={t("detail.moreActionsAria")}
                          aria-haspopup="menu"
                          aria-expanded={moreMenuOpen}
                          onClick={() => setMoreMenuOpen((prev) => !prev)}
                          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg bg-white text-gray-600 shadow-theme-xs ring-1 ring-inset ring-gray-300 transition-colors hover:bg-gray-50 hover:text-gray-900 focus-visible:ring-3 focus-visible:ring-brand-500/20 focus-visible:outline-none dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-gray-700 dark:hover:text-white"
                        >
                          <HorizontaLDots
                            className="size-4.5"
                            aria-hidden="true"
                          />
                        </button>

                        {moreMenuOpen && (
                          <div
                            role="menu"
                            aria-label={t("detail.moreActionsAria")}
                            className="absolute end-0 top-full z-30 mt-1.5 w-56 overflow-hidden rounded-xl border border-gray-200 bg-white p-1.5 shadow-theme-xl ring-1 ring-gray-950/5 dark:border-gray-700 dark:bg-gray-900 dark:ring-white/10"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={openMetadataModal}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
                            >
                              <PencilIcon
                                className="size-4 shrink-0 text-gray-400"
                                aria-hidden="true"
                              />
                              <span>{t("detail.editMetadataCta")}</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={openSuccessorModal}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
                            >
                              <UserCircleIcon
                                className="size-4 shrink-0 text-gray-400"
                                aria-hidden="true"
                              />
                              <span>{t("detail.assignSuccessorCta")}</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={openCoordinatorModal}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
                            >
                              <GroupIcon
                                className="size-4 shrink-0 text-gray-400"
                                aria-hidden="true"
                              />
                              <span>{t("detail.changeCoordinatorCta")}</span>
                            </button>

                            <div
                              role="separator"
                              className="my-1 border-t border-gray-100 dark:border-gray-800"
                            />

                            <button
                              type="button"
                              role="menuitem"
                              onClick={openCancelModal}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-start text-xs font-medium text-error-600 transition-colors hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                            >
                              <CloseLineIcon
                                className="size-4 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{t("detail.cancelCta")}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact Single-Row Transition Roles & Target Date Strip */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-gray-100 pt-3.5 text-xs dark:border-gray-800">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {/* A -> B Flow */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center gap-2">
                        <ParticipantAvatar
                          member={departingMember}
                          fallbackName={departingName}
                          tone="departing"
                        />
                        <div className="min-w-0">
                          <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                            {t("detail.cardDepartingLabel")}
                          </span>
                          <span className="block font-semibold text-gray-900 dark:text-white">
                            {departingName}
                          </span>
                        </div>
                      </div>

                      <ArrowRightIcon
                        className="size-4 shrink-0 text-gray-400 rtl:rotate-180"
                        aria-hidden="true"
                      />

                      <div className="inline-flex items-center gap-2">
                        {handover.successorUserId ? (
                          <ParticipantAvatar
                            member={successorMember}
                            fallbackName={successorName}
                            tone="successor"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-gray-300 text-gray-400 dark:border-gray-600"
                          >
                            <UserCircleIcon className="size-4.5" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-gray-500 dark:text-gray-400">
                              {t("detail.cardSuccessorLabel")}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                aria-label={t("detail.assignSuccessorCta")}
                                onClick={openSuccessorModal}
                                className="cursor-pointer font-medium text-brand-600 hover:underline dark:text-brand-400"
                              >
                                {handover.successorUserId
                                  ? t("detail.cardChangeShort")
                                  : t("detail.cardAssignShort")}
                              </button>
                            )}
                          </div>
                          <span
                            className={`block font-semibold ${
                              handover.successorUserId
                                ? "text-gray-900 dark:text-white"
                                : "text-warning-700 dark:text-warning-300"
                            }`}
                          >
                            {successorName}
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
                      <ParticipantAvatar
                        member={coordinatorMember}
                        fallbackName={coordinatorName}
                        tone="coordinator"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-gray-500 dark:text-gray-400">
                            {t("detail.cardCoordinatorLabel")}
                          </span>
                          {(canManage ||
                            (isOrgManager && handover.status === "OPEN")) && (
                            <button
                              type="button"
                              aria-label={t("detail.changeCoordinatorCta")}
                              onClick={openCoordinatorModal}
                              className="cursor-pointer font-medium text-brand-600 hover:underline dark:text-brand-400"
                            >
                              {t("detail.cardChangeShort")}
                            </button>
                          )}
                        </div>
                        <span className="block font-medium text-gray-800 dark:text-gray-200">
                          {coordinatorName}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Target Date */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                    <CalenderIcon
                      className="size-4 shrink-0 text-gray-500 dark:text-gray-400"
                      aria-hidden="true"
                    />
                    <span className="text-gray-500 dark:text-gray-400">
                      {t("detail.cardReadinessLabel")}:
                    </span>
                    <span className="font-semibold whitespace-nowrap text-gray-900 dark:text-white">
                      {formatUtcDate(
                        handover.targetCompletionDate,
                        localeCode,
                      )}
                    </span>
                    {dueBadgeText && (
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
                        {dueBadgeText}
                      </Badge>
                    )}
                  </div>
                </div>
              </header>

              {/* Inline Action Feedback Banners */}
              {quickActionError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-xs font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
                >
                  <AlertIcon className="size-4 shrink-0" />
                  <span>{quickActionError}</span>
                </div>
              )}

              {quickActionSuccess && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-xs font-medium text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
                >
                  <CheckCircleIcon className="size-4 shrink-0" />
                  <span>{quickActionSuccess}</span>
                </div>
              )}

              {/* ================================================================= */}
              {/* MODE A: MINIMALIST 4-STEP GUIDED VIEW (DEFAULT)                   */}
              {/* ================================================================= */}
              {!showAdvancedGovernance && (
                <div className="space-y-4">
                  <HandoverStepProgressBar
                    steps={stepperItems}
                    activeStep={effectiveStep}
                    onSelectStep={setSelectedStep}
                    navAriaLabel={ts("progressNavAria")}
                  />

                  {/* Compact Leader Readiness Strip */}
                  {detailResource.detail.readinessSummary && (() => {
                    const rs = detailResource.detail.readinessSummary;
                    const sourceAlerts = rs.driftedSourceCount + rs.revokedSourceCount;
                    const notesDone =
                      rs.selectedTaskCount > 0 &&
                      rs.tasksWithNotesCount >= rs.selectedTaskCount;
                    const notesMissing =
                      rs.selectedTaskCount > 0 &&
                      rs.tasksWithNotesCount < rs.selectedTaskCount;
                    const understoodDone =
                      rs.totalItemCount > 0 &&
                      rs.understoodItemCount >= rs.totalItemCount;
                    return (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200/90 bg-white px-4 py-2.5 text-xs shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
                        <span className="font-semibold text-gray-700 dark:text-gray-300">
                          {ts("readinessLabel")}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium tabular-nums ${
                            notesDone
                              ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                              : notesMissing
                                ? "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300"
                                : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                          }`}
                        >
                          {ts("readinessNotes", {
                            done: String(rs.tasksWithNotesCount),
                            total: String(rs.selectedTaskCount),
                          })}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium tabular-nums ${
                            understoodDone
                              ? "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                              : rs.clarificationItemCount > 0
                                ? "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300"
                                : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                          }`}
                        >
                          {ts("readinessUnderstood", {
                            done: String(rs.understoodItemCount),
                            total: String(rs.totalItemCount),
                          })}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium tabular-nums ${
                            rs.openFollowUpCount > 0
                              ? "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300"
                              : "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
                          }`}
                        >
                          {ts("readinessOpenClarifications", {
                            count: String(rs.openFollowUpCount),
                          })}
                        </span>
                        {sourceAlerts > 0 && (
                          <Badge color="warning" size="sm">
                            {ts("readinessSourceAlert", {
                              count: String(sourceAlerts),
                            })}
                          </Badge>
                        )}
                      </div>
                    );
                  })()}

                  {/* Advisory AI Handover Copilot Entry Banner (when enabled for project) */}
                  {canUseCopilot && handover.status !== "CANCELLED" && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200/80 bg-brand-50/40 px-4 py-3 text-xs dark:border-brand-500/30 dark:bg-brand-500/10">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                          <ShootingStarIcon
                            className="size-4"
                            aria-hidden="true"
                          />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-gray-900 dark:text-white">
                            {tCopilot("workspaceTab.modeABannerTitle")}
                          </p>
                          <p className="text-gray-600 dark:text-gray-300">
                            {tCopilot("workspaceTab.modeABannerBody")}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => openAdvancedTab("copilot")}
                      >
                        {tCopilot("workspaceTab.modeABannerCta")}
                      </Button>
                    </div>
                  )}

                  {/* STEP 1: Prepare & Publish Package */}
                  {effectiveStep === 1 && (
                    <section className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-theme-xs sm:p-6 dark:border-gray-800 dark:bg-gray-900">
                      {!publishedRevision ? (
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                              {ts("step1ReadyTitle")}
                            </h2>
                            <p className="max-w-2xl text-sm leading-6 text-gray-600 dark:text-gray-400">
                              {ts("step1ReadyDesc")}
                            </p>
                          </div>
                          {canManage && (
                            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                isLoading={isAutoBundling || isRunningPreflight}
                                onClick={handleOpenAutoBundlePreflight}
                              >
                                {isAutoBundling
                                  ? t5("autoBundling")
                                  : t5("autoBundleCta")}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openAdvancedTab("draft")}
                              >
                                {ts("openDraftEditorCta")}
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-start gap-3">
                              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400">
                                <CheckCircleIcon className="size-5" />
                              </span>
                              <div className="min-w-0 space-y-1">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                  {ts("step1DoneTitle", {
                                    number: String(publishedRevision.number),
                                  })}
                                </h2>
                                <p className="text-sm text-gray-600 tabular-nums dark:text-gray-400">
                                  {ts("step1DoneDesc", {
                                    tasks: String(transferCount),
                                    sources: String(publishedSourceCount),
                                  })}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {canManage && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  isLoading={isAutoBundling || isRunningPreflight}
                                  onClick={handleOpenAutoBundlePreflight}
                                >
                                  {isAutoBundling
                                    ? t5("autoBundling")
                                    : t5("resyncBundleCta")}
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                endIcon={
                                  <ArrowRightIcon className="size-3.5 rtl:rotate-180" />
                                }
                                onClick={() => setSelectedStep(2)}
                              >
                                {ts("nextStepCta", { step: "2" })}
                              </Button>
                            </div>
                          </div>

                          {!handover.successorUserId && canManage && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50/70 px-4 py-3 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
                              <span>{ts("step1NeedSuccessorHint")}</span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={openSuccessorModal}
                              >
                                {t("detail.assignSuccessorCta")}
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )}

                  {/* STEP 2: Review Package, Ask AI & Confirm Receipt */}
                  {effectiveStep === 2 && (
                    <div className="space-y-4">
                      {/* Focused Step 2 Status & Primary Action Banner */}
                      <section className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            {!handover.successorUserId ? (
                              <>
                                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                  {ts("step2PendingSuccessorTitle")}
                                </h2>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                  {ts("step2PendingSuccessorDesc")}
                                </p>
                              </>
                            ) : step2Done ? (
                              <>
                                <div className="flex items-center gap-2">
                                  <CheckCircleIcon className="size-5 shrink-0 text-success-600 dark:text-success-400" />
                                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                    {ts("step2DoneTitle", {
                                      successor: successorName,
                                    })}
                                  </h2>
                                </div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                  {ts("step2DoneDesc")}
                                </p>
                              </>
                            ) : canReceive ? (
                              <>
                                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                  {ts("step2ActionTitle")}
                                </h2>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                  {ts("step2ActionDesc")}
                                </p>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="size-2.5 shrink-0 rounded-full bg-warning-500"
                                  />
                                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                    {ts("step2WaitingTitle", {
                                      successor: successorName,
                                    })}
                                  </h2>
                                </div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                  {ts("step2WaitingDesc", {
                                    successor: successorName,
                                  })}
                                </p>
                              </>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {!handover.successorUserId && canManage && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={openSuccessorModal}
                              >
                                {t("detail.assignSuccessorCta")}
                              </Button>
                            )}

                            {handover.successorUserId &&
                              canReceive &&
                              !step2Done &&
                              (participantView?.canQuickAccept ?? true) && (
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  isLoading={isQuickAccepting}
                                  onClick={openConfirmReceiptModal}
                                >
                                  {isQuickAccepting
                                    ? t5("quickAccepting")
                                    : t5("quickAcceptCta")}
                                </Button>
                              )}

                            {canUseQa && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                startIcon={<ChatIcon className="size-3.5" />}
                                onClick={() => setIsQaDrawerOpen(true)}
                              >
                                {t5("toggleAiChatShow")}
                              </Button>
                            )}

                            {step2Done && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                endIcon={
                                  <ArrowRightIcon className="size-3.5 rtl:rotate-180" />
                                }
                                onClick={() => setSelectedStep(3)}
                              >
                                {ts("nextStepCta", { step: "3" })}
                              </Button>
                            )}
                          </div>
                        </div>
                      </section>

                      {/* Immutable Published Package Snapshot (never leaks post-publish live preview items) */}
                      {publishedRevision && (
                        <HandoverPublishedView
                          projectId={projectId}
                          handover={handover}
                          publishedRevision={publishedRevision}
                          etag={etag}
                          capabilities={capabilities}
                          currentUserId={currentUserId}
                          members={members}
                          returnUrl={buildHandoverReturnUrl(
                            projectId,
                            handover.id,
                            { tab: "published" },
                          )}
                        />
                      )}
                    </div>
                  )}

                  {/* STEP 3: Transfer Unfinished Tasks (Unlocked strictly after Step 2 per SEC-AUTH-009) */}
                  {effectiveStep === 3 && (
                    <section className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-theme-xs sm:p-6 dark:border-gray-800 dark:bg-gray-900">
                      {!step2Done && handover.status === "OPEN" ? (
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-300">
                              <LockIcon className="size-5" />
                            </span>
                            <div className="min-w-0 space-y-1">
                              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                {ts("step3LockedTitle")}
                              </h2>
                              <p className="max-w-2xl text-sm text-gray-600 dark:text-gray-400">
                                {ts("step3LockedDesc", {
                                  successor: successorName,
                                })}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedStep(2)}
                          >
                            {ts("goToStepCta", { step: "2" })}
                          </Button>
                        </div>
                      ) : step3NoTasks ? (
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400">
                              <CheckCircleIcon className="size-5" />
                            </span>
                            <div className="min-w-0 space-y-1">
                              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                {ts("step3NoTasksTitle")}
                              </h2>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {ts("step3NoTasksDesc")}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            endIcon={
                              <ArrowRightIcon className="size-3.5 rtl:rotate-180" />
                            }
                            onClick={() => setSelectedStep(4)}
                          >
                            {ts("nextStepCta", { step: "4" })}
                          </Button>
                        </div>
                      ) : transferComplete ? (
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400">
                              <CheckCircleIcon className="size-5" />
                            </span>
                            <div className="min-w-0 space-y-1">
                              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                {movedTaskCount === 0
                                  ? ts("step3NoTasksTitle")
                                  : ts(
                                      closedBeforeTransferCount > 0
                                        ? "step3DoneSomeTitle"
                                        : "step3DoneTitle",
                                      {
                                        count: String(movedTaskCount),
                                        successor: successorName,
                                      },
                                    )}
                              </h2>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {closedBeforeTransferCount > 0
                                  ? ts("step3DoneClosedDesc", {
                                      count: String(closedBeforeTransferCount),
                                    })
                                  : ts("step3DoneDesc")}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openAdvancedTab("tasks")}
                            >
                              {ts("openTransferDetailsCta")}
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              endIcon={
                                <ArrowRightIcon className="size-3.5 rtl:rotate-180" />
                              }
                              onClick={() => setSelectedStep(4)}
                            >
                              {ts("nextStepCta", { step: "4" })}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 space-y-1">
                              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                {handoverTaskCount > 0
                                  ? ts("step3ReadyTitle", {
                                      count: String(handoverTaskCount),
                                      successor: successorName,
                                    })
                                  : ts("step3ReviewTitle")}
                              </h2>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {handoverTaskCount === 0
                                  ? ts("step3ReviewDesc")
                                  : canTransfer
                                    ? ts("step3ReadyDesc", {
                                        successor: successorName,
                                      })
                                    : ts("step3WaitingLeaderDesc", {
                                        coordinator: coordinatorName,
                                      })}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {canTransfer &&
                                Boolean(handover.successorUserId) &&
                                handoverTaskCount > 0 && (
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    isLoading={isQuickTransferring}
                                    onClick={openConfirmTransferModal}
                                  >
                                    {isQuickTransferring
                                      ? t5("quickTransferring")
                                      : t5("quickTransferCta", {
                                          count: String(handoverTaskCount),
                                          successor: successorName,
                                        })}
                                  </Button>
                                )}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openAdvancedTab("tasks")}
                              >
                                {ts("openTransferDetailsCta")}
                              </Button>
                            </div>
                          </div>

                          {pinnedParticipantTasks.length > 0 && (
                            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200/80 bg-gray-50/40 dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-800/30">
                              {pinnedParticipantTasks.map((task) => (
                                <div
                                  key={task.id}
                                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <TaskIcon className="size-4 shrink-0 text-brand-600 dark:text-brand-400" />
                                    <span className="shrink-0 font-mono text-xs font-semibold whitespace-nowrap text-gray-800 tabular-nums dark:text-gray-200">
                                      {task.key}
                                    </span>
                                    <span className="truncate font-medium text-gray-900 dark:text-white">
                                      {task.title}
                                    </span>
                                  </div>
                                  <Badge color="warning" size="sm">
                                    {formatHandoverTaskStatus(
                                      task.status,
                                      localeCode,
                                    )}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )}

                  {/* STEP 4: Final Completion & Post-Handover Follow-ups */}
                  {effectiveStep === 4 && (
                    <div className="space-y-4">
                      <section className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-theme-xs sm:p-6 dark:border-gray-800 dark:bg-gray-900">
                        {handover.status === "COMPLETED" ? (
                          <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400">
                              <CheckCircleIcon className="size-5" />
                            </span>
                            <div className="min-w-0 space-y-1">
                              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                {ts("step4CompletedTitle")}
                              </h2>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {ts("step4CompletedDesc")}
                              </p>
                            </div>
                          </div>
                        ) : handover.status === "CANCELLED" ? (
                          <div className="space-y-1">
                            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                              {ts("step4CancelledTitle")}
                            </h2>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                              {ts("step4CancelledDesc")}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0 space-y-1">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                                  {ts("step4ChecklistTitle")}
                                </h2>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                  {detailResource.detail.canComplete
                                    ? ts("step4ReadyDesc")
                                    : ts("step4BlockedDesc")}
                                </p>
                              </div>
                              {canManage && (
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  startIcon={
                                    <CheckCircleIcon className="size-4" />
                                  }
                                  disabled={!detailResource.detail.canComplete}
                                  onClick={openCompleteModal}
                                >
                                  {t("detail.completeCta")}
                                </Button>
                              )}
                            </div>

                            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200/80 bg-gray-50/40 text-sm dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-800/30">
                              {[
                                {
                                  key: "pub",
                                  done: step1Done,
                                  label: ts("step4CheckPublished"),
                                  targetStep: 1 as const,
                                },
                                {
                                  key: "acc",
                                  done: step2Done,
                                  label: ts("step4CheckAccepted", {
                                    successor: successorName,
                                  }),
                                  targetStep: 2 as const,
                                },
                                {
                                  key: "tr",
                                  done: step3Done,
                                  label: ts("step4CheckTransfers", {
                                    done: String(
                                      step2Done
                                        ? transferComplete
                                          ? transferCount
                                          : transferVerifiedCount
                                        : 0,
                                    ),
                                    total: String(transferCount),
                                  }),
                                  targetStep: 3 as const,
                                },
                              ].map((row) => (
                                <li
                                  key={row.key}
                                  className="flex items-center justify-between gap-3 px-4 py-3"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      aria-hidden="true"
                                      className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                                        row.done
                                          ? "bg-success-600 text-white"
                                          : "bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                                      }`}
                                    >
                                      {row.done ? (
                                        <CheckLineIcon className="size-3" />
                                      ) : (
                                        <span className="size-1.5 rounded-full bg-current" />
                                      )}
                                    </span>
                                    <span
                                      className={
                                        row.done
                                          ? "font-medium text-gray-900 dark:text-white"
                                          : "text-gray-600 dark:text-gray-400"
                                      }
                                    >
                                      {row.label}
                                    </span>
                                  </div>
                                  {!row.done && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedStep(row.targetStep)
                                      }
                                      className="cursor-pointer text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                                    >
                                      {ts("goToStepCta", {
                                        step: String(row.targetStep),
                                      })}
                                    </button>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </section>

                      {handover.status === "COMPLETED" && (
                        <HandoverFollowUpsPanel
                          projectId={projectId}
                          handoverId={handover.id}
                          handoverStatus={handover.status}
                          capabilities={capabilities}
                          currentUserId={currentUserId}
                          membersById={membersById}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ================================================================= */}
              {/* MODE B: ADVANCED GOVERNANCE V2 TABS (PROGRESSIVE DISCLOSURE)      */}
              {/* ================================================================= */}
              {showAdvancedGovernance && (
                <div className="space-y-4">
                  {/* Workspace Section Tabs */}
                  <nav
                    aria-label={t("detail.tabsAriaLabel")}
                    className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-gray-200/80 bg-white p-1 shadow-theme-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-gray-800 dark:bg-gray-900"
                  >
                    {(
                      [
                        {
                          id: "published" as const,
                          label: t("detail.tabPublished"),
                          icon: BookOpenIcon,
                        },
                        ...(canUseCopilot
                          ? [
                              {
                                id: "copilot" as const,
                                label: tCopilot("workspaceTab.label"),
                                icon: ShootingStarIcon,
                              },
                            ]
                          : []),
                        ...(capabilities.includes("MANAGE") &&
                        handover.status === "OPEN"
                          ? [
                              {
                                id: "draft" as const,
                                label: t("detail.tabDraft"),
                                icon: DocsIcon,
                              },
                            ]
                          : []),
                        ...(!isCoordinatorRecoveryOnly
                          ? [
                              {
                                id: "tasks" as const,
                                label: t("detail.tabTasks"),
                                icon: TaskIcon,
                              },
                              ...(handover.status !== "CANCELLED" &&
                              hasQaRoleAccess
                                ? [
                                    {
                                      id: "qa" as const,
                                      label: t("detail.tabQa"),
                                      icon: ChatIcon,
                                    },
                                  ]
                                : []),
                              {
                                id: "followups" as const,
                                label: t("detail.tabFollowUps"),
                                icon: HandShakeIcon,
                              },
                            ]
                          : []),
                      ] as const
                    ).map((tab) => {
                      const TabIcon = tab.icon;
                      const isSelected = resolvedTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 lg:gap-2 lg:px-3.5 lg:text-sm ${
                            isSelected
                              ? "bg-brand-50 text-brand-700 shadow-theme-xs ring-1 ring-brand-200/80 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800/60 dark:hover:text-gray-200"
                          }`}
                        >
                          <TabIcon
                            className={`size-4 shrink-0 ${
                              isSelected
                                ? "text-brand-600 dark:text-brand-400"
                                : "text-gray-500 dark:text-gray-400"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </nav>

                  {/* Tab Panels */}
                  {resolvedTab === "published" && (
                    <HandoverPublishedView
                      projectId={projectId}
                      handover={handover}
                      publishedRevision={publishedRevision}
                      etag={etag}
                      capabilities={capabilities}
                      currentUserId={currentUserId}
                      members={members}
                      returnUrl={buildHandoverReturnUrl(
                        projectId,
                        handover.id,
                        { tab: "published" },
                      )}
                    />
                  )}

                  {resolvedTab === "copilot" && canUseCopilot && (
                    <HandoverCopilotWorkspace
                      userId={currentUserId}
                      organizationId={organizationId}
                      projectId={projectId}
                      handover={handover}
                      localeCode={localeCode}
                      onJumpToAccept={() => {
                        setIsAdvancedMode(false);
                        setSelectedStep(2);
                      }}
                      onJumpToTasks={() => setActiveTab("tasks")}
                      onJumpToChecklist={() => setActiveTab("published")}
                      onJumpToFollowUps={() => setActiveTab("followups")}
                    />
                  )}

                  {resolvedTab === "draft" &&
                    capabilities.includes("MANAGE") && (
                      <HandoverDraftEditor
                        projectId={projectId}
                        handoverId={handover.id}
                        handoverEtag={etag}
                        isOpenStatus={handover.status === "OPEN"}
                        publishedRevision={publishedRevision}
                        currentUserId={currentUserId}
                        members={members}
                        onRevisionPublished={() => {
                          setActiveTab("published");
                          setSelectedStep(2);
                        }}
                      />
                    )}

                  {resolvedTab === "tasks" && (
                    <HandoverTaskTransfersPanel
                      projectId={projectId}
                      handover={handover}
                      etag={etag}
                      capabilities={capabilities}
                      postAcceptanceWorkspace={
                        detailResource.detail.postAcceptanceWorkspace
                      }
                      returnUrl={buildHandoverReturnUrl(
                        projectId,
                        handover.id,
                        { tab: "tasks" },
                      )}
                    />
                  )}

                  {resolvedTab === "qa" &&
                    handover.status !== "CANCELLED" &&
                    hasQaRoleAccess && (
                      <HandoverQaPanel
                        projectId={projectId}
                        organizationId={organizationId}
                        currentUserId={currentUserId}
                        handover={handover}
                        actorRole="COORDINATOR"
                        variant="chat"
                        sourceTitles={sourceTitleMap}
                        sourceCount={publishedSourceCount}
                        hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
                        session={coordinatorQaSession}
                        onJumpSources={() => setActiveTab("published")}
                      />
                    )}

                  {resolvedTab === "followups" && (
                    <HandoverFollowUpsPanel
                      projectId={projectId}
                      handoverId={handover.id}
                      handoverStatus={handover.status}
                      capabilities={capabilities}
                      currentUserId={currentUserId}
                      membersById={membersById}
                    />
                  )}
                </div>
              )}

              {/* Single Slide-Over Cited AI Q&A Drawer */}
              {canUseQa && (
                <HandoverQaDrawer
                  isOpen={isQaDrawerOpen}
                  onClose={() => setIsQaDrawerOpen(false)}
                  title={ts("qaDrawerTitle")}
                  closeLabel={ts("qaDrawerClose")}
                  projectId={projectId}
                  organizationId={organizationId}
                  currentUserId={currentUserId}
                  handover={handover}
                  actorRole="COORDINATOR"
                  sourceTitles={sourceTitleMap}
                  sourceCount={publishedSourceCount}
                  hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
                  session={coordinatorQaSession}
                  onJumpSources={() => {
                    setIsQaDrawerOpen(false);
                    openAdvancedTab("published");
                  }}
                />
              )}
            </>
          );
        })()}

      {/* Confirm Receipt / Quick Transfer Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmHandoverAction !== null && Boolean(handover)}
        tone={confirmHandoverAction === "transfer" ? "warning" : "primary"}
        title={
          confirmHandoverAction === "transfer"
            ? t5("confirmTransferModalTitle")
            : t5("confirmReceiptModalTitle")
        }
        targetLabel={handover?.title}
        description={
          handover && confirmHandoverAction
            ? confirmHandoverAction === "transfer"
              ? t5("confirmTransferModalDescription", {
                  count: handoverTaskCount,
                  title: handover.title,
                  successor: handoverSuccessorName,
                })
              : t5("confirmReceiptModalDescription", {
                  count: handoverTaskCount,
                  title: handover.title,
                  successor: handoverSuccessorName,
                })
            : ""
        }
        confirmLabel={
          confirmHandoverAction === "transfer"
            ? t5("confirmTransferModalConfirmCta")
            : t5("confirmReceiptModalConfirmCta")
        }
        pendingLabel={
          confirmHandoverAction === "transfer"
            ? t5("quickTransferring")
            : t5("quickAccepting")
        }
        cancelLabel={t("createModal.cancel")}
        pending={
          confirmHandoverAction === "transfer"
            ? isQuickTransferring
            : isQuickAccepting
        }
        error={confirmHandoverError}
        testId={
          confirmHandoverAction === "transfer"
            ? "handover-quick-transfer-confirm-modal"
            : "handover-confirm-receipt-modal"
        }
        onConfirm={() => {
          if (confirmHandoverAction === "transfer") {
            void handleQuickTransferNow(handoverSuccessorName);
          } else if (confirmHandoverAction === "accept") {
            void handleQuickAcceptNow();
          }
        }}
        onCancel={closeConfirmHandoverModal}
      />

      {/* G01 Preflight Confirmation Modal (Step 1 Auto-bundle / Re-sync) */}
      <HandoverDialogShell
        isOpen={isPreflightModalOpen}
        onClose={() => {
          if (isAutoBundling) return;
          setIsPreflightModalOpen(false);
        }}
        title={tPreflight("modalTitle")}
        description={tPreflight("modalDesc")}
        closeLabel={t("createModal.closeDialog")}
        size="lg"
        disableClose={isAutoBundling}
        icon={<DocsIcon className="size-5" />}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAutoBundling}
              onClick={() => setIsPreflightModalOpen(false)}
            >
              {t("createModal.cancel")}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isAutoBundling}
                onClick={() => {
                  setIsPreflightModalOpen(false);
                  setActiveTab("draft");
                  setIsAdvancedMode(true);
                }}
              >
                {tPreflight("openFullDraftCta")}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={isAutoBundling}
                disabled={
                  isRunningPreflight ||
                  !preflightResult ||
                  preflightResult.hardBlockers.length > 0 ||
                  (preflightResult.warnings.length > 0 && !preflightWarningsAck)
                }
                onClick={() => void handleConfirmAutoBundlePublish()}
              >
                {isAutoBundling
                  ? t5("autoBundling")
                  : tPreflight("confirmPublishCta")}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          {preflightError && preflightResult && !preflightIsStale && (
            <div
              role="alert"
              className="rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs font-medium text-error-700 [overflow-wrap:anywhere] dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
            >
              {preflightError}
            </div>
          )}
          <HandoverPreflightPanel
            projectId={projectId}
            preflight={preflightResult}
            isLoading={isRunningPreflight}
            errorMessage={preflightResult ? null : preflightError}
            isStaleError={preflightIsStale}
            warningsAcknowledged={preflightWarningsAck}
            onWarningsAcknowledgedChange={handlePreflightWarningsAckChange}
            onRerunPreflight={() => void runPreflightCheck()}
            onOpenFullDraft={() => {
              setIsPreflightModalOpen(false);
              setActiveTab("draft");
              setIsAdvancedMode(true);
            }}
            returnUrl={buildHandoverReturnUrl(projectId, handoverId)}
          />
        </div>
      </HandoverDialogShell>

      {/* Lifecycle Governance Modals */}
      <HandoverDialogShell
        isOpen={modalMode !== null}
        onClose={() => {
          if (isSavingSuccessor) return;
          setModalMode(null);
        }}
        title={modalTitle}
        description={modalDesc}
        closeLabel={t("createModal.closeDialog")}
        size="md"
        destructive={modalMode === "cancel"}
        disableClose={isSavingSuccessor}
        icon={
          modalMode === "cancel" ? (
            <AlertIcon className="size-5" />
          ) : modalMode === "successor" ? (
            <UserCircleIcon className="size-5" />
          ) : modalMode === "coordinator" ? (
            <GroupIcon className="size-5" />
          ) : (
            <HandShakeIcon className="size-5" />
          )
        }
      >
        {modalMode === "metadata" && handover && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              const parsedDate = new Date(`${editDate}T00:00:00.000Z`);
              if (
                editTitle.trim().length < 3 ||
                Number.isNaN(parsedDate.getTime())
              ) {
                setModalError(t("createModal.validationTitle"));
                return;
              }
              try {
                await updateMetaMutation.mutateAsync({
                  etag,
                  input: {
                    title: editTitle.trim(),
                    targetCompletionDate: parsedDate.toISOString(),
                  },
                });
                setModalMode(null);
              } catch (err) {
                setModalError(
                  extractHandoverErrorMessage(err, t("detail.metadataUpdateFailed")),
                );
              }
            }}
            className="space-y-4"
          >
            {modalError && (
              <div
                role="alert"
                className="rounded-xl bg-error-50 p-3 text-xs text-error-700 dark:bg-error-500/10 dark:text-error-300"
              >
                {modalError}
              </div>
            )}
            <div>
              <label
                htmlFor="handover-edit-title"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("createModal.titleLabel")}
              </label>
              <input
                id="handover-edit-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 shadow-theme-xs focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="handover-edit-target-date"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("createModal.targetDateLabel")}
              </label>
              <HandoverDatePicker
                id="handover-edit-target-date"
                value={editDate}
                onChange={setEditDate}
                placeholder={t("createModal.targetDatePlaceholder")}
                dialogLabel={t("createModal.calendarDialogLabel")}
                todayLabel={t("createModal.calendarToday")}
                prevMonthLabel={t("createModal.calendarPrevMonth")}
                nextMonthLabel={t("createModal.calendarNextMonth")}
                utcNoteLabel={t("createModal.calendarUtcNote")}
              />
            </div>
            <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalMode(null)}
              >
                {t("createModal.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={updateMetaMutation.isPending}
              >
                {t("detail.saveMetadata")}
              </Button>
            </div>
          </form>
        )}

        {modalMode === "successor" && handover && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              if (!successorReason.trim()) {
                setModalError(t("detail.successorReasonRequired"));
                return;
              }
              const cleanSuccessor = nextSuccessorId.trim() || null;
              if (
                cleanSuccessor &&
                cleanSuccessor === handover.departingUserId
              ) {
                setModalError(t("createModal.validationSamePerson"));
                return;
              }

              try {
                await ensureProjectMemberBeforeHandover({
                  successorUserId: cleanSuccessor,
                  activeProjectUserIds: successorActiveProjectIds,
                  addProjectMember: (uid) =>
                    addProjectMemberMutation.mutateAsync(uid),
                });
              } catch (err) {
                setModalError(
                  extractHandoverErrorMessage(
                    err,
                    t("createModal.autoAddMemberFailed"),
                  ),
                );
                return;
              }

              try {
                await setSuccessorMutation.mutateAsync({
                  etag,
                  input: {
                    successorUserId: cleanSuccessor,
                    reason: successorReason.trim(),
                  },
                });
                setModalMode(null);
              } catch (err) {
                setModalError(
                  extractHandoverErrorMessage(err, t("detail.successorUpdateFailed")),
                );
              }
            }}
            className="space-y-4"
          >
            {modalError && (
              <div
                role="alert"
                className="rounded-xl bg-error-50 p-3 text-xs text-error-700 dark:bg-error-500/10 dark:text-error-300"
              >
                {modalError}
              </div>
            )}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="handover-detail-successor"
                  className="block text-sm font-medium text-gray-800 dark:text-gray-200"
                >
                  {t("createModal.successorLabel")}
                </label>
                <Badge color="light" size="sm">
                  {t("createModal.optionalBadge")}
                </Badge>
              </div>
              {successorOptions.length > 0 ||
              activeMembers.length > 0 ||
              candidatesQuery.isPending ? (
                <HandoverMemberSelect
                  id="handover-detail-successor"
                  value={nextSuccessorId}
                  onChange={setNextSuccessorId}
                  options={successorOptions}
                  placeholder={t("createModal.noSuccessorYet")}
                  allowEmpty
                  emptyOptionLabel={t("createModal.noSuccessorYet")}
                  emptyOptionHint={t("createModal.successorRoleHint")}
                  alwaysShowSearch={successorOptions.length >= 2}
                  searchPlaceholder={t(
                    "createModal.searchOrgMembersPlaceholder",
                  )}
                  noMatchesLabel={t("createModal.noMatchingOrgMembers")}
                  activeBadgeLabel={t("createModal.activeBadge")}
                  departedBadgeLabel={t("createModal.departedBadge")}
                  youBadgeLabel={t("createModal.youBadge")}
                  inProjectBadgeLabel={t("createModal.inProjectBadge")}
                  orgCandidateBadgeLabel={t("createModal.orgCandidateBadge")}
                  projectGroupLabel={t("createModal.projectGroupHeading")}
                  orgCandidateGroupLabel={t(
                    "createModal.orgCandidateGroupHeading",
                  )}
                />
              ) : (
                <input
                  id="handover-detail-successor"
                  type="text"
                  value={nextSuccessorId}
                  onChange={(e) => setNextSuccessorId(e.target.value)}
                  placeholder={t("createModal.noSuccessorYet")}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              )}
              {selectedNextSuccessor?.membershipScope === "ORG_CANDIDATE" && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-blue-light-50/70 px-3 py-2 text-xs text-blue-light-700 ring-1 ring-blue-light-200/70 dark:bg-blue-light-500/10 dark:text-blue-light-300 dark:ring-blue-light-500/25">
                  <CheckCircleIcon
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{t("createModal.autoAddProjectNotice")}</span>
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="handover-successor-reason"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("detail.successorReasonLabel")} *
              </label>
              <textarea
                id="handover-successor-reason"
                rows={3}
                value={successorReason}
                onChange={(e) => setSuccessorReason(e.target.value)}
                placeholder={t("detail.successorReasonPlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 shadow-theme-xs focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingSuccessor}
                onClick={() => setModalMode(null)}
              >
                {t("createModal.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSavingSuccessor}
              >
                {addProjectMemberMutation.isPending
                  ? t("detail.savingSuccessorAutoAdd")
                  : t("detail.saveSuccessor")}
              </Button>
            </div>
          </form>
        )}

        {modalMode === "coordinator" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              if (!nextCoordinatorId.trim() || !coordinatorReason.trim()) {
                setModalError(t("detail.coordinatorMissingFields"));
                return;
              }
              const targetEtag =
                etag ||
                formatHandoverEtag(
                  handoverId,
                  Math.max(1, Number(fallbackVersion) || 1),
                );
              try {
                const res = await setCoordinatorMutation.mutateAsync({
                  etag: targetEtag,
                  input: {
                    assignedLeaderId: nextCoordinatorId.trim(),
                    reason: coordinatorReason.trim(),
                  },
                });
                setSafeReceiptBanner(
                  t("detail.coordinatorSafeReceiptSuccess", {
                    version: String(res.data.version),
                    status: res.data.status,
                  }),
                );
                setFallbackVersion(String(res.data.version));
                setModalMode(null);
              } catch (err) {
                setModalError(
                  extractHandoverErrorMessage(
                    err,
                    t("detail.coordinatorUpdateFailed"),
                  ),
                );
              }
            }}
            className="space-y-4"
          >
            {modalError && (
              <div
                role="alert"
                className="rounded-xl bg-error-50 p-3 text-xs text-error-700 dark:bg-error-500/10 dark:text-error-300"
              >
                {modalError}
              </div>
            )}
            {!etag && (
              <div>
                <label
                  htmlFor="handover-fallback-version"
                  className="block text-sm font-medium text-gray-800 dark:text-gray-200"
                >
                  {t("detail.expectedVersionLabel")}
                </label>
                <input
                  id="handover-fallback-version"
                  type="number"
                  min={1}
                  value={fallbackVersion}
                  onChange={(e) => setFallbackVersion(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm tabular-nums dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>
            )}
            <div>
              <label
                htmlFor="handover-detail-coordinator"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("createModal.coordinatorLabel")} *
              </label>
              {coordinatorSelectOptions.length > 0 ? (
                <HandoverMemberSelect
                  id="handover-detail-coordinator"
                  value={nextCoordinatorId}
                  onChange={setNextCoordinatorId}
                  options={coordinatorSelectOptions}
                  placeholder={t("createModal.selectCoordinatorPlaceholder")}
                  searchPlaceholder={t("createModal.searchMembersPlaceholder")}
                  noMatchesLabel={t("createModal.noMatchingMembers")}
                  activeBadgeLabel={t("createModal.activeBadge")}
                  departedBadgeLabel={t("createModal.departedBadge")}
                  youBadgeLabel={t("createModal.youBadge")}
                />
              ) : (
                <input
                  id="handover-detail-coordinator"
                  type="text"
                  value={nextCoordinatorId}
                  onChange={(e) => setNextCoordinatorId(e.target.value)}
                  placeholder={t("detail.manualLeaderIdPlaceholder")}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              )}
            </div>
            <div>
              <label
                htmlFor="handover-coordinator-reason"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("detail.coordinatorReasonLabel")} *
              </label>
              <textarea
                id="handover-coordinator-reason"
                rows={3}
                value={coordinatorReason}
                onChange={(e) => setCoordinatorReason(e.target.value)}
                placeholder={t("detail.coordinatorReasonPlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 shadow-theme-xs focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalMode(null)}
              >
                {t("createModal.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={setCoordinatorMutation.isPending}
              >
                {t("detail.saveCoordinator")}
              </Button>
            </div>
          </form>
        )}

        {modalMode === "complete" && handover && publishedRevision && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              if (!completeNote.trim()) {
                setModalError(t("detail.completeNoteRequired"));
                return;
              }
              try {
                await completeMutation.mutateAsync({
                  etag,
                  input: {
                    revisionId: publishedRevision.id,
                    assignmentVersion: handover.assignmentVersion,
                    reviewNote: completeNote.trim(),
                  },
                });
                setModalMode(null);
              } catch (err) {
                setModalError(
                  extractHandoverErrorMessage(err, t("detail.completeFailed")),
                );
              }
            }}
            className="space-y-4"
          >
            {modalError && (
              <div
                role="alert"
                className="rounded-xl bg-error-50 p-3 text-xs text-error-700 dark:bg-error-500/10 dark:text-error-300"
              >
                {modalError}
              </div>
            )}
            <div>
              <label
                htmlFor="handover-complete-note"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("detail.completeNoteLabel")} *
              </label>
              <textarea
                id="handover-complete-note"
                rows={3}
                value={completeNote}
                onChange={(e) => setCompleteNote(e.target.value)}
                placeholder={t("detail.completeNotePlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 shadow-theme-xs focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalMode(null)}
              >
                {t("createModal.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={completeMutation.isPending}
              >
                {t("detail.confirmComplete")}
              </Button>
            </div>
          </form>
        )}

        {modalMode === "cancel" && handover && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              if (!cancelReason.trim()) {
                setModalError(t("detail.cancelReasonRequired"));
                return;
              }
              try {
                await cancelMutation.mutateAsync({
                  etag,
                  input: { reason: cancelReason.trim() },
                });
                setModalMode(null);
              } catch (err) {
                setModalError(
                  extractHandoverErrorMessage(err, t("detail.cancelFailed")),
                );
              }
            }}
            className="space-y-4"
          >
            {modalError && (
              <div
                role="alert"
                className="rounded-xl bg-error-50 p-3 text-xs text-error-700 dark:bg-error-500/10 dark:text-error-300"
              >
                {modalError}
              </div>
            )}
            <div>
              <label
                htmlFor="handover-cancel-reason"
                className="block text-sm font-medium text-gray-800 dark:text-gray-200"
              >
                {t("detail.cancelReasonLabel")} *
              </label>
              <textarea
                id="handover-cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={t("detail.cancelReasonPlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 shadow-theme-xs focus:border-error-500 focus:ring-3 focus:ring-error-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalMode(null)}
              >
                {t("createModal.cancel")}
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                isLoading={cancelMutation.isPending}
              >
                {t("detail.confirmCancel")}
              </Button>
            </div>
          </form>
        )}
      </HandoverDialogShell>
    </div>
  );
}
