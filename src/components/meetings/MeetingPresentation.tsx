"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type CSSProperties,
} from "react";
import { useTranslations } from "next-intl";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  GroupIcon,
  MaximizeIcon,
  MinimizeIcon,
} from "@/icons";

export default function MeetingPresentation({
  containerRef,
  count,
  members,
  membersWidth,
  membersHeight,
  stageWidth,
  stageHeight,
  namesOnly,
  navigation,
  children,
  onMembersVisibilityChange,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  count: number;
  members: ReactNode;
  membersWidth: number;
  membersHeight: number;
  stageWidth: number;
  stageHeight: number;
  namesOnly: boolean;
  navigation?: ReactNode;
  children: ReactNode;
  onMembersVisibilityChange?: (visible: boolean) => void;
}) {
  const t = useTranslations("meetings");
  const membersId = useId();
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenPending, setFullscreenPending] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hovered = useRef(false);
  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visible = count > 0 && (expanded || preview);
  const dockWidth = Math.max(membersWidth + 16, navigation ? 248 : 160);
  const captionAbove = visible && stageWidth - dockWidth - 24 < 160;
  const compactCaption =
    visible &&
    (namesOnly || (captionAbove && stageHeight - membersHeight - 144 < 56));
  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const closePreviewLater = () => {
    clearTimer();
    timer.current = setTimeout(() => {
      if (!hovered.current && !dock.current?.contains(document.activeElement))
        setPreview(false);
    }, 2000);
  };

  useEffect(() => {
    onMembersVisibilityChange?.(visible && !namesOnly);
  }, [visible, namesOnly, onMembersVisibilityChange]);

  useEffect(() => {
    mounted.current = true;
    const container = containerRef.current;
    const update = () =>
      setFullscreen(
        Boolean(container && document.fullscreenElement === container),
      );
    document.addEventListener("fullscreenchange", update);
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("fullscreenchange", update);
      onMembersVisibilityChange?.(false);
      if (
        container &&
        document.fullscreenElement === container &&
        typeof document.exitFullscreen === "function"
      ) {
        void document
          .exitFullscreen()
          .catch(() => console.warn("Shared-screen fullscreen cleanup failed"));
      }
    };
  }, [containerRef, onMembersVisibilityChange]);

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    setFullscreenPending(true);
    setFullscreenError(false);
    try {
      if (document.fullscreenElement === container)
        await document.exitFullscreen();
      else await container.requestFullscreen();
      if (!mounted.current && document.fullscreenElement === container)
        await document.exitFullscreen();
    } catch {
      if (mounted.current) setFullscreenError(true);
    } finally {
      if (mounted.current) setFullscreenPending(false);
    }
  };

  return (
    <div
      data-meeting-presentation
      style={
        {
          "--meeting-presentation-caption-padding": `${compactCaption || captionAbove ? 16 : visible ? dockWidth + 24 : 128}px`,
          "--meeting-presentation-caption-bottom": compactCaption
            ? "auto"
            : `${captionAbove ? membersHeight + 84 : 0}px`,
          "--meeting-presentation-caption-top": compactCaption ? "0px" : "auto",
          "--meeting-presentation-caption-padding-top": compactCaption
            ? "0px"
            : "28px",
          "--meeting-presentation-caption-padding-bottom": compactCaption
            ? "0px"
            : "12px",
          "--meeting-presentation-member-media-display": namesOnly
            ? "none"
            : undefined,
          "--meeting-presentation-member-caption-padding-top": namesOnly
            ? "0px"
            : "16px",
          "--meeting-presentation-member-caption-padding-bottom": namesOnly
            ? "0px"
            : "8px",
        } as CSSProperties
      }
      className="relative min-h-0 flex-1 overflow-hidden bg-gray-950"
      onWheel={(event) => {
        if (
          event.ctrlKey ||
          event.metaKey ||
          (event.target instanceof Element &&
            event.target.closest("[data-presentation-members]"))
        )
          return;
        if (event.deltaY > 0) {
          setPreview(true);
          closePreviewLater();
        } else if (
          event.deltaY < 0 &&
          !dock.current?.contains(document.activeElement)
        )
          setPreview(false);
      }}
    >
      <div className="absolute inset-0">{children}</div>
      <button
        type="button"
        aria-label={t(
          fullscreen ? "exitPresentationFullscreen" : "presentationFullscreen",
        )}
        title={t(
          fullscreen ? "exitPresentationFullscreen" : "presentationFullscreen",
        )}
        disabled={
          fullscreenPending ||
          typeof document === "undefined" ||
          !document.fullscreenEnabled
        }
        onClick={() => void toggleFullscreen()}
        className={`absolute ${compactCaption ? "start-3 bottom-3" : "end-3 top-3"} z-20 flex size-11 items-center justify-center rounded-lg bg-gray-950/85 text-white hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40`}
      >
        {fullscreen ? (
          <MinimizeIcon className="size-5" />
        ) : (
          <MaximizeIcon className="size-5" />
        )}
      </button>
      {fullscreenError && (
        <p
          role="alert"
          className="absolute start-3 top-3 z-20 max-w-xs rounded-lg bg-gray-950 px-3 py-2 text-xs text-white"
        >
          {t("presentationFullscreenFailed")}
        </p>
      )}
      <div
        ref={dock}
        role="group"
        aria-label={t("presentationMembers")}
        data-presentation-members
        style={visible ? { width: dockWidth } : undefined}
        className={`absolute end-3 bottom-3 z-20 max-w-[calc(100%_-_1.5rem)] rounded-xl ${visible ? `${namesOnly ? "p-0" : "p-2"} bg-gray-950/65 text-gray-100 ring-1 ring-white/10 ring-inset focus-within:bg-gray-950/80 hover:bg-gray-950/80` : ""}`}
        onPointerEnter={(event) => {
          if (event.pointerType === "touch") return;
          hovered.current = true;
          clearTimer();
          if (!trigger.current?.contains(event.target as Node))
            setPreview(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "touch") return;
          hovered.current = false;
          closePreviewLater();
        }}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            closePreviewLater();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          clearTimer();
          setExpanded(false);
          setPreview(false);
          trigger.current?.focus();
        }}
      >
        <div id={membersId} hidden={!visible} className="dark">
          {visible ? members : null}
        </div>
        <div
          className={`dark flex min-h-11 items-center justify-end gap-2 ${visible && !namesOnly ? "mt-1" : ""}`}
        >
          {visible && navigation}
          <button
            ref={trigger}
            type="button"
            aria-label={t(
              visible ? "hidePresentationMembers" : "showPresentationMembers",
              { count },
            )}
            title={t(
              visible ? "hidePresentationMembers" : "showPresentationMembers",
              { count },
            )}
            aria-expanded={visible}
            aria-controls={membersId}
            disabled={!count}
            onClick={() => {
              clearTimer();
              setExpanded(!visible);
              setPreview(false);
            }}
            className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-white hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40 ${visible ? "bg-transparent" : "bg-gray-950/65"}`}
          >
            <GroupIcon className="size-4" />
            <span className="tabular-nums">{count}</span>
            {visible ? (
              <ChevronDownIcon className="size-4" />
            ) : (
              <ChevronUpIcon className="size-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
