"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  useAddProjectMember,
  useProjectMemberCandidatesQuery,
  type ProjectMembership,
} from "@/lib/queries/projects/useProjectMembers";
import { useProjectLeadersQuery } from "@/lib/queries/projects/useProjectLeaders";
import { ApiError } from "@/lib/api-client";
import {
  useAutoBundleHandoverMutation,
  useCreateHandoverMutation,
  useDepartingMemberPreviewQuery,
  useDepartingPreviewPreflightQuery,
  usePreflightAutoBundleMutation,
} from "@/lib/queries/handovers/useHandovers";
import {
  formatHandoverEtag,
  generateIdempotencyKey,
  listHandovers,
} from "@/lib/queries/handovers/handover.service";
import type {
  AutoBundleHandoverDto,
  AutoBundlePreflightDto,
  HandoverSummaryDto,
  SourceRefDto,
} from "@/lib/queries/handovers/handover.types";
import KnowledgeAvailabilityBadge from "@/components/common/KnowledgeAvailabilityBadge";
import Button from "@/components/ui/button/Button";
import Badge from "@/components/ui/badge/Badge";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckLineIcon,
  ChevronLeftIcon,
  DocsIcon,
  HandShakeIcon,
  LockIcon,
  TaskIcon,
  UserCircleIcon,
} from "@/icons";
import HandoverDialogShell from "./HandoverDialogShell";
import HandoverDatePicker, { utcDateOffsetIso } from "./HandoverDatePicker";
import HandoverMemberSelect, {
  type HandoverMemberOption,
} from "./HandoverMemberSelect";
import HandoverPreflightPanel from "./HandoverPreflightPanel";
import {
  buildOrganizationSuccessorOptions,
  ensureProjectMemberBeforeHandover,
  extractHandoverErrorMessage,
  extractPreflightFromApiError,
  formatHandoverSourceKind,
  formatHandoverTaskStatus,
  formatMemberOptionLabel,
  formatUtcDate,
} from "./handover-ui.utils";

interface CreateHandoverModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId?: string;
  projectId: string;
  currentUserId?: string;
  members: readonly ProjectMembership[];
  isMembersLoading?: boolean;
  existingOpenHandovers?: readonly HandoverSummaryDto[];
  onCreated: (handoverId: string) => void;
}

type InvalidField =
  | "title"
  | "departing"
  | "coordinator"
  | "successor"
  | "targetDate"
  | null;

const PRESET_OFFSETS = [7, 14, 30, 60] as const;

function defaultTargetDateInput(): string {
  return utcDateOffsetIso(14);
}

