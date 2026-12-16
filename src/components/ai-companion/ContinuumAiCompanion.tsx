"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useOptionalSidebar } from "@/context/SidebarContext";
import {
  CloseIcon,
  HandShakeIcon,
  MinusIcon,
  PencilIcon,
  PieChartIcon,
  SparkleIcon,
} from "@/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { ApiError } from "@/lib/api-client";
import { useFloatingChatStore } from "@/stores/floating-chat";
import { CompanionChatClient } from "./companion-chat-client";
import CompanionProjectPicker from "./CompanionProjectPicker";
import { useTranslations } from "next-intl";
import WorkReportReminderNotice from "./WorkReportReminderNotice";
import Robot3D, { type RobotStatus } from "./Robot3D";

type CompanionActionLink = {
  label: string;
  href: string;
};

type CompanionMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  links?: CompanionActionLink[];
};

type StatusMetaEntry = {
  label: string;
  subtitle: string;
  badgeClass: string;
  dotClass: string;
};

const STATUS_META_VI: Record<RobotStatus, StatusMetaEntry> = {
  idle: {
    label: "Sẵn sàng",
    subtitle:
      "Trợ lý ngữ cảnh dự án · Tự động tổng hợp Ghi chú công việc & Báo cáo",
    badgeClass:
      "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300",
    dotClass: "bg-success-500",
  },
  thinking: {
    label: "Đang phân tích...",
    subtitle: "Đang truy vấn dữ liệu dự án theo quyền truy cập của bạn...",
    badgeClass:
      "border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300",
    dotClass: "bg-warning-500 animate-ping",
  },
  speaking: {
    label: "Đang trả lời...",
    subtitle: "Đang tổng hợp thông tin từ Không gian làm việc cho bạn...",
    badgeClass:
      "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300",
    dotClass: "bg-brand-500 animate-pulse",
  },
  happy: {
    label: "Hoàn tất",
    subtitle: "Đã phân tích xong! Bạn cần kiểm tra thêm mục nào không?",
    badgeClass:
      "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300",
    dotClass: "bg-success-500",
  },
};

const STATUS_META_EN: Record<RobotStatus, StatusMetaEntry> = {
  idle: {
    label: "Ready",
    subtitle:
      "Project context assistant · Auto-synthesizes Task Notes & Reports",
    badgeClass:
      "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300",
    dotClass: "bg-success-500",
  },
  thinking: {
    label: "Analyzing...",
    subtitle: "Querying project workspace data within your RBAC permissions...",
    badgeClass:
      "border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300",
    dotClass: "bg-warning-500 animate-ping",
  },
  speaking: {
    label: "Replying...",
    subtitle: "Synthesizing workspace insights for you...",
    badgeClass:
      "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300",
    dotClass: "bg-brand-500 animate-pulse",
  },
  happy: {
    label: "Done",
    subtitle: "Analysis complete! Need to inspect anything else?",
    badgeClass:
      "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300",
    dotClass: "bg-success-500",
  },
};

function getWelcomeText(isEn: boolean): string {
  return isEn
    ? "Hello! I can summarize project progress, compile a Handover Brief, or draft structured What / How / Why reports for you."
    : "Xin chào! Mình có thể tóm tắt tiến độ dự án, tổng hợp bản tin bàn giao tri thức hoặc gợi ý báo cáo chuẩn Việc đã làm / Cách thực hiện / Lý do cho bạn.";
}

