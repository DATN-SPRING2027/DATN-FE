"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import {
  AlertCircleIcon,
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseLineIcon,
  LockIcon,
  OrbitIcon,
  RefreshIcon,
  SearchIcon,
} from "@/icons";
import { ApiError } from "@/lib/api-client";
import type {
  KnowledgeSearchFilters,
  KnowledgeSearchItem,
  KnowledgeSearchSourceType,
} from "@/lib/queries/knowledge-search/knowledge-search.types";
import { useKnowledgeSearchController } from "@/lib/queries/knowledge-search/useKnowledgeSearch";
import { useProjectTasksQuery } from "@/lib/queries/tasks/useTasks";
import { cn } from "@/utils";
import KnowledgeSearchFilterBar from "./KnowledgeSearchFilterBar";
import KnowledgeSearchResultCard from "./KnowledgeSearchResultCard";
import KnowledgeSearchSectionModal from "./KnowledgeSearchSectionModal";
import {
  buildKnowledgeSearchReturnUrl,
  buildResolvedSourceHref,
} from "./knowledge-search.utils";

const DEFAULT_PAGE_SIZE = 10;
const MAX_QUERY_LENGTH = 4000;

type ScopedUiState = Readonly<{
  scopeKey: string;
  queryInput: string;
  submittedQuery: string;
  validationError: string | null;
  filtersOpen: boolean;
  sourceTypes: KnowledgeSearchSourceType[];
  taskId: string;
  versionInput: string;
  versionError: string | null;
  page: number;
  openingKey: string | null;
  cardErrorByKey: Record<string, string>;
  inspectedItem: KnowledgeSearchItem | null;
}>;

function createInitialUiState(scopeKey: string): ScopedUiState {
  return {
    scopeKey,
    queryInput: "",
    submittedQuery: "",
    validationError: null,
    filtersOpen: false,
    sourceTypes: [],
    taskId: "",
    versionInput: "",
    versionError: null,
    page: 1,
    openingKey: null,
    cardErrorByKey: {},
    inspectedItem: null,
  };
}

export interface KnowledgeSearchWorkspaceProps {
  readonly userId: string;
  readonly organizationId: string;
  readonly projectId: string;
  readonly projectName?: string;
  readonly featureEnabled: boolean;
  readonly featureUnauthorized: boolean;
  readonly onSwitchToUniverse: () => void;
}