function computeUtcDayDelta(dateInput: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) return null;
  const parsed = new Date(`${dateInput}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  const todayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Math.round((parsed.getTime() - todayUtcMs) / (24 * 60 * 60 * 1000));
}

function isDefinitiveClientFailure(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![408, 425, 429].includes(error.status)
  );
}

function getMembershipRole(member: ProjectMembership): string | undefined {
  const maybeRole = (member as { role?: unknown }).role;
  return typeof maybeRole === "string" && maybeRole.trim().length > 0
    ? maybeRole.trim()
    : undefined;
}

function toMemberOption(
  member: ProjectMembership,
  currentUserId?: string,
  roleOverride?: string,
): HandoverMemberOption {
  return {
    userId: member.userId,
    fullName: formatMemberOptionLabel(member),
    email: member.user?.email?.trim() || undefined,
    avatarUrl: member.user?.avatarUrl ?? null,
    status: member.status,
    roleCode: roleOverride ?? getMembershipRole(member),
    isCurrentUser: Boolean(currentUserId && member.userId === currentUserId),
  };
}

export default function CreateHandoverModal({
  isOpen,
  onClose,
  organizationId = "",
  projectId,
  currentUserId,
  members,
  isMembersLoading = false,
  existingOpenHandovers = [],
  onCreated,
}: CreateHandoverModalProps) {
  const t = useTranslations("handover.createModal");
  const t5 = useTranslations("handover.fiveStep");
  const tw = useTranslations("handover.wizard");
  const tPreflight = useTranslations("handover.preflight");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const createMutation = useCreateHandoverMutation(projectId);
  const autoBundleMutation = useAutoBundleHandoverMutation(projectId, "");
  const preflightMutation = usePreflightAutoBundleMutation(projectId, "");
  const leadersQuery = useProjectLeadersQuery(organizationId, projectId, {
    enabled: isOpen,
  });
  const candidatesQuery = useProjectMemberCandidatesQuery(
    organizationId,
    projectId,
    undefined,
    { enabled: isOpen },
  );
  const addProjectMemberMutation = useAddProjectMember(
    organizationId,
    projectId,
  );

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === "ACTIVE"),
    [members],
  );

  // Verified active Project Leaders from authoritative IAM endpoint + optional membership role metadata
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
      const role = getMembershipRole(member);
      if (
        (role === "TEAM_LEADER" || role === "LEADER") &&
        !map.has(member.userId)
      ) {
        map.set(
          member.userId,
          toMemberOption(member, currentUserId, "TEAM_LEADER"),
        );
      }
    }
    return map;
  }, [activeMembers, currentUserId, leadersQuery.data]);

  const verifiedLeaderIds = useMemo(
    () => new Set(verifiedLeadersMap.keys()),
    [verifiedLeadersMap],
  );

  // A01 / A02: Departing member (A) supports both INACTIVE (already departed) and ACTIVE project members
  const departingOptions = useMemo<readonly HandoverMemberOption[]>(() => {
    const mapped = members.map((m) =>
      toMemberOption(
        m,
        currentUserId,
        verifiedLeadersMap.has(m.userId) ? "TEAM_LEADER" : undefined,
      ),
    );
    return [...mapped].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "INACTIVE" ? -1 : 1;
      }
      return a.fullName.localeCompare(b.fullName);
    });
  }, [currentUserId, members, verifiedLeadersMap]);

  const coordinatorOptions = useMemo<readonly HandoverMemberOption[]>(
    () =>
      Array.from(verifiedLeadersMap.values()).sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      ),
    [verifiedLeadersMap],
  );

  const defaultCoordinator = useMemo(() => {
    if (
      currentUserId &&
      coordinatorOptions.some((m) => m.userId === currentUserId)
    ) {
      return currentUserId;
    }
    return coordinatorOptions[0]?.userId ?? "";
  }, [coordinatorOptions, currentUserId]);

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [departingUserId, setDepartingUserId] = useState("");
  const [assignedLeaderId, setAssignedLeaderId] = useState("");
  const [successorUserId, setSuccessorUserId] = useState("");
  const [targetDate, setTargetDate] = useState(defaultTargetDateInput);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [autoAddError, setAutoAddError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [conflictHandover, setConflictHandover] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const [pendingBundle, setPendingBundle] = useState<{
    id: string;
    etag: string;
    input: AutoBundleHandoverDto;
    key: string;
  } | null>(null);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [acknowledgedPreflightKey, setAcknowledgedPreflightKey] = useState<
    string | null
  >(null);
  const [serverPreflightOverride, setServerPreflightOverride] =
    useState<AutoBundlePreflightDto | null>(null);
  const [pendingPreflightError, setPendingPreflightError] = useState<
    string | null
  >(null);
  const [isStalePreflightError, setIsStalePreflightError] = useState(false);
  const [isOpeningFullDraft, setIsOpeningFullDraft] = useState(false);

  const existingOpenForDeparting = useMemo(() => {
    if (pendingBundle) return null;
    const cleanDeparting = departingUserId.trim();
    if (!cleanDeparting) return null;
    return (
      existingOpenHandovers.find(
        (h) => h.status === "OPEN" && h.departingUserId === cleanDeparting,
      ) ?? null
    );
  }, [departingUserId, existingOpenHandovers, pendingBundle]);

  const activeDuplicateHandover = useMemo(
    () =>
      pendingBundle
        ? null
        : (conflictHandover ??
          (existingOpenForDeparting
            ? {
                id: existingOpenForDeparting.id,
                title: existingOpenForDeparting.title,
              }
            : null)),
    [conflictHandover, existingOpenForDeparting, pendingBundle],
  );
  const hasDuplicateHandover = Boolean(activeDuplicateHandover);

  // Step 2: Auto-discovered scope via React Query (deduplicated & cached; passes successorUserId for recipient ACL preflight)
  const cleanSuccessorForPreview = successorUserId.trim() || null;
  const departingPreviewQuery = useDepartingMemberPreviewQuery(
    projectId,
    departingUserId,
    {
      enabled: isOpen && !hasDuplicateHandover,
      successorUserId: cleanSuccessorForPreview,
    },
  );
  const previewData = hasDuplicateHandover
    ? null
    : (departingPreviewQuery.data ?? null);
  const isPreviewLoading = Boolean(
    isOpen &&
      !hasDuplicateHandover &&
      /^[a-f0-9]{24}$/i.test(departingUserId.trim()) &&
      (departingPreviewQuery.isPending || departingPreviewQuery.isFetching),
  );
  const previewError = Boolean(
    !hasDuplicateHandover && departingPreviewQuery.isError,
  );
  const [selectionOverride, setSelectionOverride] = useState<{
    departingUserId: string;
    taskIds: string[];
    sourceKeys: string[];
  } | null>(null);
  const [scopeFilter, setScopeFilter] = useState<
    "ALL" | "TASKS" | "TASK_NOTE" | "PROJECT_DOCUMENT" | "WORK_REPORT"
  >("ALL");

  const defaultSelectedTaskIds = useMemo(
    () =>
      (previewData?.tasks ?? [])
        .map((task) => task.id ?? task.taskId ?? "")
        .filter(Boolean),
    [previewData],
  );
  const defaultSelectedSourceKeys = useMemo(
    () =>
      (previewData?.sources ?? []).map(
        (src) => `${src.kind}:${src.id}:${String(src.version)}`,
      ),
    [previewData],
  );

  const hasCustomSelection = Boolean(
    previewData &&
      selectionOverride?.departingUserId === departingUserId.trim(),
  );

  const selectedTaskIds = useMemo(() => {
    if (!previewData || !hasCustomSelection || !selectionOverride) {
      return defaultSelectedTaskIds;
    }
    const validSet = new Set(defaultSelectedTaskIds);
    return selectionOverride.taskIds.filter((id) => validSet.has(id));
  }, [
    defaultSelectedTaskIds,
    hasCustomSelection,
    previewData,
    selectionOverride,
  ]);

  const selectedSourceKeys = useMemo(() => {
    if (!previewData || !hasCustomSelection || !selectionOverride) {
      return defaultSelectedSourceKeys;
    }
    const validSet = new Set(defaultSelectedSourceKeys);
    return selectionOverride.sourceKeys.filter((key) => validSet.has(key));
  }, [
    defaultSelectedSourceKeys,
    hasCustomSelection,
    previewData,
    selectionOverride,
  ]);

  const setSelectedTaskIds = (
    updater: string[] | ((prev: string[]) => string[]),
  ) => {
    if (!previewData) return;
    setServerPreflightOverride(null);
    setIsStalePreflightError(false);
    setAcknowledgedPreflightKey(null);
    const currentDeparting = departingUserId.trim();
    setSelectionOverride((prev) => {
      const baseTaskIds =
        prev?.departingUserId === currentDeparting
          ? prev.taskIds
          : defaultSelectedTaskIds;
      const baseSourceKeys =
        prev?.departingUserId === currentDeparting
          ? prev.sourceKeys
          : defaultSelectedSourceKeys;
      return {
        departingUserId: currentDeparting,
        taskIds:
          typeof updater === "function" ? updater(baseTaskIds) : updater,
        sourceKeys: baseSourceKeys,
      };
    });
  };

  const setSelectedSourceKeys = (
    updater: string[] | ((prev: string[]) => string[]),
  ) => {
    if (!previewData) return;
    setServerPreflightOverride(null);
    setIsStalePreflightError(false);
    setAcknowledgedPreflightKey(null);
    const currentDeparting = departingUserId.trim();
    setSelectionOverride((prev) => {
      const baseTaskIds =
        prev?.departingUserId === currentDeparting
          ? prev.taskIds
          : defaultSelectedTaskIds;
      const baseSourceKeys =
        prev?.departingUserId === currentDeparting
          ? prev.sourceKeys
          : defaultSelectedSourceKeys;
      return {
        departingUserId: currentDeparting,
        taskIds: baseTaskIds,
        sourceKeys:
          typeof updater === "function" ? updater(baseSourceKeys) : updater,
      };
    });
  };

  const selectionMatchesDefaultPreview = useMemo(() => {
    if (selectedTaskIds.length !== defaultSelectedTaskIds.length) return false;
    if (selectedSourceKeys.length !== defaultSelectedSourceKeys.length) {
      return false;
    }
    const taskSet = new Set(selectedTaskIds);
    if (defaultSelectedTaskIds.some((id) => !taskSet.has(id))) return false;
    const sourceSet = new Set(selectedSourceKeys);
    if (defaultSelectedSourceKeys.some((key) => !sourceSet.has(key))) {
      return false;
    }
    return true;
  }, [
    defaultSelectedSourceKeys,
    defaultSelectedTaskIds,
    selectedSourceKeys,
    selectedTaskIds,
  ]);

  const selectedSourcesPayload = useMemo<SourceRefDto[]>(() => {
    const selectedSet = new Set(selectedSourceKeys);
    return (previewData?.sources ?? [])
      .filter((src) =>
        selectedSet.has(`${src.kind}:${src.id}:${String(src.version)}`),
      )
      .map((src) => ({
        kind: src.kind,
        id: src.id,
        version: String(src.version),
      }));
  }, [previewData, selectedSourceKeys]);

  const previewReady =
    !activeDuplicateHandover &&
    !isPreviewLoading &&
    !previewError &&
    previewData?.departingUserId === departingUserId.trim();

  const needsCustomScopeServerPreflight = Boolean(
    isOpen &&
      wizardStep === 3 &&
      !pendingBundle &&
      !activeDuplicateHandover &&
      previewReady &&
      !selectionMatchesDefaultPreview,
  );

  const customPreflightQuery = useDepartingPreviewPreflightQuery(
    projectId,
    {
      departingUserId: departingUserId.trim(),
      successorUserId: cleanSuccessorForPreview,
      taskIds: selectedTaskIds,
      selectedSources: selectedSourcesPayload,
    },
    { enabled: needsCustomScopeServerPreflight },
  );

  const isCustomPreflightLoading = Boolean(
    needsCustomScopeServerPreflight &&
      (customPreflightQuery.isPending || customPreflightQuery.isFetching),
  );
  const customPreflightErrorMessage =
    needsCustomScopeServerPreflight &&
    customPreflightQuery.isError &&
    !customPreflightQuery.isFetching
      ? extractHandoverErrorMessage(
          customPreflightQuery.error,
          tPreflight("errorFallback"),
        )
      : null;
  const customPreflight =
    needsCustomScopeServerPreflight &&
    !customPreflightQuery.isFetching &&
    !customPreflightQuery.isError
      ? (customPreflightQuery.data ?? null)
      : null;

  const defaultPreviewPreflightErrorMessage =
    wizardStep === 3 &&
    !pendingBundle &&
    !activeDuplicateHandover &&
    previewError &&
    !isPreviewLoading
      ? extractHandoverErrorMessage(
          departingPreviewQuery.error,
          tPreflight("errorFallback"),
        )
      : null;

  const step3PreflightErrorMessage = pendingBundle
    ? pendingPreflightError
    : (customPreflightErrorMessage ?? defaultPreviewPreflightErrorMessage);

  const effectivePreflight: AutoBundlePreflightDto | null = useMemo(() => {
    if (serverPreflightOverride) return serverPreflightOverride;
    if (pendingBundle) return null;
    if (!previewData || previewError || isPreviewLoading) return null;
    if (selectionMatchesDefaultPreview) {
      return previewData.preflight ?? null;
    }
    return customPreflight;
  }, [
    customPreflight,
    isPreviewLoading,
    pendingBundle,
    previewData,
    previewError,
    selectionMatchesDefaultPreview,
    serverPreflightOverride,
  ]);

  const serverPreflightHash = effectivePreflight?.preflightHash?.trim() || "";
  const hasAuthoritativePreflightHash = Boolean(serverPreflightHash);
  const hasPreflightHardBlockers =
    (effectivePreflight?.hardBlockers.length ?? 0) > 0;
  const hasPreflightWarnings =
    !hasPreflightHardBlockers && (effectivePreflight?.warnings.length ?? 0) > 0;
  const isPreflightBusy =
    isPreviewLoading || isCustomPreflightLoading || preflightMutation.isPending;
  const missingRequiredPreflight = Boolean(
    wizardStep === 3 &&
      (pendingBundle
        ? Boolean(pendingPreflightError) ||
          (isStalePreflightError && !hasAuthoritativePreflightHash)
        : (needsCustomScopeServerPreflight ||
            Boolean(previewData?.preflight) ||
            previewError) &&
          !hasAuthoritativePreflightHash),
  );
  const currentPreflightAckKey = useMemo(() => {
    if (!effectivePreflight || !serverPreflightHash) return null;
    return `hash:${serverPreflightHash}`;
  }, [effectivePreflight, serverPreflightHash]);
  const warningsAcknowledged = Boolean(
    currentPreflightAckKey &&
      !isPreflightBusy &&
      acknowledgedPreflightKey === currentPreflightAckKey,
  );
  const handleWarningsAcknowledgedChange = (checked: boolean) => {
    if (isPreflightBusy || !currentPreflightAckKey) {
      setAcknowledgedPreflightKey(null);
      return;
    }
    setAcknowledgedPreflightKey(checked ? currentPreflightAckKey : null);
  };

  const effectiveCoordinator = assignedLeaderId || defaultCoordinator;

  // Successor (B): Lists ALL active Organization members (both active Project members AND Org colleagues with 1-click Auto-add)
  const { options: successorOptions, activeProjectUserIds } = useMemo(
    () =>
      buildOrganizationSuccessorOptions({
        activeProjectMembers: activeMembers,
        orgCandidates: candidatesQuery.data,
        departingUserId,
        currentUserId,
        leaderUserIds: verifiedLeaderIds,
      }),
    [
      activeMembers,
      candidatesQuery.data,
      currentUserId,
      departingUserId,
      verifiedLeaderIds,
    ],
  );

  const selectedDepartingMember = useMemo(
    () => departingOptions.find((m) => m.userId === departingUserId) ?? null,
    [departingOptions, departingUserId],
  );

  const selectedSuccessorOption = useMemo(
    () => successorOptions.find((m) => m.userId === successorUserId) ?? null,
    [successorOptions, successorUserId],
  );

  const isSelectedSuccessorOrgCandidate =
    selectedSuccessorOption?.membershipScope === "ORG_CANDIDATE";

  const isVerifiedLeaderSelected = Boolean(
    effectiveCoordinator && verifiedLeadersMap.has(effectiveCoordinator),
  );

  const dayDelta = useMemo(() => computeUtcDayDelta(targetDate), [targetDate]);

  const dateBadgeText = useMemo(() => {
    if (!targetDate || dayDelta === null) return null;
    if (dayDelta === 0) return t("dateBadgeToday");
    if (dayDelta > 0) {
      return t("dateBadgeFuture", { days: String(dayDelta) });
    }
    return t("dateBadgePast", { days: String(Math.abs(dayDelta)) });
  }, [dayDelta, t, targetDate]);

  const isAutoBundling = autoBundleMutation.isPending;
  const isSubmitting =
    addProjectMemberMutation.isPending ||
    createMutation.isPending ||
    isAutoBundling ||
    isOpeningFullDraft;

  const handleClose = () => {
    if (isSubmitting) return;
    setValidationError(null);
    setAutoAddError(null);
    setInvalidField(null);
    setConflictHandover(null);
    setScopeFilter("ALL");
    if (!pendingBundle) {
      setBundleError(null);
      setAcknowledgedPreflightKey(null);
      setServerPreflightOverride(null);
      setPendingPreflightError(null);
      setIsStalePreflightError(false);
      setWizardStep(1);
    }
    createMutation.reset();
    addProjectMemberMutation.reset();
    onClose();
  };

  const handleDepartingChange = (nextId: string) => {
    if (nextId === departingUserId) return;
    setSelectionOverride(null);
    setConflictHandover(null);
    setBundleError(null);
    setAcknowledgedPreflightKey(null);
    setServerPreflightOverride(null);
    setPendingPreflightError(null);
    setIsStalePreflightError(false);
    setScopeFilter("ALL");
    setDepartingUserId(nextId);
    if (nextId && successorUserId === nextId) {
      setSuccessorUserId("");
    }
    const matched = departingOptions.find((m) => m.userId === nextId);
    let autoFilledValidTitle = false;
    if (matched && (!title.trim() || !titleTouched)) {
      const nextAutoTitle = `${t5("autoTitlePrefix")}${matched.fullName}`.slice(
        0,
        200,
      );
      setTitle(nextAutoTitle);
      autoFilledValidTitle = nextAutoTitle.trim().length >= 3;
    }
    if (
      invalidField === "departing" ||
      invalidField === "successor" ||
      (autoFilledValidTitle && invalidField === "title")
    ) {
      setInvalidField(null);
      setValidationError(null);
    }
  };

  const handleCoordinatorChange = (nextId: string) => {
    setAssignedLeaderId(nextId);
    if (invalidField === "coordinator" || invalidField === "successor") {
      setInvalidField(null);
      setValidationError(null);
    }
  };

  const handleSuccessorChange = (nextId: string) => {
    setSuccessorUserId(nextId);
    setAutoAddError(null);
    setServerPreflightOverride(null);
    setPendingPreflightError(null);
    setIsStalePreflightError(false);
    setAcknowledgedPreflightKey(null);
    if (invalidField === "successor") {
      setInvalidField(null);
      setValidationError(null);
    }
  };

  const resetWizardAfterSuccess = () => {
    setPendingBundle(null);
    setConflictHandover(null);
    setAcknowledgedPreflightKey(null);
    setServerPreflightOverride(null);
    setPendingPreflightError(null);
    setIsStalePreflightError(false);
    setWizardStep(1);
    setTitle("");
    setTitleTouched(false);
    setDepartingUserId("");
    setSuccessorUserId("");
  };

  const submitBundle = async (
    intent: NonNullable<typeof pendingBundle>,
    preflightSnapshot?: AutoBundlePreflightDto | null,
  ) => {
    const snapshot = preflightSnapshot ?? effectivePreflight;
    if (snapshot && !serverPreflightOverride) {
      setServerPreflightOverride(snapshot);
    }
    setPendingBundle(intent);
    setBundleError(null);
    setPendingPreflightError(null);
    setIsStalePreflightError(false);
    try {
      await autoBundleMutation.mutateAsync({
        overrideHandoverId: intent.id,
        etag: intent.etag,
        input: intent.input,
        idempotencyKey: intent.key,
      });
      resetWizardAfterSuccess();
      onCreated(intent.id);
    } catch (error) {
      const errorCode =
        error instanceof ApiError
          ? error.code
          : (error as { code?: string })?.code;
      const errorStatus =
        error instanceof ApiError
          ? error.status
          : (error as { status?: number })?.status;
      const freshPreflightFromError = extractPreflightFromApiError(error);

      if (
        errorStatus === 409 &&
        (errorCode === "PREFLIGHT_STALE" ||
          errorCode === "PREFLIGHT_WARNINGS_UNACKNOWLEDGED")
      ) {
        setAcknowledgedPreflightKey(null);
        let refreshedPreflight = freshPreflightFromError;
        let fallbackPreflightErr: unknown = null;
        if (!refreshedPreflight) {
          try {
            refreshedPreflight = await preflightMutation.mutateAsync({
              overrideHandoverId: intent.id,
              input: {
                taskIds: intent.input.taskIds,
                selectedSources: intent.input.selectedSources,
              },
            });
          } catch (preflightErr) {
            fallbackPreflightErr = preflightErr;
          }
        }
        if (refreshedPreflight) {
          setServerPreflightOverride(refreshedPreflight);
          setPendingPreflightError(null);
          setPendingBundle({
            ...intent,
            input: {
              taskIds: intent.input.taskIds,
              selectedSources: intent.input.selectedSources,
              ...(intent.input.declaredGaps
                ? { declaredGaps: intent.input.declaredGaps }
                : {}),
              expectedPreflightHash: refreshedPreflight.preflightHash,
            },
            key: generateIdempotencyKey(),
          });
        } else {
          setServerPreflightOverride(null);
          setPendingPreflightError(
            extractHandoverErrorMessage(
              fallbackPreflightErr ?? error,
              tPreflight("errorFallback"),
            ),
          );
          setPendingBundle({
            ...intent,
            input: {
              taskIds: intent.input.taskIds,
              selectedSources: intent.input.selectedSources,
              ...(intent.input.declaredGaps
                ? { declaredGaps: intent.input.declaredGaps }
                : {}),
            },
            key: generateIdempotencyKey(),
          });
        }
        setIsStalePreflightError(errorCode === "PREFLIGHT_STALE");
        setBundleError(
          extractHandoverErrorMessage(error, t5("bundleRetryError")),
        );
        return;
      }

      if (freshPreflightFromError) {
        setServerPreflightOverride(freshPreflightFromError);
        setAcknowledgedPreflightKey(null);
      }
      if (isDefinitiveClientFailure(error)) setPendingBundle(null);
      setBundleError(extractHandoverErrorMessage(error, t5("bundleRetryError")));
    }
  };

  const handleOpenFullDraftInstead = async () => {
    if (isSubmitting) return;
    if (pendingBundle) {
      const createdId = pendingBundle.id;
      resetWizardAfterSuccess();
      onCreated(createdId);
      return;
    }
    if (!validateStep1()) return;
    const trimmedTitle = title.trim();
    if (!effectiveCoordinator.trim()) {
      setInvalidField("coordinator");
      setValidationError(t("validationCoordinator"));
      return;
    }
    const cleanSuccessor = successorUserId.trim() || null;
    if (cleanSuccessor && cleanSuccessor === departingUserId.trim()) {
      setInvalidField("successor");
      setValidationError(t("validationSamePerson"));
      return;
    }
    const parsedDate = new Date(`${targetDate}T00:00:00.000Z`);

    setIsOpeningFullDraft(true);
    try {
      try {
        await ensureProjectMemberBeforeHandover({
          successorUserId: cleanSuccessor,
          activeProjectUserIds,
          addProjectMember: (uid) => addProjectMemberMutation.mutateAsync(uid),
        });
      } catch (err) {
        setInvalidField("successor");
        setAutoAddError(
          extractHandoverErrorMessage(err, t("autoAddMemberFailed")),
        );
        return;
      }

      const result = await createMutation.mutateAsync({
        title: trimmedTitle,
        departingUserId: departingUserId.trim(),
        assignedLeaderId: effectiveCoordinator.trim(),
        successorUserId: cleanSuccessor,
        teamId: null,
        targetCompletionDate: parsedDate.toISOString(),
      });
      const createdId = result.data.handoverId;
      resetWizardAfterSuccess();
      onCreated(createdId);
    } catch (err) {
      const errStatus =
        err instanceof ApiError
          ? err.status
          : (err as { status?: number })?.status;
      const errCode =
        err instanceof ApiError ? err.code : (err as { code?: string })?.code;
      if (errStatus === 409 || errCode === "OPEN_HANDOVER_ALREADY_EXISTS") {
        try {
          const existingList = await listHandovers(projectId, {
            limit: 50,
            status: "OPEN",
            departingUserId: departingUserId.trim(),
          });
          const existing = existingList.data.find(
            (h) =>
              h.status === "OPEN" &&
              h.departingUserId === departingUserId.trim(),
          );
          if (existing) {
            createMutation.reset();
            setConflictHandover({ id: existing.id, title: existing.title });
            setInvalidField("departing");
            setValidationError(
              t("duplicateOpenHandoverNotice", { title: existing.title }),
            );
            setWizardStep(1);
            return;
          }
        } catch {
          // Fall through to show server error message
        }
      }
    } finally {
      setIsOpeningFullDraft(false);
    }
  };

  const validateStep1 = (): boolean => {
    setBundleError(null);
    setValidationError(null);
    setAutoAddError(null);
    setInvalidField(null);

    if (activeDuplicateHandover) {
      setInvalidField("departing");
      setValidationError(
        t("duplicateOpenHandoverNotice", {
          title: activeDuplicateHandover.title,
        }),
      );
      setWizardStep(1);
      return false;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 200) {
      setInvalidField("title");
      setValidationError(t("validationTitle"));
      setWizardStep(1);
      return false;
    }
    if (!departingUserId.trim()) {
      setInvalidField("departing");
      setValidationError(t("validationDeparting"));
      setWizardStep(1);
      return false;
    }
    const parsedDate = new Date(`${targetDate}T00:00:00.000Z`);
    if (!targetDate || Number.isNaN(parsedDate.getTime())) {
      setInvalidField("targetDate");
      setValidationError(t("validationTargetDate"));
      setWizardStep(1);
      return false;
    }
    if (!previewReady) return false;
    return true;
  };

  const handleStepSelect = (targetStep: 1 | 2 | 3) => {
    if (isSubmitting || pendingBundle) return;
    if (targetStep <= wizardStep) {
      setValidationError(null);
      setInvalidField(null);
      setWizardStep(targetStep);
      return;
    }
    if (!validateStep1()) return;
    setWizardStep(targetStep);
  };

  const handleNextStep = () => {
    if (isSubmitting || pendingBundle) return;
    if (wizardStep === 1) {
      if (!validateStep1()) return;
      setWizardStep(2);
      return;
    }
    if (wizardStep === 2) {
      setValidationError(null);
      setInvalidField(null);
      setWizardStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isPreflightBusy) return;
    if (missingRequiredPreflight) return;
    if (hasPreflightHardBlockers) return;
    if (
      hasPreflightWarnings &&
      (!warningsAcknowledged || !hasAuthoritativePreflightHash)
    ) {
      return;
    }
    if (pendingBundle) {
      const resolvedPendingHash =
        serverPreflightHash ||
        pendingBundle.input.expectedPreflightHash?.trim() ||
        "";
      const canAckPending = Boolean(
        hasPreflightWarnings && warningsAcknowledged && resolvedPendingHash,
      );
      if (hasPreflightWarnings && !canAckPending) return;
      const nextInput: AutoBundleHandoverDto = {
        taskIds: pendingBundle.input.taskIds,
        selectedSources: pendingBundle.input.selectedSources,
        ...(pendingBundle.input.declaredGaps
          ? { declaredGaps: pendingBundle.input.declaredGaps }
          : {}),
        ...(resolvedPendingHash
          ? { expectedPreflightHash: resolvedPendingHash }
          : {}),
        ...(canAckPending ? { acknowledgeWarnings: true } : {}),
      };
      await submitBundle({
        ...pendingBundle,
        input: nextInput,
      });
      return;
    }
    if (wizardStep < 3) {
      handleNextStep();
      return;
    }
    if (!validateStep1()) return;

    const trimmedTitle = title.trim();
    if (!effectiveCoordinator.trim()) {
      setInvalidField("coordinator");
      setValidationError(t("validationCoordinator"));
      return;
    }
    const cleanSuccessor = successorUserId.trim() || null;
    if (cleanSuccessor && cleanSuccessor === departingUserId.trim()) {
      setInvalidField("successor");
      setValidationError(t("validationSamePerson"));
      return;
    }
    const parsedDate = new Date(`${targetDate}T00:00:00.000Z`);

    try {
      await ensureProjectMemberBeforeHandover({
        successorUserId: cleanSuccessor,
        activeProjectUserIds,
        addProjectMember: (uid) => addProjectMemberMutation.mutateAsync(uid),
      });
    } catch (err) {
      setInvalidField("successor");
      setAutoAddError(
        extractHandoverErrorMessage(err, t("autoAddMemberFailed")),
      );
      return;
    }

    const canAckWarnings = Boolean(
      hasPreflightWarnings && warningsAcknowledged && serverPreflightHash,
    );
    const input: AutoBundleHandoverDto = {
      taskIds: selectedTaskIds,
      selectedSources: selectedSourcesPayload,
      ...(serverPreflightHash
        ? { expectedPreflightHash: serverPreflightHash }
        : {}),
      ...(canAckWarnings ? { acknowledgeWarnings: true } : {}),
    };

    if (activeDuplicateHandover) {
      setInvalidField("departing");
      setValidationError(
        t("duplicateOpenHandoverNotice", {
          title: activeDuplicateHandover.title,
        }),
      );
      setWizardStep(1);
      return;
    }

    try {
      const result = await createMutation.mutateAsync({
        title: trimmedTitle,
        departingUserId: departingUserId.trim(),
        assignedLeaderId: effectiveCoordinator.trim(),
        successorUserId: cleanSuccessor,
        teamId: null,
        targetCompletionDate: parsedDate.toISOString(),
      });

      const createdId = result.data.handoverId;
      await submitBundle(
        {
          id: createdId,
          etag:
            result.etag ??
            formatHandoverEtag(createdId, result.data.version ?? 1),
          input,
          key: generateIdempotencyKey(),
        },
        effectivePreflight,
      );
    } catch (err) {
      const errStatus =
        err instanceof ApiError
          ? err.status
          : (err as { status?: number })?.status;
      const errCode =
        err instanceof ApiError ? err.code : (err as { code?: string })?.code;

      if (
        errStatus === 409 ||
        errCode === "OPEN_HANDOVER_ALREADY_EXISTS"
      ) {
        try {
          const existingList = await listHandovers(projectId, {
            limit: 50,
            status: "OPEN",
            departingUserId: departingUserId.trim(),
          });
          const existing = existingList.data.find(
            (h) =>
              h.status === "OPEN" &&
              h.departingUserId === departingUserId.trim(),
          );
          if (existing) {
            createMutation.reset();
            setConflictHandover({ id: existing.id, title: existing.title });
            setInvalidField("departing");
            setValidationError(
              t("duplicateOpenHandoverNotice", { title: existing.title }),
            );
            setWizardStep(1);
            return;
          }
        } catch {
          // Fall through to show server error message
        }
      }
    }
  };

  const serverError = createMutation.isError
    ? extractHandoverErrorMessage(
        createMutation.error,
        t("createErrorFallback"),
      )
    : null;

  const activeAlertMessage = bundleError ?? validationError ?? autoAddError ?? serverError;
  const isCandidatesLoading =
    Boolean(organizationId) && candidatesQuery.isPending;

  const noteSourcesCount = useMemo(
    () =>
      (previewData?.sources ?? []).filter((s) => s.kind === "TASK_NOTE").length,
    [previewData],
  );
  const docSourcesCount = useMemo(
    () =>
      (previewData?.sources ?? []).filter((s) => s.kind === "PROJECT_DOCUMENT")
        .length,
    [previewData],
  );
  const reportSourcesCount = useMemo(
    () =>
      (previewData?.sources ?? []).filter((s) => s.kind === "WORK_REPORT")
        .length,
    [previewData],
  );

  const allTaskIds = useMemo(
    () =>
      (previewData?.tasks ?? [])
        .map((task) => task.id ?? task.taskId ?? "")
        .filter(Boolean),
    [previewData],
  );
  const allSourceKeys = useMemo(
    () =>
      (previewData?.sources ?? []).map(
        (src) => `${src.kind}:${src.id}:${String(src.version)}`,
      ),
    [previewData],
  );

  const selectedCoordinatorOption = useMemo(
    () =>
      coordinatorOptions.find((m) => m.userId === effectiveCoordinator) ?? null,
    [coordinatorOptions, effectiveCoordinator],
  );

  const selectedSourcesOnlyTaskNotes = useMemo(() => {
    if (!previewData || selectedSourceKeys.length === 0) return false;
    const selectedSet = new Set(selectedSourceKeys);
    const chosen = previewData.sources.filter((src) =>
      selectedSet.has(`${src.kind}:${src.id}:${String(src.version)}`),
    );
    return (
      chosen.length > 0 && chosen.every((src) => src.kind === "TASK_NOTE")
    );
  }, [previewData, selectedSourceKeys]);

  const filteredPreviewSources = useMemo(() => {
    const sources = previewData?.sources ?? [];
    if (scopeFilter === "ALL" || scopeFilter === "TASKS") return sources;
    return sources.filter((src) => src.kind === scopeFilter);
  }, [previewData, scopeFilter]);

  const showTasksInStep2 = scopeFilter === "ALL" || scopeFilter === "TASKS";
  const showSourcesInStep2 = scopeFilter !== "TASKS";

  const wizardSteps = [
    {
      step: 1 as const,
      label: tw("step1Label"),
      subtitle: selectedDepartingMember?.fullName ?? tw("step1Desc"),
      icon: UserCircleIcon,
    },
    {
      step: 2 as const,
      label: tw("step2Label"),
      subtitle: previewData
        ? tw("summaryScopeValue", {
            tasks: String(selectedTaskIds.length),
            sources: String(selectedSourceKeys.length),
          })
        : tw("step2Desc"),
      icon: DocsIcon,
    },
    {
      step: 3 as const,
      label: tw("step3Label"),
      subtitle: selectedSuccessorOption?.fullName ?? tw("step3Desc"),
      icon: CheckCircleIcon,
    },
  ];

  const currentStepHeader =
    wizardStep === 1
      ? { heading: tw("step1Heading"), hint: tw("step1Hint") }
      : wizardStep === 2
        ? { heading: tw("step2Heading"), hint: tw("step2Hint") }
        : { heading: tw("step3Heading"), hint: tw("step3Hint") };

  const sidebarContent = (
    <>
      <div className="md:space-y-6">
        {/* Modal Identity (Desktop rail header) */}
        <div className="hidden items-start gap-3 md:flex">
          <div
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-theme-xs dark:bg-brand-500"
          >
            <HandShakeIcon className="size-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-wider text-brand-600 uppercase dark:text-brand-400">
              {tw("sidebarEyebrow")}
            </p>
            <p className="mt-0.5 text-sm font-semibold leading-snug text-gray-900 dark:text-white">
              {t("title")}
            </p>
          </div>
        </div>

        {/* Single Responsive Stepper: horizontal 3-pill strip on mobile (< md), Vertical Stepper Rail on md+ */}
        <nav aria-label={tw("stepsNavAria")}>
          <ol className="grid grid-cols-3 gap-1.5 md:block md:space-y-0">
            {wizardSteps.map((item, idx) => {
              const StepIcon = item.icon;
              const isCurrent = wizardStep === item.step;
              const isComplete = wizardStep > item.step;
              const isLast = idx === wizardSteps.length - 1;
              return (
                <li
                  key={item.step}
                  className="relative flex min-w-0 md:items-stretch md:gap-3"
                >
                  {/* Desktop Icon Tile + Vertical Connector */}
                  <div
                    aria-hidden="true"
                    className="hidden flex-col items-center md:flex"
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        isComplete
                          ? "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300"
                          : isCurrent
                            ? "border-brand-500 bg-white text-brand-600 shadow-theme-xs ring-4 ring-brand-500/10 dark:border-brand-400 dark:bg-gray-950 dark:text-brand-400 dark:ring-brand-500/15"
                            : "border-gray-200 bg-white/80 text-gray-500 dark:border-gray-800 dark:bg-gray-900/60 dark:text-gray-400"
                      }`}
                    >
                      {isComplete ? (
                        <CheckLineIcon className="size-4" />
                      ) : (
                        <StepIcon className="size-4" />
                      )}
                    </span>
                    {!isLast && (
                      <span
                        className={`my-1.5 min-h-7 w-0.5 flex-1 rounded-full transition-colors ${
                          isComplete
                            ? "bg-success-400/80 dark:bg-success-500/50"
                            : "bg-gray-200 dark:bg-gray-800"
                        }`}
                      />
                    )}
                  </div>

                  {/* Single Accessible Step Button (pill on mobile, vertical item on desktop) */}
                  <button
                    type="button"
                    aria-current={isCurrent ? "step" : undefined}
                    disabled={isSubmitting || Boolean(pendingBundle)}
                    onClick={() => handleStepSelect(item.step)}
                    className={`group flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 md:flex-col md:items-start md:justify-start md:gap-0 md:bg-transparent md:px-2 md:pt-0.5 md:text-start md:shadow-none md:ring-0 ${
                      isLast ? "md:pb-1" : "md:pb-6"
                    } ${
                      isCurrent
                        ? "bg-white text-brand-700 shadow-theme-xs ring-1 ring-brand-200/90 md:text-gray-900 dark:bg-gray-950 dark:text-brand-300 dark:ring-brand-500/40 md:dark:bg-transparent md:dark:text-white"
                        : isComplete
                          ? "text-success-700 md:text-gray-800 md:hover:text-brand-600 dark:text-success-300 md:dark:text-gray-200 md:dark:hover:text-brand-400"
                          : "text-gray-500 md:hover:text-gray-700 dark:text-gray-400 md:dark:hover:text-gray-200"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums md:hidden ${
                        isComplete
                          ? "bg-success-600 text-white"
                          : isCurrent
                            ? "bg-brand-600 text-white"
                            : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {isComplete ? (
                        <CheckLineIcon className="size-2.5" />
                      ) : (
                        item.step
                      )}
                    </span>
                    <span className="truncate text-[11px] font-semibold md:text-sm">
                      {item.label}
                    </span>
                    <span className="mt-0.5 hidden line-clamp-1 w-full text-xs font-normal text-gray-500 tabular-nums md:block dark:text-gray-400">
                      {item.subtitle}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Live Package Preview Card (Desktop rail footer) */}
      <div className="mt-6 hidden rounded-xl border border-gray-200/90 bg-white p-3.5 shadow-theme-xs md:block dark:border-gray-800 dark:bg-gray-950/75">
        <p className="text-[10px] font-semibold tracking-wider text-gray-600 uppercase dark:text-gray-400">
          {tw("livePreviewEyebrow")}
        </p>
        <dl className="mt-2.5 space-y-2.5 text-xs">
          <div>
            <dt className="text-[11px] text-gray-600 dark:text-gray-400">
              {tw("summaryFlow")}
            </dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-1 font-medium text-gray-900 dark:text-white">
              <span className="truncate">
                {selectedDepartingMember?.fullName ?? tw("livePreviewPendingA")}
              </span>
              <ArrowRightIcon
                className="size-3 shrink-0 text-gray-500 rtl:rotate-180 dark:text-gray-400"
                aria-hidden="true"
              />
              <span
                className={
                  selectedSuccessorOption
                    ? "truncate text-gray-900 dark:text-white"
                    : "truncate font-normal text-gray-600 dark:text-gray-400"
                }
              >
                {selectedSuccessorOption?.fullName ?? tw("livePreviewPendingB")}
              </span>
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-2 border-t border-gray-100 pt-2 dark:border-gray-800">
            <div>
              <dt className="text-[11px] text-gray-500 dark:text-gray-400">
                {tw("summaryScope")}
              </dt>
              <dd className="mt-0.5 font-medium text-gray-800 tabular-nums dark:text-gray-200">
                {tw("summaryScopeValue", {
                  tasks: String(selectedTaskIds.length),
                  sources: String(selectedSourceKeys.length),
                })}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-gray-500 dark:text-gray-400">
                {tw("summaryTargetDate")}
              </dt>
              <dd className="mt-0.5 font-medium text-gray-800 tabular-nums dark:text-gray-200">
                {targetDate
                  ? formatUtcDate(`${targetDate}T00:00:00.000Z`, localeCode)
                  : "—"}
              </dd>
            </div>
          </div>
        </dl>
      </div>
    </>
  );

  const footerContent = (
    <div className="space-y-3">
      {activeAlertMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs font-medium text-error-700 [overflow-wrap:anywhere] dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <AlertIcon
            className="mt-0.5 size-4 shrink-0 text-error-600 dark:text-error-400"
            aria-hidden="true"
          />
          <span>{activeAlertMessage}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Back (Steps 2-3) or Cancel (Step 1) */}
        <div className="flex items-center gap-2">
          {wizardStep > 1 && !pendingBundle ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="!px-3 !py-2"
              startIcon={
                <ChevronLeftIcon className="size-3.5 rtl:rotate-180" />
              }
              onClick={() => {
                setValidationError(null);
                setInvalidField(null);
                setWizardStep((prev) => (prev === 3 ? 2 : 1));
              }}
              disabled={isSubmitting}
            >
              {tw("backCta")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="!px-3 !py-2"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              {t("cancel")}
            </Button>
          )}
        </div>

        {/* Center: Segmented Progress Pills (Untitled UI inspired) */}
        <div
          aria-hidden="true"
          className="hidden items-center gap-1.5 sm:flex"
        >
          {wizardSteps.map((item) => {
            const isCurrent = wizardStep === item.step;
            const isComplete = wizardStep > item.step;
            return (
              <span
                key={item.step}
                className={`h-1.5 rounded-full transition-colors ${
                  isCurrent
                    ? "w-8 bg-brand-600 dark:bg-brand-400"
                    : isComplete
                      ? "w-5 bg-success-500 dark:bg-success-400"
                      : "w-5 bg-gray-200 dark:bg-gray-700"
                }`}
              />
            );
          })}
        </div>

        {/* Right: Optional Cancel (on Steps 2-3) + Primary Next / Create CTA */}
        <div className="flex flex-wrap items-center gap-2">
          {(wizardStep > 1 || Boolean(pendingBundle)) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={pendingBundle ? "!px-3 !py-2" : "hidden !px-3 !py-2 sm:inline-flex"}
              onClick={handleClose}
              disabled={isSubmitting}
            >
              {t("cancel")}
            </Button>
          )}
          {wizardStep === 3 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="!px-3 !py-2"
              isLoading={isOpeningFullDraft}
              disabled={
                Boolean(activeDuplicateHandover) ||
                isSubmitting ||
                (Boolean(departingUserId) && !pendingBundle && !previewReady)
              }
              onClick={() => void handleOpenFullDraftInstead()}
            >
              {tPreflight("openFullDraftCta")}
            </Button>
          )}
          {wizardStep < 3 && !pendingBundle ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="!px-3.5 !py-2"
              endIcon={<ArrowRightIcon className="size-3.5 rtl:rotate-180" />}
              onClick={handleNextStep}
              disabled={
                Boolean(activeDuplicateHandover) ||
                (wizardStep === 1 && Boolean(departingUserId) && !previewReady)
              }
            >
              {tw("continueCta")}
            </Button>
          ) : (
            <Button
              type="submit"
              form="handover-create-form"
              variant="primary"
              size="sm"
              className="!px-3.5 !py-2"
              isLoading={isSubmitting && !isOpeningFullDraft}
              disabled={
                Boolean(activeDuplicateHandover) ||
                isPreflightBusy ||
                missingRequiredPreflight ||
                hasPreflightHardBlockers ||
                (hasPreflightWarnings &&
                  (!warningsAcknowledged || !hasAuthoritativePreflightHash)) ||
                (Boolean(departingUserId) && !pendingBundle && !previewReady)
              }
            >
              {addProjectMemberMutation.isPending
                ? t("submittingAutoAdd")
                : isAutoBundling
                  ? t5("autoBundling")
                  : createMutation.isPending
                    ? t("submitting")
                    : pendingBundle
                      ? t5("retryBundle")
                      : t("submit")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <HandoverDialogShell
      isOpen={isOpen}
      onClose={handleClose}
      title={t("title")}
      description={t("subtitle")}
      headerEyebrow={tw("stepCounter", {
        current: String(wizardStep),
        total: "3",
      })}
      headerTitle={currentStepHeader.heading}
      headerDescription={currentStepHeader.hint}
      closeLabel={t("closeDialog")}
      sidebar={sidebarContent}
      size="2xl"
      disableClose={isSubmitting}
      focusField
      footer={footerContent}
    >
      <form
        id="handover-create-form"
        onSubmit={handleSubmit}
        className="space-y-5"
        noValidate
      >
        <fieldset
          disabled={isSubmitting || Boolean(pendingBundle)}
          className="min-w-0 space-y-5"
        >
          {/* STEP 1: Departing Member, Title & Target Date */}
          {wizardStep === 1 && (
            <div className="space-y-5">

              {/* Departing Member (A) */}
              <div className="rounded-xl border border-gray-200/90 bg-gray-50/50 p-3.5 dark:border-gray-800 dark:bg-gray-800/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="handover-create-departing"
                    className="text-sm font-semibold text-gray-900 dark:text-white"
                  >
                    {t("departingLabel")}{" "}
                    <span className="text-error-600 dark:text-error-400">*</span>
                  </label>
                  <span className="text-xs">
                    {selectedDepartingMember?.status === "INACTIVE" ? (
                      <span className="font-medium text-warning-700 dark:text-warning-300">
                        {t("departingSelectedDepartedHint")}
                      </span>
                    ) : selectedDepartingMember ? (
                      <span className="text-gray-600 dark:text-gray-400">
                        {t("departingSelectedActiveHint")}
                      </span>
                    ) : (
                      <span className="text-gray-600 dark:text-gray-400">
                        {t("departingRoleHint")}
                      </span>
                    )}
                  </span>
                </div>

                {departingOptions.length > 0 || isMembersLoading ? (
                  <HandoverMemberSelect
                    id="handover-create-departing"
                    value={departingUserId}
                    onChange={handleDepartingChange}
                    options={departingOptions}
                    placeholder={
                      isMembersLoading && departingOptions.length === 0
                        ? t("loadingMembers")
                        : t("selectDepartingPlaceholder")
                    }
                    disabled={isMembersLoading && departingOptions.length === 0}
                    searchPlaceholder={t("searchMembersPlaceholder")}
                    noMatchesLabel={t("noMatchingMembers")}
                    activeBadgeLabel={t("activeBadge")}
                    departedBadgeLabel={t("departedBadge")}
                    youBadgeLabel={t("youBadge")}
                    invalid={invalidField === "departing"}
                  />
                ) : (
                  <input
                    id="handover-create-departing"
                    type="text"
                    value={departingUserId}
                    onChange={(e) => handleDepartingChange(e.target.value)}
                    placeholder={t("manualIdPlaceholder")}
                    aria-invalid={invalidField === "departing" || undefined}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 font-mono text-sm text-gray-900 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                )}

                {/* Compact Live Discovery Feedback or Duplicate OPEN Handover Guard */}
                {departingUserId && (
                  <div className="mt-2.5">
                    {activeDuplicateHandover ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2.5 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          <AlertIcon
                            className="mt-0.5 size-4 shrink-0 text-warning-700 dark:text-warning-400"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            {t("duplicateOpenHandoverNotice", {
                              title: activeDuplicateHandover.title,
                            })}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const existingId = activeDuplicateHandover.id;
                            setConflictHandover(null);
                            onCreated(existingId);
                          }}
                        >
                          {t("openExistingHandoverCta")}
                        </Button>
                      </div>
                    ) : isPreviewLoading ? (
                      <p
                        role="status"
                        className="rounded-lg bg-white px-3 py-2 text-xs text-gray-600 ring-1 ring-gray-200/80 dark:bg-gray-900 dark:text-gray-300 dark:ring-gray-700"
                      >
                        {t5("previewLoading")}
                      </p>
                    ) : previewError ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-error-50 px-3 py-2 text-xs text-error-700 dark:bg-error-500/10 dark:text-error-300"
                      >
                        <span>{t5("previewError")}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            void departingPreviewQuery.refetch();
                          }}
                        >
                          {t5("retryPreview")}
                        </Button>
                      </div>
                    ) : previewData ? (
                      <p className="inline-flex items-center gap-1.5 rounded-lg bg-success-50/70 px-3 py-1.5 text-xs font-medium text-success-700 tabular-nums ring-1 ring-success-200/70 dark:bg-success-500/10 dark:text-success-300 dark:ring-success-500/25">
                        <CheckCircleIcon
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {tw("discoveredSummary", {
                            tasks: String(previewData.tasks.length),
                            sources: String(previewData.sources.length),
                          })}
                        </span>
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Handover Title */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="handover-create-title"
                    className="text-sm font-medium text-gray-800 dark:text-gray-200"
                  >
                    {t("titleLabel")}{" "}
                    <span className="text-error-600 dark:text-error-400">*</span>
                  </label>
                  <span
                    aria-live="polite"
                    className={`text-xs tabular-nums ${
                      title.trim().length > 180
                        ? "font-medium text-warning-700 dark:text-warning-400"
                        : "text-gray-600 dark:text-gray-400"
                    }`}
                  >
                    {t("charCount", { count: String(title.length) })}
                  </span>
                </div>
                <input
                  id="handover-create-title"
                  data-dialog-autofocus-field="true"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleTouched(true);
                    if (invalidField === "title") {
                      setInvalidField(null);
                      setValidationError(null);
                    }
                  }}
                  placeholder={t("titlePlaceholder")}
                  maxLength={200}
                  aria-invalid={invalidField === "title" || undefined}
                  className={`mt-1.5 min-h-11 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-theme-xs transition-colors placeholder:text-gray-500 focus:outline-none dark:bg-gray-800/90 dark:text-white dark:placeholder:text-gray-400 ${
                    invalidField === "title"
                      ? "border-error-400 focus:border-error-500 focus:ring-3 focus:ring-error-500/15 dark:border-error-500/70"
                      : "border-gray-300 hover:border-gray-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 dark:border-gray-700 dark:hover:border-gray-600"
                  }`}
                />
              </div>

              {/* Target Completion Date + Quick Presets */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="handover-create-target-date"
                    className="text-sm font-medium text-gray-800 dark:text-gray-200"
                  >
                    {t("targetDateLabel")}{" "}
                    <span className="text-error-600 dark:text-error-400">*</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    {PRESET_OFFSETS.map((days) => {
                      const presetValue = utcDateOffsetIso(days);
                      const isPresetActive = targetDate === presetValue;
                      return (
                        <button
                          key={days}
                          type="button"
                          onClick={() => {
                            setTargetDate(presetValue);
                            if (invalidField === "targetDate") {
                              setInvalidField(null);
                              setValidationError(null);
                            }
                          }}
                          className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none ${
                            isPresetActive
                              ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                              : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600"
                          }`}
                        >
                          {t("presetDays", { days: String(days) })}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <HandoverDatePicker
                  id="handover-create-target-date"
                  value={targetDate}
                  onChange={(nextIso) => {
                    setTargetDate(nextIso);
                    if (invalidField === "targetDate") {
                      setInvalidField(null);
                      setValidationError(null);
                    }
                  }}
                  placeholder={t("targetDatePlaceholder")}
                  dialogLabel={t("calendarDialogLabel")}
                  todayLabel={t("calendarToday")}
                  prevMonthLabel={t("calendarPrevMonth")}
                  nextMonthLabel={t("calendarNextMonth")}
                  utcNoteLabel={t("calendarUtcNote")}
                  presets={PRESET_OFFSETS}
                  formatPresetLabel={(days) =>
                    t("presetDays", { days: String(days) })
                  }
                  relativeBadgeText={dateBadgeText}
                  relativeBadgeTone={
                    dayDelta !== null && dayDelta <= 0 ? "warning" : "brand"
                  }
                  invalid={invalidField === "targetDate"}
                />
              </div>
            </div>
          )}

          {/* STEP 2: Review Auto-Aggregated Tasks & Knowledge Scope */}
          {wizardStep === 2 && (
            <div className="space-y-4">
              {/* Quick Category Filter Pills */}
              {previewData &&
                (previewData.tasks.length > 0 ||
                  previewData.sources.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        {
                          id: "ALL" as const,
                          label: tw("scopeFilterAll", {
                            count: String(
                              previewData.tasks.length +
                                previewData.sources.length,
                            ),
                          }),
                          show: true,
                        },
                        {
                          id: "TASKS" as const,
                          label: tw("scopeFilterTasks", {
                            count: String(previewData.tasks.length),
                          }),
                          show: previewData.tasks.length > 0,
                        },
                        {
                          id: "TASK_NOTE" as const,
                          label: tw("scopeFilterNotes", {
                            count: String(noteSourcesCount),
                          }),
                          show: noteSourcesCount > 0,
                        },
                        {
                          id: "PROJECT_DOCUMENT" as const,
                          label: tw("scopeFilterDocs", {
                            count: String(docSourcesCount),
                          }),
                          show: docSourcesCount > 0,
                        },
                        {
                          id: "WORK_REPORT" as const,
                          label: tw("scopeFilterReports", {
                            count: String(reportSourcesCount),
                          }),
                          show: reportSourcesCount > 0,
                        },
                      ] as const
                    )
                      .filter((pill) => pill.show)
                      .map((pill) => {
                        const isActive = scopeFilter === pill.id;
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => setScopeFilter(pill.id)}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-none ${
                              isActive
                                ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                                : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-700"
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                  </div>
                )}

              {/* Related Projects Strip (if multi-project) */}
              {previewData && previewData.relatedProjects.length > 0 && (
                <div className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-900/40">
                  <p className="text-[11px] font-semibold tracking-wider text-gray-500 uppercase dark:text-gray-400">
                    {t5("relatedProjectsHeading", {
                      count: String(previewData.relatedProjects.length),
                    })}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {previewData.relatedProjects.map((proj) => {
                      const isCurrent =
                        proj.projectId.toLowerCase() ===
                        projectId.toLowerCase();
                      return (
                        <div
                          key={proj.projectId}
                          className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs tabular-nums ${
                            isCurrent
                              ? "border-brand-300 bg-brand-50/70 font-semibold text-brand-800 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200"
                              : "border-gray-200 bg-white text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                          }`}
                        >
                          <span>
                            [{proj.key}] {proj.name}
                          </span>
                          <span
                            aria-hidden="true"
                            className="text-gray-500 dark:text-gray-400"
                          >
                            ·
                          </span>
                          <span>
                            {t5("relatedTaskCount", {
                              count: proj.unfinishedTaskCount,
                            })}
                          </span>
                          {isCurrent && (
                            <Badge color="primary" size="sm">
                              {t5("currentProjectBadge")}
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!previewData ||
              (previewData.tasks.length === 0 &&
                previewData.sources.length === 0) ? (
                <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 px-4 py-8 text-center text-xs leading-5 text-gray-500 dark:border-gray-800 dark:bg-gray-900/40 dark:text-gray-400">
                  {t5("emptyScopeNotice")}
                </p>
              ) : (
                <div className="space-y-3.5">
                  {/* Tasks Group */}
                  {showTasksInStep2 && previewData.tasks.length > 0 && (
                    <div className="rounded-xl border border-gray-200/90 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-900/60">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-gray-800 tabular-nums dark:text-gray-200">
                          {tw("tasksGroupTitle", {
                            selected: String(selectedTaskIds.length),
                            total: String(previewData.tasks.length),
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTaskIds(
                              selectedTaskIds.length === allTaskIds.length
                                ? []
                                : allTaskIds,
                            )
                          }
                          className="cursor-pointer text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                        >
                          {selectedTaskIds.length === allTaskIds.length
                            ? tw("deselectAll")
                            : tw("selectAll")}
                        </button>
                      </div>
                      <div className="max-h-48 space-y-1.5 overflow-y-auto pe-1">
                        {previewData.tasks.map((task) => {
                          const tid = task.id ?? task.taskId ?? "";
                          const checked = selectedTaskIds.includes(tid);
                          const priUpper = (task.priority ?? "").toUpperCase();
                          const isCriticalOrHigh =
                            priUpper === "CRITICAL" ||
                            priUpper === "URGENT" ||
                            priUpper === "HIGH";
                          return (
                            <label
                              key={tid || task.key}
                              className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200/80 bg-gray-50/60 px-3 py-2 text-xs transition-colors hover:bg-gray-100/70 dark:border-gray-800 dark:bg-gray-800/40 dark:hover:bg-gray-800"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelectedTaskIds((prev) =>
                                      e.target.checked
                                        ? [...prev, tid]
                                        : prev.filter((id) => id !== tid),
                                    )
                                  }
                                  className="size-3.5 rounded border-gray-300 text-brand-600"
                                />
                                <TaskIcon className="size-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                                <span className="shrink-0 font-mono font-semibold whitespace-nowrap text-gray-800 tabular-nums dark:text-gray-200">
                                  {task.key}
                                </span>
                                <span className="truncate text-gray-900 dark:text-white">
                                  {task.title}
                                </span>
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                {task.hasConfirmedNote === true && (
                                  <Badge color="success" size="sm">
                                    <span className="tabular-nums">
                                      {typeof task.confirmedNoteCount ===
                                        "number" && task.confirmedNoteCount > 1
                                        ? tPreflight("taskNoteCountBadge", {
                                            count: String(
                                              task.confirmedNoteCount,
                                            ),
                                          })
                                        : tPreflight("taskHasNoteBadge")}
                                    </span>
                                  </Badge>
                                )}
                                {task.hasConfirmedNote === false && (
                                  <Badge
                                    color={
                                      isCriticalOrHigh ? "error" : "warning"
                                    }
                                    size="sm"
                                  >
                                    {tPreflight("taskMissingNoteBadge")}
                                  </Badge>
                                )}
                                <Badge color="warning" size="sm">
                                  {formatHandoverTaskStatus(
                                    task.status,
                                    localeCode,
                                  )}
                                </Badge>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Knowledge Sources Group */}
                  {showSourcesInStep2 && previewData.sources.length > 0 && (
                    <div className="rounded-xl border border-gray-200/90 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-900/60">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-gray-800 tabular-nums dark:text-gray-200">
                          {tw("sourcesGroupTitle", {
                            selected: String(selectedSourceKeys.length),
                            total: String(previewData.sources.length),
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSourceKeys(
                              selectedSourceKeys.length === allSourceKeys.length
                                ? []
                                : allSourceKeys,
                            )
                          }
                          className="cursor-pointer text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                        >
                          {selectedSourceKeys.length === allSourceKeys.length
                            ? tw("deselectAll")
                            : tw("selectAll")}
                        </button>
                      </div>
                      {filteredPreviewSources.length === 0 ? (
                        <p className="py-4 text-center text-xs text-gray-500 dark:text-gray-400">
                          {tw("scopeFilterEmpty")}
                        </p>
                      ) : (
                        <div className="max-h-48 space-y-1.5 overflow-y-auto pe-1">
                          {filteredPreviewSources.map((src) => {
                            const key = `${src.kind}:${src.id}:${String(src.version)}`;
                            const checked = selectedSourceKeys.includes(key);
                            const isRevoked =
                              src.recipientExclusionReason ===
                                "SOURCE_REVOKED" ||
                              src.knowledgeIndexState === "REVOKED" ||
                              src.knowledgeAvailability?.indexState ===
                                "REVOKED";
                            const displayTitle = isRevoked
                              ? tPreflight("revokedSourceOpaqueLabel")
                              : src.title;
                            const availabilitySummary =
                              src.knowledgeAvailability ??
                              (src.knowledgeIndexState
                                ? { indexState: src.knowledgeIndexState }
                                : null);
                            return (
                              <label
                                key={key}
                                className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200/80 bg-gray-50/60 px-3 py-2 text-xs transition-colors hover:bg-gray-100/70 dark:border-gray-800 dark:bg-gray-800/40 dark:hover:bg-gray-800"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      setSelectedSourceKeys((prev) =>
                                        e.target.checked
                                          ? [...prev, key]
                                          : prev.filter((k) => k !== key),
                                      )
                                    }
                                    className="size-3.5 rounded border-gray-300 text-brand-600"
                                  />
                                  {isRevoked ? (
                                    <LockIcon className="size-3.5 shrink-0 text-error-600 dark:text-error-400" />
                                  ) : (
                                    <DocsIcon className="size-3.5 shrink-0 text-success-600 dark:text-success-400" />
                                  )}
                                  <span className="truncate font-medium text-gray-900 dark:text-white">
                                    {displayTitle}
                                  </span>
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-1.5 whitespace-nowrap">
                                  {src.recipientReadable === false && (
                                    <Badge
                                      color={isRevoked ? "error" : "warning"}
                                      size="sm"
                                    >
                                      {tPreflight(
                                        `exclusionReason.${src.recipientExclusionReason ?? "RECIPIENT_ACL_DENIED"}`,
                                      )}
                                    </Badge>
                                  )}
                                  {availabilitySummary && (
                                    <KnowledgeAvailabilityBadge
                                      availability={availabilitySummary}
                                      variant="compact"
                                      showReviewPill={false}
                                    />
                                  )}
                                  <Badge color="info" size="sm">
                                    {formatHandoverSourceKind(
                                      src.kind,
                                      localeCode,
                                    )}{" "}
                                    · v{src.version}
                                  </Badge>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Assign Successor (B), Coordinator (D) & Review Summary */}
          {wizardStep === 3 && (
            <div className="space-y-4">
              <div className="space-y-3.5">
                {/* Successor Recipient (B) */}
                <div className="rounded-xl border border-gray-200/90 bg-gray-50/50 p-3.5 dark:border-gray-800 dark:bg-gray-800/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="handover-create-successor"
                      className="text-sm font-semibold text-gray-900 dark:text-white"
                    >
                      {t("successorLabel")}
                    </label>
                    <Badge
                      color={successorUserId ? "success" : "warning"}
                      size="sm"
                    >
                      {successorUserId ? t("activeBadge") : t("optionalBadge")}
                    </Badge>
                  </div>

                  {successorOptions.length > 0 ||
                  activeMembers.length > 0 ||
                  isMembersLoading ||
                  isCandidatesLoading ? (
                    <HandoverMemberSelect
                      id="handover-create-successor"
                      value={successorUserId}
                      onChange={handleSuccessorChange}
                      options={successorOptions}
                      placeholder={t("noSuccessorYet")}
                      allowEmpty
                      emptyOptionLabel={t("noSuccessorYet")}
                      emptyOptionHint={t("successorRoleHint")}
                      alwaysShowSearch={successorOptions.length >= 2}
                      disabled={
                        isMembersLoading &&
                        isCandidatesLoading &&
                        successorOptions.length === 0
                      }
                      searchPlaceholder={t("searchOrgMembersPlaceholder")}
                      noMatchesLabel={t("noMatchingOrgMembers")}
                      activeBadgeLabel={t("activeBadge")}
                      departedBadgeLabel={t("departedBadge")}
                      youBadgeLabel={t("youBadge")}
                      inProjectBadgeLabel={t("inProjectBadge")}
                      orgCandidateBadgeLabel={t("orgCandidateBadge")}
                      projectGroupLabel={t("projectGroupHeading")}
                      orgCandidateGroupLabel={t("orgCandidateGroupHeading")}
                      invalid={invalidField === "successor"}
                    />
                  ) : (
                    <input
                      id="handover-create-successor"
                      type="text"
                      value={successorUserId}
                      onChange={(e) => handleSuccessorChange(e.target.value)}
                      placeholder={t("noSuccessorYet")}
                      aria-invalid={invalidField === "successor" || undefined}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 font-mono text-sm text-gray-900 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  )}

                  {isSelectedSuccessorOrgCandidate && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-blue-light-50/70 px-3 py-2 text-xs text-blue-light-700 ring-1 ring-blue-light-200/70 dark:bg-blue-light-500/10 dark:text-blue-light-300 dark:ring-blue-light-500/25">
                      <CheckCircleIcon
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{t("autoAddProjectNotice")}</span>
                    </p>
                  )}
                </div>

                {/* Coordinator Leader (D) */}
                <div className="rounded-xl border border-gray-200/90 bg-gray-50/50 p-3.5 dark:border-gray-800 dark:bg-gray-800/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="handover-create-coordinator"
                      className="text-sm font-medium text-gray-800 dark:text-gray-200"
                    >
                      {t("coordinatorLabel")}{" "}
                      <span className="text-error-600 dark:text-error-400">*</span>
                    </label>
                    <span className="text-xs">
                      {isVerifiedLeaderSelected ? (
                        <span className="inline-flex items-center gap-1 font-medium text-success-700 dark:text-success-400">
                          <CheckCircleIcon
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          {t("verifiedLeaderHint")}
                        </span>
                      ) : (
                        <span className="text-gray-600 dark:text-gray-400">
                          {t("coordinatorRoleHint")}
                        </span>
                      )}
                    </span>
                  </div>

                  {coordinatorOptions.length > 0 || isMembersLoading ? (
                    <HandoverMemberSelect
                      id="handover-create-coordinator"
                      value={effectiveCoordinator}
                      onChange={handleCoordinatorChange}
                      options={coordinatorOptions}
                      placeholder={
                        isMembersLoading && coordinatorOptions.length === 0
                          ? t("loadingMembers")
                          : t("selectCoordinatorPlaceholder")
                      }
                      disabled={
                        isMembersLoading && coordinatorOptions.length === 0
                      }
                      searchPlaceholder={t("searchMembersPlaceholder")}
                      noMatchesLabel={t("noMatchingMembers")}
                      activeBadgeLabel={t("activeBadge")}
                      departedBadgeLabel={t("departedBadge")}
                      youBadgeLabel={t("youBadge")}
                      invalid={invalidField === "coordinator"}
                    />
                  ) : (
                    <input
                      id="handover-create-coordinator"
                      type="text"
                      value={assignedLeaderId}
                      onChange={(e) => handleCoordinatorChange(e.target.value)}
                      placeholder={t("manualLeaderIdPlaceholder")}
                      aria-invalid={invalidField === "coordinator" || undefined}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 font-mono text-sm text-gray-900 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  )}
                </div>
              </div>

              {/* Crisp 4-Row Confirmation Summary */}
              <div className="rounded-xl border border-brand-200/80 bg-brand-50/40 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
                <p className="text-xs font-semibold tracking-wide text-brand-800 uppercase dark:text-brand-200">
                  {tw("summaryTitle")}
                </p>
                <dl className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 sm:col-span-2 dark:bg-gray-900/60">
                    <dt className="text-gray-500 dark:text-gray-400">
                      {tw("summaryFlow")}
                    </dt>
                    <dd className="font-semibold text-gray-900 dark:text-white">
                      {selectedDepartingMember?.fullName ?? "—"} →{" "}
                      {selectedSuccessorOption?.fullName ?? t("noSuccessorYet")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 dark:bg-gray-900/60">
                    <dt className="text-gray-500 dark:text-gray-400">
                      {tw("summaryScope")}
                    </dt>
                    <dd className="font-semibold text-gray-900 tabular-nums dark:text-white">
                      {tw("summaryScopeValue", {
                        tasks: String(selectedTaskIds.length),
                        sources: String(selectedSourceKeys.length),
                      })}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 dark:bg-gray-900/60">
                    <dt className="text-gray-500 dark:text-gray-400">
                      {tw("summaryTargetDate")}
                    </dt>
                    <dd className="font-semibold text-gray-900 tabular-nums dark:text-white">
                      {formatUtcDate(`${targetDate}T00:00:00.000Z`, localeCode)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 sm:col-span-2 dark:bg-gray-900/60">
                    <dt className="text-gray-500 dark:text-gray-400">
                      {tw("summaryCoordinator")}
                    </dt>
                    <dd className="font-semibold text-gray-900 dark:text-white">
                      {selectedCoordinatorOption?.fullName ?? "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </fieldset>

        {/* G01 Readiness Preflight Summary & Warning Acknowledgment Gate
            Kept OUTSIDE the disabled fieldset so post-draft recovery (acknowledge warnings,
            Recheck preflight, or Open Full Draft) stays interactive when pendingBundle is set. */}
        {wizardStep === 3 && (
          <div className="space-y-4">
            {(effectivePreflight ||
              isPreflightBusy ||
              Boolean(step3PreflightErrorMessage)) && (
              <HandoverPreflightPanel
                projectId={projectId}
                preflight={effectivePreflight}
                isLoading={isPreflightBusy || isSubmitting}
                errorMessage={step3PreflightErrorMessage}
                isStaleError={isStalePreflightError}
                warningsAcknowledged={warningsAcknowledged}
                onWarningsAcknowledgedChange={handleWarningsAcknowledgedChange}
                onRerunPreflight={() => {
                  setAcknowledgedPreflightKey(null);
                  setPendingPreflightError(null);
                  if (pendingBundle) {
                    void preflightMutation
                      .mutateAsync({
                        overrideHandoverId: pendingBundle.id,
                        input: {
                          taskIds: pendingBundle.input.taskIds,
                          selectedSources: pendingBundle.input.selectedSources,
                        },
                      })
                      .then((fresh) => {
                        setServerPreflightOverride(fresh);
                        setPendingPreflightError(null);
                        setIsStalePreflightError(false);
                        setAcknowledgedPreflightKey(null);
                        setPendingBundle((prev) =>
                          prev
                            ? {
                                ...prev,
                                input: {
                                  ...prev.input,
                                  expectedPreflightHash: fresh.preflightHash,
                                },
                                key: generateIdempotencyKey(),
                              }
                            : null,
                        );
                      })
                      .catch((err) => {
                        setServerPreflightOverride(null);
                        setAcknowledgedPreflightKey(null);
                        setPendingPreflightError(
                          extractHandoverErrorMessage(
                            err,
                            tPreflight("errorFallback"),
                          ),
                        );
                      });
                  } else if (previewError || selectionMatchesDefaultPreview) {
                    setServerPreflightOverride(null);
                    setIsStalePreflightError(false);
                    void departingPreviewQuery.refetch();
                  } else {
                    setServerPreflightOverride(null);
                    setIsStalePreflightError(false);
                    void customPreflightQuery.refetch();
                  }
                }}
                onOpenFullDraft={() => void handleOpenFullDraftInstead()}
                returnUrl={`/projects/${encodeURIComponent(projectId)}/handover`}
              />
            )}

            {selectedSourcesOnlyTaskNotes && (
              <div className="flex items-start gap-2.5 rounded-xl border border-warning-200/90 bg-warning-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
                <AlertIcon
                  className="mt-0.5 size-4 shrink-0 text-warning-600 dark:text-warning-400"
                  aria-hidden="true"
                />
                <span>{tw("taskNotesOnlyHint")}</span>
              </div>
            )}
          </div>
        )}
      </form>
    </HandoverDialogShell>
  );
}
