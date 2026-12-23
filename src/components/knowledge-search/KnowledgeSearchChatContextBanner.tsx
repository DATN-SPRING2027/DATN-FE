"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CloseLineIcon,
  ShieldCheckIcon,
  SparkleIcon,
} from "@/icons";
import { ApiError } from "@/lib/api-client";
import { knowledgeSearchApi } from "@/lib/queries/knowledge-search/knowledge-search.api";
import type { KnowledgeSearchResolveSourceResponse } from "@/lib/queries/knowledge-search/knowledge-search.types";
import {
  buildKnowledgeSearchReturnUrl,
  buildResolvedSourceHref,
} from "./knowledge-search.utils";

export interface KnowledgeSearchChatContextBannerProps {
  readonly projectId: string;
  readonly onApplyPrompt: (promptText: string) => void;
}

type BannerResolution =
  | { refKey: string; kind: "resolved"; data: KnowledgeSearchResolveSourceResponse }
  | { refKey: string; kind: "unavailable" }
  | { refKey: string; kind: "disabled" };

/**
 * Non-invasive context reference banner mounted in AI Chat when navigated from
 * G06 Knowledge Search via opaque `?sourceRef=...` IDs (G06-R11, T-G06-06, T-G06-07).
 *
 * Always revalidates access live on the server; renders `null` when `?sourceRef=` is absent.
 */
export default function KnowledgeSearchChatContextBanner({
  projectId,
  onApplyPrompt,
}: KnowledgeSearchChatContextBannerProps) {
  const t = useTranslations("knowledgeSearch");
  const tShared = useTranslations("aiShared");
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const sourceRef = searchParams.get("sourceRef")?.trim() ?? "";
  const docVersionId = searchParams.get("docVersionId")?.trim() ?? "";
  const rawVersionNo = searchParams.get("versionNo")?.trim() ?? "";
  const parsedVersionNo = /^\d+$/.test(rawVersionNo)
    ? Number.parseInt(rawVersionNo, 10)
    : null;

  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [resolution, setResolution] = useState<BannerResolution | null>(null);

  const refKey = `${projectId}:${sourceRef}:${docVersionId}:${parsedVersionNo ?? ""}`;
  const isDismissed = dismissedKey === refKey;
  const shouldResolve = Boolean(
    sourceRef && projectId && projectId !== "all" && !isDismissed,
  );

  useEffect(() => {
    if (!shouldResolve) {
      return;
    }

    const controller = new AbortController();

    knowledgeSearchApi
      .resolveSource(
        projectId,
        {
          sagDocumentId: sourceRef,
          ...(docVersionId ? { documentVersionId: docVersionId } : {}),
          ...(parsedVersionNo !== null ? { versionNo: parsedVersionNo } : {}),
        },
        controller.signal,
      )
      .then((data) => {
        if (controller.signal.aborted) return;
        setResolution({ refKey, kind: "resolved", data });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.code === "AI_FEATURE_DISABLED") {
          setResolution({ refKey, kind: "disabled" });
          return;
        }
        setResolution({ refKey, kind: "unavailable" });
      });

    return () => controller.abort();
  }, [shouldResolve, refKey, sourceRef, docVersionId, parsedVersionNo, projectId]);

  if (!shouldResolve) {
    return null;
  }

  const activeResolution =
    resolution && resolution.refKey === refKey ? resolution : null;

  if (activeResolution?.kind === "disabled") {
    return null;
  }

  const handleDismiss = () => {
    setDismissedKey(refKey);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("sourceRef");
    params.delete("docVersionId");
    params.delete("sourceType");
    params.delete("versionNo");
    const serialized = params.toString();
    router.replace(serialized ? `${pathname}?${serialized}` : pathname, {
      scroll: false,
    });
  };

  if (!activeResolution) {
    return (
      <div className="shrink-0 px-3 pt-2.5 sm:px-6">
        <div
          role="status"
          data-testid="ai-chat-search-context-loading"
          className="mx-auto flex max-w-3xl items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
        >
          <span>{t("chatContext.loading")}</span>
        </div>
      </div>
    );
  }

  if (activeResolution.kind === "unavailable") {
    return (
      <div className="shrink-0 px-3 pt-2.5 sm:px-6">
        <div
          role="alert"
          data-testid="ai-chat-search-context-unavailable"
          className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-warning-200 bg-warning-50 px-3.5 py-2 text-xs text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-100"
        >
          <AlertCircleIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{t("chatContext.unavailable")}</span>
          <button
            type="button"
            aria-label={t("chatContext.dismiss")}
            onClick={handleDismiss}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-warning-500/15"
          >
            <CloseLineIcon className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  const { source, navigation } = activeResolution.data;
  const resolvedTitle = source.title ?? source.id;
  const resolvedVersion = source.version;
  const sourceHref = buildResolvedSourceHref(
    navigation,
    buildKnowledgeSearchReturnUrl(projectId),
  );
  const promptText =
    resolvedVersion !== null
      ? t("chatContext.promptTemplate", {
          title: resolvedTitle,
          version: resolvedVersion,
        })
      : t("chatContext.promptTemplateNoVersion", { title: resolvedTitle });

  return (
    <div className="shrink-0 px-3 pt-2.5 sm:px-6">
      <div
        role="status"
        data-testid="ai-chat-search-context-banner"
        className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brand-200 bg-brand-50/70 px-3.5 py-2.5 text-xs text-gray-800 shadow-theme-xs dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-gray-100"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <ShieldCheckIcon
            className="size-4 shrink-0 text-brand-600 dark:text-brand-300"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <span className="font-semibold text-brand-700 dark:text-brand-300">
              {t("chatContext.badge")}:{" "}
            </span>
            <span className="truncate font-medium tabular-nums">
              {resolvedVersion !== null
                ? t("chatContext.meta", {
                    title: resolvedTitle,
                    version: resolvedVersion,
                  })
                : t("chatContext.metaNoVersion", { title: resolvedTitle })}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="ai-chat-search-context-insert-prompt"
            onClick={() => onApplyPrompt(promptText)}
            className="inline-flex items-center gap-1 rounded-lg bg-brand-500 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-brand-600"
          >
            <SparkleIcon className="size-3 shrink-0" aria-hidden="true" />
            <span>{t("chatContext.insertPrompt")}</span>
          </button>

          <Link
            href={sourceHref}
            data-testid="ai-chat-search-context-open-source"
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            <span>{tShared("citations.openSource")}</span>
            <ArrowUpRightIcon className="size-3 shrink-0" aria-hidden="true" />
          </Link>

          <button
            type="button"
            data-testid="ai-chat-search-context-dismiss"
            aria-label={t("chatContext.dismiss")}
            onClick={handleDismiss}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-brand-500/15 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100"
          >
            <CloseLineIcon className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