export default function KnowledgeSearchWorkspace({
  userId,
  organizationId,
  projectId,
  featureEnabled,
  featureUnauthorized,
  onSwitchToUniverse,
}: KnowledgeSearchWorkspaceProps) {
  const t = useTranslations("knowledgeSearch");
  const tShared = useTranslations("aiShared");
  const router = useRouter();

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const openSourceAbortRef = useRef<AbortController | null>(null);

  const scopeKey = `${userId || "anon"}:${organizationId || "no-org"}:${projectId}`;

  const [rawUiState, setRawUiState] = useState<ScopedUiState>(() =>
    createInitialUiState(scopeKey),
  );
  const uiState =
    rawUiState.scopeKey === scopeKey
      ? rawUiState
      : createInitialUiState(scopeKey);
  const updateUi = useCallback(
    (updater: (prev: ScopedUiState) => Partial<ScopedUiState>) => {
      setRawUiState((prev) => {
        const base =
          prev.scopeKey === scopeKey ? prev : createInitialUiState(scopeKey);
        return { ...base, ...updater(base) };
      });
    },
    [scopeKey],
  );

  const {
    queryInput,
    submittedQuery,
    validationError,
    filtersOpen,
    sourceTypes,
    taskId,
    versionInput,
    versionError,
    page,
    openingKey,
    cardErrorByKey,
    inspectedItem,
  } = uiState;

  const searchController = useKnowledgeSearchController({
    userId,
    organizationId,
    projectId,
  });

  const tasksQuery = useProjectTasksQuery(
    featureEnabled && !featureUnauthorized ? projectId : "",
  );
  const projectTasks = useMemo(
    () => tasksQuery.data?.items ?? [],
    [tasksQuery.data],
  );

  // Abort any in-flight live source check when project/org/user switches.
  useEffect(() => {
    openSourceAbortRef.current?.abort();
    openSourceAbortRef.current = null;
  }, [scopeKey]);

  useEffect(() => {
    return () => {
      openSourceAbortRef.current?.abort();
      openSourceAbortRef.current = null;
    };
  }, []);

  // Keyboard shortcut: press `/` outside inputs to focus search box.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const parseFilters = useCallback(
    (overrides?: {
      sourceTypes?: readonly KnowledgeSearchSourceType[];
      taskId?: string;
      versionInput?: string;
    }): { valid: true; filters: KnowledgeSearchFilters } | { valid: false } => {
      const nextSourceTypes = overrides?.sourceTypes ?? sourceTypes;
      const nextTaskId = (overrides?.taskId ?? taskId).trim();
      const nextVersionRaw = (overrides?.versionInput ?? versionInput).trim();

      let versionNo: number | null = null;
      if (nextVersionRaw) {
        if (!/^\d+$/.test(nextVersionRaw)) {
          updateUi(() => ({ versionError: t("validationVersionInvalid") }));
          return { valid: false };
        }
        const parsed = Number.parseInt(nextVersionRaw, 10);
        if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10_000) {
          updateUi(() => ({ versionError: t("validationVersionInvalid") }));
          return { valid: false };
        }
        versionNo = parsed;
      }
      updateUi(() => ({ versionError: null }));

      const filters: KnowledgeSearchFilters = {
        ...(nextSourceTypes.length > 0 ? { sourceTypes: nextSourceTypes } : {}),
        ...(nextTaskId ? { taskId: nextTaskId } : {}),
        ...(versionNo !== null ? { versionNo } : {}),
      };
      return { valid: true, filters };
    },
    [sourceTypes, taskId, versionInput, t, updateUi],
  );

  const runSearch = useCallback(
    async (options: {
      query: string;
      nextPage?: number;
      sourceTypes?: readonly KnowledgeSearchSourceType[];
      taskId?: string;
      versionInput?: string;
    }) => {
      const trimmed = options.query.trim();
      if (!trimmed) {
        updateUi(() => ({ validationError: t("validationQueryRequired") }));
        return;
      }
      if (trimmed.length > MAX_QUERY_LENGTH) {
        updateUi(() => ({ validationError: t("validationQueryTooLong") }));
        return;
      }
      const parsed = parseFilters({
        sourceTypes: options.sourceTypes,
        taskId: options.taskId,
        versionInput: options.versionInput,
      });
      if (!parsed.valid) return;

      const targetPage = options.nextPage ?? 1;
      updateUi(() => ({
        validationError: null,
        submittedQuery: trimmed,
        page: targetPage,
        cardErrorByKey: {},
        inspectedItem: null,
      }));

      await searchController.execute({
        query: trimmed,
        filters: parsed.filters,
        page: targetPage,
        pageSize: DEFAULT_PAGE_SIZE,
      });
    },
    [parseFilters, searchController, t, updateUi],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch({ query: queryInput, nextPage: 1 });
  };

  const handleClearSearch = () => {
    updateUi(() => ({
      queryInput: "",
      submittedQuery: "",
      validationError: null,
      page: 1,
      cardErrorByKey: {},
      inspectedItem: null,
    }));
    searchController.reset();
    searchInputRef.current?.focus();
  };

  const handleToggleSourceType = (type: KnowledgeSearchSourceType) => {
    const next = sourceTypes.includes(type)
      ? sourceTypes.filter((item) => item !== type)
      : [...sourceTypes, type];
    updateUi(() => ({ sourceTypes: next }));
    if (submittedQuery) {
      void runSearch({
        query: submittedQuery,
        nextPage: 1,
        sourceTypes: next,
      });
    }
  };

  const handleClearSourceTypes = () => {
    updateUi(() => ({ sourceTypes: [] }));
    if (submittedQuery) {
      void runSearch({
        query: submittedQuery,
        nextPage: 1,
        sourceTypes: [],
      });
    }
  };

  const handleTaskIdChange = (nextTaskId: string) => {
    updateUi(() => ({ taskId: nextTaskId }));
    if (submittedQuery) {
      void runSearch({
        query: submittedQuery,
        nextPage: 1,
        taskId: nextTaskId,
      });
    }
  };

  const handleVersionInputChange = (nextValue: string) => {
    if (!nextValue.trim()) {
      updateUi(() => ({ versionInput: nextValue, versionError: null }));
      if (submittedQuery) {
        void runSearch({
          query: submittedQuery,
          nextPage: 1,
          versionInput: "",
        });
      }
      return;
    }
    if (/^\d+$/.test(nextValue.trim())) {
      updateUi(() => ({ versionInput: nextValue, versionError: null }));
      if (submittedQuery) {
        void runSearch({
          query: submittedQuery,
          nextPage: 1,
          versionInput: nextValue,
        });
      }
      return;
    }
    updateUi(() => ({ versionInput: nextValue }));
  };

  const handleClearAllFilters = () => {
    updateUi(() => ({
      sourceTypes: [],
      taskId: "",
      versionInput: "",
      versionError: null,
    }));
    if (submittedQuery) {
      void runSearch({
        query: submittedQuery,
        nextPage: 1,
        sourceTypes: [],
        taskId: "",
        versionInput: "",
      });
    }
  };

  const returnUrl = useMemo(
    () => buildKnowledgeSearchReturnUrl(projectId),
    [projectId],
  );

  const itemKey = (item: KnowledgeSearchItem) =>
    `${item.sagDocumentId}:${item.documentVersionId}:${item.rank}`;

  const handleOpenSource = useCallback(
    async (item: KnowledgeSearchItem) => {
      const key = itemKey(item);
      openSourceAbortRef.current?.abort();
      const controller = new AbortController();
      openSourceAbortRef.current = controller;

      updateUi((prev) => {
        if (!(key in prev.cardErrorByKey)) {
          return { openingKey: key };
        }
        const copy = { ...prev.cardErrorByKey };
        delete copy[key];
        return { openingKey: key, cardErrorByKey: copy };
      });

      try {
        const resolved = await searchController.resolveSourceLive(
          {
            sagDocumentId: item.sagDocumentId,
            documentVersionId: item.documentVersionId,
            versionNo: item.versionNo,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const href = buildResolvedSourceHref(resolved.navigation, returnUrl);
        updateUi(() => ({ openingKey: null }));
        router.push(href);
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof ApiError &&
          (err.status === 404 || err.status === 403 || err.status === 401)
            ? t("results.sourceRevokedError")
            : t("results.sourceAuthzError");
        updateUi((prev) => ({
          openingKey: null,
          cardErrorByKey: { ...prev.cardErrorByKey, [key]: message },
        }));
      }
    },
    [returnUrl, router, searchController, t, updateUi],
  );

  if (featureUnauthorized || searchController.error?.kind === "UNAUTHORIZED") {
    return (
      <section
        data-testid="knowledge-search-unauthorized"
        className="mx-auto max-w-3xl rounded-2xl border border-warning-200 bg-warning-50 p-6 text-center dark:border-warning-500/30 dark:bg-warning-500/10"
      >
        <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-warning-100 text-warning-700 dark:bg-warning-500/20 dark:text-warning-300">
          <LockIcon className="size-5" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          {t("unauthorized.title")}
        </h2>
        <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300">
          {t("unauthorized.description")}
        </p>
      </section>
    );
  }

  if (!featureEnabled || searchController.error?.kind === "DISABLED") {
    return (
      <section
        data-testid="knowledge-search-disabled"
        className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
      >
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          <SearchIcon className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          {t("disabled.title")}
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-gray-600 dark:text-gray-400">
          {t("disabled.description")}
        </p>
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            data-testid="knowledge-search-switch-universe"
            onClick={onSwitchToUniverse}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <OrbitIcon className="size-4 shrink-0" aria-hidden="true" />
            <span>{t("disabled.switchToUniverse")}</span>
          </button>
        </div>
      </section>
    );
  }

  const response = searchController.data;
  const pagination = response?.pagination;
  const rangeFrom =
    pagination && pagination.total > 0
      ? (pagination.page - 1) * pagination.pageSize + 1
      : 0;
  const rangeTo =
    pagination && pagination.total > 0
      ? Math.min(pagination.total, pagination.page * pagination.pageSize)
      : 0;

  return (
    <div
      data-testid="knowledge-search-workspace"
      className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-5 pb-24 sm:px-6 sm:pb-16"
    >
      {/* Compact Single-Line Header (project selector is already in top bar & sidebar) */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-semibold tracking-tight text-gray-900 sm:text-xl dark:text-white">
          {t("title")}
        </h1>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("subtitle")}
        </p>
      </div>

      {/* Search Form */}
      <form
        role="search"
        onSubmit={handleSubmit}
        className="flex flex-col gap-2"
        noValidate
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 start-3.5 size-4 -translate-y-1/2 text-gray-400 dark:text-gray-500"
            />
            <input
              ref={searchInputRef}
              type="search"
              data-testid="knowledge-search-input"
              aria-label={t("searchInputAria")}
              aria-invalid={Boolean(validationError)}
              value={queryInput}
              onChange={(event) => {
                updateUi((prev) => ({
                  queryInput: event.target.value,
                  validationError: prev.validationError
                    ? null
                    : prev.validationError,
                }));
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  if (searchController.isSearching) {
                    searchController.cancel();
                  } else if (queryInput) {
                    handleClearSearch();
                  }
                }
              }}
              placeholder={t("searchPlaceholder")}
              maxLength={MAX_QUERY_LENGTH}
              className={cn(
                "h-11 w-full rounded-xl border bg-white ps-10 pe-10 text-sm text-gray-900 shadow-theme-xs placeholder:text-gray-500 focus:outline-none focus:ring-3 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-400",
                validationError
                  ? "border-error-400 focus:border-error-500 focus:ring-error-500/15 dark:border-error-500"
                  : "border-gray-300 focus:border-brand-500 focus:ring-brand-500/15 dark:border-gray-700",
              )}
            />
            {queryInput ? (
              <button
                type="button"
                data-testid="knowledge-search-clear-input"
                aria-label={t("clearSearch")}
                onClick={handleClearSearch}
                className="absolute top-1/2 end-2.5 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <CloseLineIcon className="size-4" aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 end-3 hidden -translate-y-1/2 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] text-gray-500 sm:inline-flex dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
              >
                /
              </kbd>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="submit"
              data-testid="knowledge-search-submit"
              disabled={searchController.isSearching}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-theme-xs transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60 sm:flex-none"
            >
              <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {searchController.isSearching
                  ? t("searchingButton")
                  : t("searchButton")}
              </span>
            </button>

            {searchController.isSearching && (
              <button
                type="button"
                data-testid="knowledge-search-cancel"
                onClick={searchController.cancel}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                {t("cancelSearch")}
              </button>
            )}
          </div>
        </div>

        {validationError && (
          <p
            role="alert"
            data-testid="knowledge-search-validation-error"
            className="text-xs font-medium text-error-600 dark:text-error-400"
          >
            {validationError}
          </p>
        )}
      </form>

      {/* Filter Bar */}
      <KnowledgeSearchFilterBar
        sourceTypes={sourceTypes}
        taskId={taskId}
        versionInput={versionInput}
        versionError={versionError}
        tasks={projectTasks}
        tasksLoading={tasksQuery.isLoading}
        disabled={searchController.isSearching}
        isOpen={filtersOpen}
        onToggleOpen={() =>
          updateUi((prev) => ({ filtersOpen: !prev.filtersOpen }))
        }
        onToggleSourceType={handleToggleSourceType}
        onClearSourceTypes={handleClearSourceTypes}
        onTaskIdChange={handleTaskIdChange}
        onVersionInputChange={handleVersionInputChange}
        onClearAllFilters={handleClearAllFilters}
      />

      {/* Results / States Region */}
      <section
        aria-live="polite"
        aria-busy={searchController.isSearching}
        className="flex flex-col gap-3"
      >
        {/* Loading State */}
        {searchController.isSearching && (
          <div
            data-testid="knowledge-search-loading"
            role="status"
            className="space-y-3"
          >
            <p className="text-xs font-medium text-gray-600 dark:text-gray-400">
              {tShared("states.searching")}
            </p>
            {[1, 2, 3].map((skeleton) => (
              <div
                key={skeleton}
                className="animate-pulse rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="flex items-center gap-3">
                  <div className="h-6 w-8 rounded-md bg-gray-200 dark:bg-gray-800" />
                  <div className="h-4 w-2/5 rounded-md bg-gray-200 dark:bg-gray-800" />
                </div>
                <div className="mt-3 space-y-2">
                  <div className="h-3 w-full rounded-md bg-gray-100 dark:bg-gray-800/80" />
                  <div className="h-3 w-5/6 rounded-md bg-gray-100 dark:bg-gray-800/80" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Cancelled State */}
        {!searchController.isSearching && searchController.cancelled && (
          <div
            data-testid="knowledge-search-cancelled"
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
          >
            <span>{tShared("states.cancelled")}</span>
            {queryInput.trim() && (
              <button
                type="button"
                onClick={() => void runSearch({ query: queryInput, nextPage: 1 })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-600"
              >
                <RefreshIcon className="size-3.5" aria-hidden="true" />
                <span>{tShared("actions.retry")}</span>
              </button>
            )}
          </div>
        )}

        {/* Server / Provider / Index / Authz Error State */}
        {!searchController.isSearching && searchController.error && (
          <div
            role="alert"
            data-testid="knowledge-search-error"
            data-error-kind={searchController.error.kind}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-4 py-3.5 text-sm text-error-800 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircleIcon
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                {searchController.error.kind === "AUTHZ_UNAVAILABLE"
                  ? tShared("states.authzUnavailable")
                  : searchController.error.kind === "PROVIDER_UNAVAILABLE"
                    ? t.has?.("errors.providerUnavailable")
                      ? t("errors.providerUnavailable")
                      : tShared("states.engineUnavailable")
                    : searchController.error.kind === "INDEX_UNAVAILABLE"
                      ? t.has?.("errors.indexUnavailable")
                        ? t("errors.indexUnavailable")
                        : tShared("states.engineUnavailable")
                      : searchController.error.kind === "ENGINE_UNAVAILABLE"
                        ? tShared("states.engineUnavailable")
                        : tShared("states.error")}
              </span>
            </div>
            {submittedQuery && (
              <button
                type="button"
                data-testid="knowledge-search-retry"
                onClick={() =>
                  void runSearch({ query: submittedQuery, nextPage: page })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-error-300 bg-white px-3 py-1.5 text-xs font-semibold text-error-700 hover:bg-error-50 dark:border-error-500/40 dark:bg-gray-900 dark:text-error-200 dark:hover:bg-error-500/20"
              >
                <RefreshIcon className="size-3.5" aria-hidden="true" />
                <span>{tShared("actions.retry")}</span>
              </button>
            )}
          </div>
        )}

        {/* Revoked / Withheld Security Guard State */}
        {!searchController.isSearching &&
          response &&
          response.revokedBySecurityGuard && (
            <div
              role="alert"
              data-testid="knowledge-search-revoked"
              className="flex items-start gap-3 rounded-xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-100"
            >
              <LockIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{tShared("states.revoked")}</p>
              </div>
            </div>
          )}

        {/* Idle State (before first query) */}
        {!searchController.isSearching &&
          !searchController.hasExecuted &&
          !searchController.error && (
            <div
              data-testid="knowledge-search-idle"
              className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900/60"
            >
              <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                <BookOpenIcon className="size-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("idle.title")}
              </h2>
              <p className="mx-auto mt-1.5 max-w-xl text-sm text-gray-600 dark:text-gray-400">
                {t("idle.description")}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 dark:border-gray-700 dark:bg-gray-800">
                  {t("idle.tipExact")}
                </span>
                <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 dark:border-gray-700 dark:bg-gray-800">
                  {t("idle.tipSemantic")}
                </span>
                <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 dark:border-gray-700 dark:bg-gray-800">
                  {t("idle.tipVietnamese")}
                </span>
              </div>
            </div>
          )}

        {/* Empty State (post-authorization zero match, never broadens scope) */}
        {!searchController.isSearching &&
          response &&
          !response.revokedBySecurityGuard &&
          response.items.length === 0 && (
            <div
              data-testid="knowledge-search-empty"
              className="rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                <SearchIcon className="size-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("empty.title")}
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-gray-600 dark:text-gray-400">
                {t("empty.description")}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="knowledge-search-empty-modify-filters"
                  onClick={() => updateUi(() => ({ filtersOpen: true }))}
                  className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  {t("empty.modifyFilters")}
                </button>
                <button
                  type="button"
                  data-testid="knowledge-search-empty-clear"
                  onClick={handleClearSearch}
                  className="rounded-lg bg-brand-500 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-600"
                >
                  {t("clearSearch")}
                </button>
              </div>
            </div>
          )}

        {/* Results List + Bounded Pagination */}
        {!searchController.isSearching &&
          response &&
          !response.revokedBySecurityGuard &&
          response.items.length > 0 &&
          pagination && (
            <div data-testid="knowledge-search-results" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-400">
                <span className="font-medium text-gray-800 tabular-nums dark:text-gray-200">
                  {pagination.total === 1 && t.has?.("results.summarySingle")
                    ? t("results.summarySingle")
                    : t("results.summary", {
                        from: rangeFrom,
                        to: rangeTo,
                        total: pagination.total,
                      })}
                </span>
                {pagination.total < pagination.pageSize &&
                t.has?.("results.focusedHint") ? (
                  <span
                    data-testid="knowledge-search-focused-hint"
                    className="tabular-nums"
                  >
                    {t("results.focusedHint")}
                  </span>
                ) : (
                  <span className="tabular-nums">
                    {t("results.boundedHint", {
                      max: pagination.boundedMaxResults,
                    })}
                  </span>
                )}
              </div>

              <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200/90 bg-white shadow-theme-xs dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
                {response.items.map((item) => {
                  const key = itemKey(item);
                  return (
                    <KnowledgeSearchResultCard
                      key={key}
                      item={item}
                      query={response.query}
                      projectId={projectId}
                      returnUrl={returnUrl}
                      isOpeningSource={openingKey === key}
                      openSourceError={cardErrorByKey[key] ?? null}
                      onOpenSource={(target) => void handleOpenSource(target)}
                      onInspectSection={(target) =>
                        updateUi(() => ({ inspectedItem: target }))
                      }
                    />
                  );
                })}
              </div>

              {pagination.totalPages > 1 && (
                <nav
                  aria-label={t("results.pagination.pageOf", {
                    page: pagination.page,
                    totalPages: pagination.totalPages,
                  })}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900"
                >
                  <button
                    type="button"
                    data-testid="knowledge-search-prev-page"
                    disabled={!pagination.hasPrevious || searchController.isSearching}
                    onClick={() =>
                      void runSearch({
                        query: submittedQuery,
                        nextPage: pagination.page - 1,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <ChevronLeftIcon
                      className="size-3.5 shrink-0 rtl:rotate-180"
                      aria-hidden="true"
                    />
                    <span>{t("results.pagination.previous")}</span>
                  </button>

                  <span className="text-xs font-medium text-gray-600 tabular-nums dark:text-gray-300">
                    {t("results.pagination.pageOf", {
                      page: pagination.page,
                      totalPages: pagination.totalPages,
                    })}
                  </span>

                  <button
                    type="button"
                    data-testid="knowledge-search-next-page"
                    disabled={!pagination.hasNext || searchController.isSearching}
                    onClick={() =>
                      void runSearch({
                        query: submittedQuery,
                        nextPage: pagination.page + 1,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <span>{t("results.pagination.next")}</span>
                    <ChevronRightIcon
                      className="size-3.5 shrink-0 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </button>
                </nav>
              )}
            </div>
          )}
      </section>

      <KnowledgeSearchSectionModal
        item={inspectedItem}
        query={response?.query ?? submittedQuery}
        returnUrl={returnUrl}
        isOpeningSource={
          inspectedItem !== null && openingKey === itemKey(inspectedItem)
        }
        openSourceError={
          inspectedItem !== null
            ? (cardErrorByKey[itemKey(inspectedItem)] ?? null)
            : null
        }
        onClose={() => updateUi(() => ({ inspectedItem: null }))}
        onOpenSource={(target) => void handleOpenSource(target)}
      />
    </div>
  );
}