function extractProjectId(pathname: string): string | null {
  const source =
    pathname || (typeof window !== "undefined" ? window.location.pathname : "");
  const match = /(?:^|\/)projects\/([^/?#]+)/.exec(source);
  if (!match?.[1] || match[1] === "new") return null;
  return decodeURIComponent(match[1]);
}

export default function ContinuumAiCompanion({
  locale = "vi",
  hideIdleDock = false,
}: {
  locale?: string;
  hideIdleDock?: boolean;
} = {}) {
  const t = useTranslations("aiCompanionNotifications");
  const sidebar = useOptionalSidebar();
  const isHelpOpen = Boolean(sidebar?.isHelpOpen);

  const [chatNotice, setChatNotice] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const minimizedTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }
    return undefined;
  }, []);
  const isEn = locale === "en";
  const pathname = usePathname();
  const isHumanChatPage =
    pathname === "/chat" || pathname.startsWith("/chat/");
  const hasBottomRightPageActions = /\/(work-reports|members)\/?$/.test(
    pathname,
  );
  const openChatWindowCount = useFloatingChatStore((state) =>
    state.activeOrgId
      ? (state.openWindowsByOrg[state.activeOrgId]?.length ?? 0)
      : 0,
  );
  const isLauncherOpen = useFloatingChatStore((state) =>
    Boolean(state.activeOrgId && state.launcherOrgId === state.activeOrgId),
  );
  const activeProjectId = useMemo(() => extractProjectId(pathname), [pathname]);

  const [selectedProjectId, setSelectedProjectId] = useState("");
  const chatClient = useRef(new CompanionChatClient());
  const requestController = useRef<AbortController | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hasActivated3D, setHasActivated3D] = useState(false);
  const [robotStatus, setRobotStatus] = useState<RobotStatus>("idle");
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<CompanionMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      content: getWelcomeText(isEn),
    },
  ]);

  const dockRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const clearTimers = useCallback(() => {
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      requestController.current?.abort();
    };
  }, [clearTimers]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleCompleted = (event: Event) => {
      const detail = (
        event as CustomEvent<{ projectId: string; threadId: string }>
      ).detail;
      if (!detail?.projectId || !detail.threadId) return;
      setChatNotice(true);
      setIsMinimized(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setChatNotice(false), 8000);
    };
    window.addEventListener("continuum:ai-chat-completed", handleCompleted);
    return () => {
      window.removeEventListener(
        "continuum:ai-chat-completed",
        handleCompleted,
      );
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const handleOpenEvent = () => {
      setIsMinimized(false);
      setIsOpen(true);
    };
    window.addEventListener("continuum:open-ai-companion", handleOpenEvent);
    return () => {
      window.removeEventListener(
        "continuum:open-ai-companion",
        handleOpenEvent,
      );
    };
  }, []);

  useEffect(() => {
    if (
      isOpen &&
      typeof messagesEndRef.current?.scrollIntoView === "function"
    ) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  useEffect(
    () => () => {
      requestController.current?.abort();
    },
    [activeProjectId],
  );

  const runPrompt = useCallback(
    async (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed || requestController.current) return;
      const projectId = activeProjectId ?? selectedProjectId;
      if (!projectId) {
        setMessages((previous) => [
          ...previous,
          {
            id: `context-${Date.now()}`,
            role: "assistant",
            content: t("chooseProjectHelp"),
          },
        ]);
        return;
      }
      clearTimers();
      const controller = new AbortController();
      requestController.current = controller;
      const assistantMsgId = `assistant-${Date.now()}`;
      setMessages((previous) => [
        ...previous,
        { id: `user-${Date.now()}`, role: "user", content: trimmed },
        { id: assistantMsgId, role: "assistant", content: "" },
      ]);
      setInput("");
      setRobotStatus("thinking");
      try {
        const reply = await chatClient.current.ask(
          projectId,
          trimmed,
          controller.signal,
          (content) => {
            if (controller.signal.aborted) return;
            setRobotStatus("speaking");
            setMessages((previous) =>
              previous.map((message) =>
                message.id === assistantMsgId
                  ? { ...message, content }
                  : message,
              ),
            );
          },
        );
        if (controller.signal.aborted) return;
        setMessages((previous) =>
          previous.map((message) =>
            message.id === assistantMsgId
              ? {
                  ...message,
                  content: reply.content,
                  links: [
                    {
                      label: t("openAiChat"),
                      href: `/ai-chat?projectId=${encodeURIComponent(projectId)}`,
                    },
                  ],
                }
              : message,
          ),
        );
        setRobotStatus("happy");
        setChatNotice(true);
        transitionTimerRef.current = setTimeout(() => {
          setRobotStatus("idle");
          setChatNotice(false);
        }, 8000);
      } catch (error) {
        if (controller.signal.aborted) return;
        const message =
          error instanceof ApiError && error.code === "AI_ENGINE_NOT_CONFIGURED"
            ? t("notConfigured")
            : error instanceof ApiError &&
                [401, 403, 404].includes(error.status)
              ? t("accessDenied")
              : t("aiUnavailable");
        setMessages((previous) =>
          previous.map((item) =>
            item.id === assistantMsgId ? { ...item, content: message } : item,
          ),
        );
        setRobotStatus("idle");
        setInput(trimmed);
      } finally {
        if (controller.signal.aborted) setRobotStatus("idle");
        if (requestController.current === controller)
          requestController.current = null;
      }
    },
    [activeProjectId, selectedProjectId, clearTimers, t],
  );

  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => {
        if (!prev || typeof window === "undefined") return prev;
        const maxX = Math.max(12, window.innerWidth - 150);
        const maxY = Math.max(12, window.innerHeight - 150);
        return {
          x: Math.min(Math.max(12, prev.x), maxX),
          y: Math.min(Math.max(12, prev.y), maxY),
        };
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const startDrag = useCallback(
    (event: ReactPointerEvent<HTMLElement>, targetType: "dock" | "panel") => {
      if (event.button !== 0) return;
      const targetEl = event.target as HTMLElement | null;
      if (targetEl?.closest('[data-no-drag="true"]')) return;

      const containerEl =
        targetType === "dock" ? dockRef.current : panelRef.current;
      const rect = containerEl?.getBoundingClientRect();
      const fallbackW = targetType === "dock" ? 160 : 400;
      const fallbackH = targetType === "dock" ? 160 : 480;
      const width = rect && rect.width > 0 ? rect.width : fallbackW;
      const height = rect && rect.height > 0 ? rect.height : fallbackH;

      const viewportW =
        typeof window !== "undefined" && window.innerWidth > 0
          ? window.innerWidth
          : 1440;
      const viewportH =
        typeof window !== "undefined" && window.innerHeight > 0
          ? window.innerHeight
          : 900;

      const hasMeasuredRect = Boolean(rect && (rect.left > 0 || rect.top > 0));
      const initialLeft =
        position?.x ??
        (hasMeasuredRect && rect
          ? rect.left
          : Math.max(12, viewportW - width - 96));
      const initialTop =
        position?.y ??
        (hasMeasuredRect && rect
          ? rect.top
          : Math.max(12, viewportH - height - 20));

      const startClientX = event.clientX;
      const startClientY = event.clientY;
      let moved = false;

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startClientX;
        const dy = moveEvent.clientY - startClientY;

        if (!moved && Math.hypot(dx, dy) >= 6) {
          moved = true;
          suppressNextClickRef.current = true;
          setIsDragging(true);
        }

        if (!moved) return;

        const curW =
          typeof window !== "undefined" && window.innerWidth > 0
            ? window.innerWidth
            : 1440;
        const curH =
          typeof window !== "undefined" && window.innerHeight > 0
            ? window.innerHeight
            : 900;
        const maxX = Math.max(12, curW - width - 12);
        const maxY = Math.max(12, curH - height - 12);

        const nextX = Math.min(Math.max(12, initialLeft + dx), maxX);
        const nextY = Math.min(Math.max(12, initialTop + dy), maxY);

        setPosition({
          x: Math.round(nextX),
          y: Math.round(nextY),
        });
      };

      const handlePointerUp = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
        if (moved) {
          setIsDragging(false);
          setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 120);
        }
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
    },
    [position],
  );

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runPrompt(input);
  }

  const displayRobotStatus: RobotStatus =
    isDragging && robotStatus === "idle" ? "happy" : robotStatus;
  const currentMeta = (isEn ? STATUS_META_EN : STATUS_META_VI)[
    displayRobotStatus
  ];
  const companionPillLabel = isEn ? "AI Companion" : "Trợ lý AI";

  const isOnLeftHalf =
    position !== null &&
    typeof window !== "undefined" &&
    position.x < window.innerWidth / 2;

  const panelStyle = useMemo(() => {
    if (!position) return undefined;
    const viewportW =
      typeof window !== "undefined" && window.innerWidth > 0
        ? window.innerWidth
        : 1440;
    const viewportH =
      typeof window !== "undefined" && window.innerHeight > 0
        ? window.innerHeight
        : 900;
    const left = Math.min(
      Math.max(12, position.x),
      Math.max(12, viewportW - 412),
    );
    const top = Math.min(
      Math.max(12, position.y),
      Math.max(12, viewportH - 510),
    );
    return { left: `${left}px`, top: `${top}px` };
  }, [position]);

  const helpShiftClass =
    isHelpOpen && !position
      ? "max-lg:invisible lg:-translate-x-80 rtl:lg:translate-x-80"
      : "";

  const hideGreetingBubble =
    (openChatWindowCount > 0 ||
      isLauncherOpen ||
      isHumanChatPage ||
      hasBottomRightPageActions ||
      isCompactViewport) &&
    !chatNotice;
  const effectiveMinimized =
    isMinimized || hasBottomRightPageActions || isCompactViewport;

  // Default anchor: sits cleanly in a single right-edge vertical rail above FloatingChatDock
  // so it never stretches horizontally across bottom-right cards or table action buttons.
  const defaultDockOffsetClass = isHumanChatPage
    ? "end-4 bottom-24 sm:end-6 sm:bottom-24"
    : isLauncherOpen
      ? openChatWindowCount >= 1
        ? "max-lg:hidden end-4 bottom-20 sm:end-96 lg:end-96 lg:bottom-116 xl:end-184 xl:bottom-5"
        : "max-sm:hidden end-4 bottom-20 sm:end-96 sm:bottom-5"
      : openChatWindowCount >= 2
        ? "max-sm:hidden end-4 bottom-20 sm:end-108 lg:end-24 lg:bottom-116 xl:end-195 sm:bottom-5"
        : openChatWindowCount === 1
          ? "max-sm:hidden end-4 bottom-20 sm:end-108 sm:bottom-5"
          : isCompactViewport
            ? "end-4 bottom-18"
            : "end-4 bottom-20 sm:end-24 sm:bottom-5";

  const defaultPanelOffsetClass = isHumanChatPage
    ? "end-3 bottom-24 sm:end-6 sm:bottom-24"
    : isLauncherOpen
      ? openChatWindowCount >= 1
        ? "end-3 bottom-3 sm:end-96 xl:end-184 sm:bottom-5"
        : "end-3 bottom-3 sm:end-96 sm:bottom-5"
      : openChatWindowCount >= 2
        ? "end-3 bottom-3 sm:end-108 lg:end-24 xl:end-195 sm:bottom-5"
        : openChatWindowCount === 1
          ? "end-3 bottom-3 sm:end-108 sm:bottom-5"
          : "end-3 bottom-3 sm:end-24 sm:bottom-5";

  return (
    <>
      {/* Free-Draggable Floating 3D Robot Widget */}
      {!isOpen && (!hideIdleDock || chatNotice) && (
        <div
          ref={dockRef}
          data-testid="ai-companion-floating-dock"
          data-dragging={isDragging ? "true" : "false"}
          onPointerDown={(event) => startDrag(event, "dock")}
          style={
            position
              ? { left: `${position.x}px`, top: `${position.y}px` }
              : undefined
          }
          className={`pointer-events-none fixed z-30 flex touch-none flex-col select-none ${
            isDragging
              ? "cursor-grabbing"
              : "transition-[inset-inline-end,bottom,transform] duration-200 ease-out"
          } ${isOnLeftHalf ? "items-start" : "items-end"} ${
            position ? "" : defaultDockOffsetClass
          } ${helpShiftClass}`}
        >
          <div className="pointer-events-auto">
            <WorkReportReminderNotice visible={!isOpen} />
          </div>
          {effectiveMinimized ? (
            <div
              className={`pointer-events-auto flex flex-col ${
                isOnLeftHalf ? "items-start" : "items-end"
              }`}
            >
              {chatNotice && (
                <div className="mb-1 flex items-center gap-1.5 rounded-full border border-success-200 bg-white/95 px-3 py-1 text-xs font-medium text-gray-700 shadow-theme-md backdrop-blur dark:border-success-500/30 dark:bg-gray-900/95 dark:text-gray-200">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-success-500" />
                  <span role="status" aria-live="polite">
                    {t("chatCompleted")}
                  </span>
                </div>
              )}
              <button
                ref={minimizedTriggerRef}
                type="button"
                onClick={(event) => {
                  if (suppressNextClickRef.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    suppressNextClickRef.current = false;
                    return;
                  }
                  setIsMinimized(false);
                  setIsOpen(true);
                }}
                title={companionPillLabel}
                aria-label="Open Continuum AI Companion"
                className={
                  isCompactViewport
                    ? "inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-brand-200 bg-white/95 text-brand-600 shadow-theme-lg backdrop-blur transition hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-brand-500/40 dark:bg-gray-900/95 dark:text-brand-300 dark:hover:bg-gray-800"
                    : "inline-flex cursor-grab items-center gap-2 rounded-full border border-brand-200 bg-white/95 px-3.5 py-2 text-xs font-semibold text-brand-700 shadow-theme-lg backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 active:cursor-grabbing dark:border-brand-500/30 dark:bg-gray-900/95 dark:text-brand-300"
                }
              >
                {isCompactViewport ? (
                  <SparkleIcon aria-hidden="true" className="size-4.5" />
                ) : (
                  <>
                    <span className="h-2 w-2 rounded-full bg-brand-500" />
                    <span>{companionPillLabel}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div
              className={`group relative flex flex-col ${
                isOnLeftHalf ? "items-start" : "items-end"
              }`}
            >
              {/* Greeting bubble above the floating 3D robot — positioned out-of-flow so it never inflates the dock hit-box or occludes page CTAs */}
              <div
                className={`pointer-events-none absolute bottom-full mb-1.5 w-max max-w-[min(235px,calc(100vw-6.5rem))] items-center gap-1.5 rounded-2xl border border-gray-200/90 bg-white/95 px-2.5 py-1 text-[11px] leading-snug font-medium text-gray-700 shadow-md backdrop-blur transition-[opacity,border-color,transform] duration-150 group-hover:border-brand-300 dark:border-gray-700 dark:bg-gray-900/95 dark:text-gray-200 ${
                  hideGreetingBubble
                    ? "hidden"
                    : chatNotice
                      ? "flex opacity-100"
                      : "hidden translate-y-1 opacity-0 sm:flex group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100"
                } ${isOnLeftHalf ? "start-0 rounded-es-xs" : "end-0 rounded-ee-xs"}`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-success-500" />
                <span role="status" aria-live="polite" className="min-w-0">
                  {chatNotice ? (
                    t("chatCompleted")
                  ) : isEn ? (
                    "Hi! Need a quick project summary?"
                  ) : (
                    "Xin chào! Cần mình tóm tắt dự án không?"
                  )}
                </span>
              </div>

              {/* 3D Robot Floating Trigger (Click to open, Hold & Drag to move anywhere) */}
              <button
                type="button"
                onPointerEnter={() => setHasActivated3D(true)}
                onFocus={() => setHasActivated3D(true)}
                onClick={(event) => {
                  if (suppressNextClickRef.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    suppressNextClickRef.current = false;
                    return;
                  }
                  setHasActivated3D(true);
                  setIsOpen(true);
                }}
                title={
                  isEn
                    ? "Click to open AI Companion · Hold & drag anywhere"
                    : "Bấm để mở Trợ lý AI · Nhấn giữ chuột để kéo đi mọi nơi"
                }
                aria-label="Open Continuum AI Companion"
                className={`pointer-events-auto relative flex h-14 w-14 flex-col items-center justify-end overflow-visible rounded-3xl transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none sm:h-16 sm:w-16 ${
                  isDragging
                    ? "scale-105 cursor-grabbing"
                    : "cursor-grab hover:scale-105"
                }`}
              >
                <div className="pointer-events-none absolute inset-0 rounded-full bg-brand-500/10 blur-lg transition group-hover:bg-brand-500/20" />
                <div className="pointer-events-none h-12 w-12 sm:h-13 sm:w-13">
                  <Robot3D
                    status={displayRobotStatus}
                    interactiveMouse
                    activate3D={hasActivated3D}
                  />
                </div>
                <span className="relative z-10 -mt-1 inline-flex items-center gap-1 rounded-full border border-brand-200 bg-white/95 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-brand-700 shadow-theme-xs dark:border-brand-500/30 dark:bg-gray-900/95 dark:text-brand-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  {companionPillLabel}
                </span>
              </button>
              <button
                type="button"
                data-no-drag="true"
                aria-label={t("minimize")}
                onClick={() => setIsMinimized(true)}
                className="pointer-events-auto absolute end-0 bottom-9 z-20 inline-flex size-5.5 cursor-pointer items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-theme-xs hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500 sm:bottom-11 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <MinusIcon aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Expanded AI Companion Panel */}
      {isOpen && (
        <section
          ref={panelRef}
          role="dialog"
          aria-label="Continuum AI Companion"
          data-testid="ai-companion-panel"
          style={panelStyle}
          className={`fixed z-45 flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-[400px] flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900 ${
            position ? "" : defaultPanelOffsetClass
          } ${helpShiftClass}`}
        >
          {/* Unified Compact Hero Header with 3D Robot Stage (Also Draggable) */}
          <header
            data-testid="ai-companion-drag-handle"
            onPointerDown={(event) => startDrag(event, "panel")}
            className={`relative flex touch-none items-center gap-3 border-b border-gray-100 bg-gradient-to-b from-brand-50/60 via-white to-gray-50/40 px-3.5 py-2.5 select-none dark:border-gray-800 dark:from-brand-500/10 dark:via-gray-900 dark:to-gray-900 ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <div className="pointer-events-none relative h-20 w-20 shrink-0">
              <div className="pointer-events-none absolute inset-2 rounded-full bg-brand-500/15 blur-lg" />
              <Robot3D
                status={displayRobotStatus}
                interactiveMouse
                activate3D
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-bold text-gray-900 dark:text-white">
                  Continuum AI
                </h2>
                <span
                  data-testid="ai-companion-status-badge"
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${currentMeta.badgeClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${currentMeta.dotClass}`}
                  />
                  {currentMeta.label}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-gray-500 dark:text-gray-400">
                {currentMeta.subtitle}
              </p>
            </div>

            <div
              data-no-drag="true"
              className="flex shrink-0 items-center gap-0.5 self-start pt-0.5"
            >
              <a
                href="https://sketchfab.com/3d-models/futuristic-flying-animated-robot-low-poly-c5b92c281dc444448e64c0607719c7a2"
                target="_blank"
                rel="noreferrer"
                title={
                  isEn
                    ? "3D Model: Shayan (CC BY 4.0) · RBAC-synced"
                    : "Mô hình 3D: Shayan (CC BY 4.0) · Đồng bộ theo quyền truy cập"
                }
                aria-label="3D Model: Shayan (CC BY 4.0)"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-xs font-semibold text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
              >
                ⓘ
              </a>
              <button
                type="button"
                aria-label="Close AI Companion"
                onClick={() => setIsOpen(false)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <CloseIcon aria-hidden="true" className="size-4" />
              </button>
            </div>
          </header>
          {!activeProjectId && (
            <CompanionProjectPicker
              value={selectedProjectId}
              onChange={setSelectedProjectId}
              disabled={robotStatus === "thinking" || robotStatus === "speaking"}
            />
          )}

          {/* Spacious Conversation Feed */}
          <div className="max-h-80 min-h-56 flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
            {messages.map((message) => (
              <div
                key={message.id}
                data-testid={`ai-companion-msg-${message.role}`}
                className={`flex flex-col ${
                  message.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    message.role === "user"
                      ? "rounded-ee-xs bg-brand-600 text-white shadow-2xs"
                      : "rounded-es-xs border border-gray-200/80 bg-gray-50/90 text-gray-800 dark:border-gray-800 dark:bg-gray-800/80 dark:text-gray-100"
                  }`}
                >
                  {message.id === "welcome"
                    ? getWelcomeText(isEn)
                    : message.content}
                </div>

                {message.links && message.links.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {message.links.map((link) => (
                      <Link
                        key={`${message.id}-${link.href}-${link.label}`}
                        href={link.href}
                        className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50/80 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300"
                      >
                        <span>{link.label}</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Context Prompts Docked Above Composer */}
          <div className="flex flex-wrap gap-1.5 border-t border-gray-100 bg-gray-50/60 px-3.5 py-2 dark:border-gray-800 dark:bg-gray-900/60">
            <button
              type="button"
              disabled={robotStatus === "thinking" || robotStatus === "speaking"}
              onClick={() =>
                void runPrompt(
                  isEn
                    ? activeProjectId
                      ? "Summarize current project status"
                      : "Summarize active workspace projects"
                    : activeProjectId
                      ? "Tóm tắt tình hình dự án hiện tại"
                      : "Tóm tắt các dự án trong Không gian làm việc",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 transition hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <PieChartIcon aria-hidden="true" className="size-3.5 shrink-0 text-brand-500 dark:text-brand-400" />
              <span>{isEn ? "Summarize project" : "Tóm tắt dự án"}</span>
            </button>
            <button
              type="button"
              disabled={robotStatus === "thinking" || robotStatus === "speaking"}
              onClick={() =>
                void runPrompt(
                  isEn
                    ? "Compile a Handover Brief and recent technical decisions"
                    : "Tổng hợp bản tin Bàn giao tri thức và các quyết định kỹ thuật",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 transition hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <HandShakeIcon aria-hidden="true" className="size-3.5 shrink-0 text-brand-500 dark:text-brand-400" />
              <span>{isEn ? "Handover Brief" : "Bản tin Bàn giao"}</span>
            </button>
            <button
              type="button"
              disabled={robotStatus === "thinking" || robotStatus === "speaking"}
              onClick={() =>
                void runPrompt(
                  isEn
                    ? "Suggest a structured Work Report using What / How / Why"
                    : "Gợi ý soạn nhanh Báo cáo công việc theo chuẩn Việc đã làm / Cách thực hiện / Lý do",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 transition hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <PencilIcon aria-hidden="true" className="size-3.5 shrink-0 text-brand-500 dark:text-brand-400" />
              <span>{isEn ? "Draft What / How / Why" : "Soạn Báo cáo chuẩn"}</span>
            </button>
          </div>

          {/* Clean Chat Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="border-t border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={
                  isEn
                    ? "Ask AI about project, Task Notes, Handover..."
                    : "Hỏi AI về dự án, Ghi chú công việc, Bàn giao..."
                }
                aria-label={isEn ? "Ask AI anything" : "Hỏi AI điều gì đó"}
                className="h-9 min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 text-xs text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand-400 focus:bg-white dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              />
              <button
                type="submit"
                disabled={
                  !input.trim() ||
                  robotStatus === "thinking" ||
                  robotStatus === "speaking"
                }
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isEn ? "Send" : "Gửi"}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
