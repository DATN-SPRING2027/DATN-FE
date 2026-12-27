"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { Dropdown } from "@/components/ui/dropdown/Dropdown";
import {
  MEETING_REACTIONS,
  type MeetingReactionId,
  type ReceivedMeetingReaction,
} from "./meeting-reactions";

const TRIGGER_EMOJI_URL =
  "https://cdn.jsdelivr.net/npm/emoji-datasource-google/img/google/64/1f60a.png";

const DynamicEmoji = dynamic(
  () => import("emoji-picker-react").then((mod) => mod.Emoji),
  {
    ssr: false,
    loading: () => <span aria-hidden="true" className="block size-8" />,
  },
);

export default function MeetingReactions({
  disabled,
  onReact,
}: {
  disabled: boolean;
  onReact: (reaction: MeetingReactionId) => Promise<boolean>;
}) {
  const t = useTranslations("meetings.reactions");
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    choices.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [open, close]);

  return (
    <div className="sm:relative">
      <button
        ref={trigger}
        type="button"
        className={`dropdown-toggle inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 ${open ? "bg-brand-50 dark:bg-brand-500/20" : "bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700"}`}
        aria-label={t("title")}
        title={t("title")}
        aria-expanded={open && !disabled}
        aria-controls={popupId}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          setFailed(false);
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={TRIGGER_EMOJI_URL}
            alt=""
            width={24}
            height={24}
            className="block size-6"
          />
        </span>
      </button>
      <Dropdown
        id={popupId}
        isOpen={open && !disabled}
        onClose={close}
        className="end-1/2! bottom-24 w-44 translate-x-1/2 p-2 sm:end-0! sm:bottom-full sm:mb-3 sm:translate-x-0 rtl:-translate-x-1/2 sm:rtl:translate-x-0"
      >
        <div
          ref={choices}
          role="dialog"
          aria-label={t("title")}
          onBlur={(event) => {
            if (
              event.relatedTarget &&
              !event.currentTarget.contains(event.relatedTarget as Node)
            )
              setOpen(false);
          }}
          onKeyDown={(event) => {
            const keys = [
              "ArrowRight",
              "ArrowLeft",
              "ArrowUp",
              "ArrowDown",
              "Home",
              "End",
            ];
            if (!keys.includes(event.key)) return;
            event.preventDefault();
            const buttons = Array.from(
              choices.current?.querySelectorAll<HTMLButtonElement>("button") ??
                [],
            );
            const index = buttons.indexOf(
              document.activeElement as HTMLButtonElement,
            );
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? buttons.length - 1
                  : (index +
                      (event.key === "ArrowLeft"
                        ? -1
                        : event.key === "ArrowUp"
                          ? -3
                          : event.key === "ArrowDown"
                            ? 3
                            : 1) +
                      buttons.length) %
                    buttons.length;
            buttons[next]?.focus();
          }}
        >
          <div className="grid grid-cols-3 gap-1">
            {MEETING_REACTIONS.map(({ id, unified }) => (
              <button
                key={id}
                type="button"
                aria-label={t(id)}
                title={t(id)}
                disabled={sending || disabled}
                className="flex size-12 items-center justify-center rounded-lg transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:hover:bg-gray-800"
                onClick={() => {
                  setSending(true);
                  setFailed(false);
                  void onReact(id).then((sent) => {
                    setSending(false);
                    if (sent) close();
                    else setFailed(true);
                  });
                }}
              >
                <span aria-hidden="true">
                  <DynamicEmoji
                    unified={unified}
                    emojiStyle="google"
                    size={32}
                  />
                </span>
              </button>
            ))}
          </div>
          {failed && (
            <p
              role="alert"
              className="px-1 pt-2 text-xs text-error-700 dark:text-error-300"
            >
              {t("failed")}
            </p>
          )}
        </div>
      </Dropdown>
    </div>
  );
}

export function MeetingReactionOverlay({
  reactions,
}: {
  reactions: ReceivedMeetingReaction[];
}) {
  const t = useTranslations("meetings.reactions");
  const reduced = useReducedMotion();
  return (
    <div
      className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-end justify-center gap-2"
      role="status"
      aria-live="polite"
      aria-atomic="false"
      aria-relevant="additions"
      aria-label={t("title")}
    >
      {reactions.map((item) => (
        <motion.div
          key={`${item.senderIdentity}:${item.id}`}
          initial={reduced ? false : { opacity: 0, y: 16, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reduced ? 0 : 0.25 }}
          className="flex max-w-44 items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2 shadow-theme-md dark:border-gray-700 dark:bg-gray-900"
        >
          <span aria-hidden="true" className="shrink-0">
            <DynamicEmoji
              unified={
                MEETING_REACTIONS.find(({ id }) => id === item.reaction)!
                  .unified
              }
              emojiStyle="google"
              size={32}
            />
          </span>
          <span className="truncate text-xs font-medium text-gray-800 dark:text-gray-100">
            {item.senderName}
          </span>
          <span className="sr-only">{t(item.reaction)}</span>
        </motion.div>
      ))}
    </div>
  );
}
